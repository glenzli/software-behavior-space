use std::{
    collections::HashMap,
    fs::File,
    io::{self, Read, Seek},
    path::PathBuf,
    sync::{
        atomic::{AtomicU32, Ordering},
        Mutex,
    },
};

use crate::{
    read_stream::{self, FileRange},
    recovery_store::{self, Asset, Catalog, Reader, Update, WriteReceipt},
    save_stream::{file_packet, MAX_CHUNK},
    MAX_PROJECT_BYTES,
};
use tauri::{
    ipc::{Request, Response},
    AppHandle, Manager,
};

const MAGIC: &[u8; 4] = b"PRD1";
const HEADER: usize = 6;
const MAX_LAYER_ID: usize = 1024;
const MAX_PACKET: usize = HEADER + MAX_LAYER_ID + MAX_PROJECT_BYTES;
const MAX_PREFIX: usize = HEADER + MAX_LAYER_ID + 8;

#[derive(Default)]
pub(super) struct Sessions {
    next: AtomicU32,
    reader: Mutex<Option<(u32, Reader)>>,
    writer: Mutex<Option<(u32, Update)>>,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct ReadTicket {
    ticket: u32,
    #[serde(flatten)]
    catalog: Catalog,
}

#[derive(serde::Serialize)]
pub(super) struct WriteTicket {
    ticket: u32,
    missing: Vec<usize>,
}

#[derive(serde::Deserialize)]
pub(super) struct AssetSource {
    index: usize,
    range: FileRange,
}

pub(super) fn draft_path(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map(|directory| directory.join("recovery").join("latest.paintdraft"))
        .map_err(|error| error.to_string())
}

fn validate_prefix(bytes: &[u8], total: usize) -> Result<(), String> {
    if bytes.len() < HEADER || total > MAX_PACKET || !bytes.starts_with(MAGIC) {
        return Err("自动保存副本格式无效。".into());
    }
    let id_length = u16::from_le_bytes([bytes[4], bytes[5]]) as usize;
    let project_start = HEADER + id_length;
    if id_length > MAX_LAYER_ID || project_start + 8 > bytes.len() {
        return Err("自动保存副本不完整。".into());
    }
    if std::str::from_utf8(&bytes[HEADER..project_start]).is_err()
        || total - project_start > MAX_PROJECT_BYTES
        || !bytes[project_start..].starts_with(b"PNT1")
    {
        return Err("自动保存副本中的项目无效。".into());
    }
    Ok(())
}

#[tauri::command]
pub async fn read_recovery(app: AppHandle) -> Result<Option<read_stream::Ticket>, String> {
    let path = draft_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let mut file = match File::open(path) {
            Ok(file) => file,
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
            Err(error) => return Err(error.to_string()),
        };
        let total = usize::try_from(file.metadata().map_err(|error| error.to_string())?.len())
            .map_err(|_| "自动保存副本太大。")?;
        let mut prefix = vec![0; total.min(MAX_PREFIX)];
        file.read_exact(&mut prefix)
            .map_err(|error| error.to_string())?;
        validate_prefix(&prefix, total)?;
        file.rewind().map_err(|error| error.to_string())?;
        read_stream::start(&app, file, "latest.paintdraft".into(), MAX_PACKET).map(Some)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn read_recovery_snapshot(app: AppHandle) -> Result<Option<ReadTicket>, String> {
    let path = draft_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let sessions = app.state::<Sessions>();
        let mut slot = sessions.reader.lock().map_err(|error| error.to_string())?;
        let Some(reader) = Reader::open(path.parent().ok_or("自动保存位置无效。")?)
            .map_err(|error| error.to_string())?
        else {
            return Ok(None);
        };
        let ticket = sessions.next.fetch_add(1, Ordering::Relaxed);
        let catalog = reader.catalog().clone();
        *slot = Some((ticket, reader));
        Ok(Some(ReadTicket { ticket, catalog }))
    })
    .await
    .map_err(|error| error.to_string())?
}

fn with_session<T, R>(
    slot: &Mutex<Option<(u32, T)>>,
    ticket: u32,
    action: impl FnOnce(&mut T) -> Result<R, String>,
) -> Result<R, String> {
    let mut slot = slot.lock().map_err(|error| error.to_string())?;
    let (_, session) = slot
        .as_mut()
        .filter(|(id, _)| *id == ticket)
        .ok_or("自动保存会话已结束。")?;
    action(session)
}

fn take_session<T>(slot: &Mutex<Option<(u32, T)>>, ticket: u32) -> Result<T, String> {
    let mut slot = slot.lock().map_err(|error| error.to_string())?;
    if slot.as_ref().is_none_or(|(id, _)| *id == ticket) {
        return Err("自动保存会话已结束。".into());
    }
    Ok(slot.take().unwrap().1)
}

#[tauri::command]
pub fn read_recovery_prefix(app: AppHandle, ticket: u32) -> Result<Response, String> {
    with_session(&app.state::<Sessions>().reader, ticket, |reader| {
        Ok(Response::new(reader.prefix().to_vec()))
    })
}

#[tauri::command]
pub async fn read_recovery_asset(
    app: AppHandle,
    ticket: u32,
    index: usize,
    offset: usize,
    length: usize,
) -> Result<Response, String> {
    if length > MAX_CHUNK {
        return Err("自动保存资源读取范围无效。".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        with_session(&app.state::<Sessions>().reader, ticket, |reader| {
            reader
                .read(index, offset, length)
                .map(Response::new)
                .map_err(|error| error.to_string())
        })
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub fn close_recovery_snapshot(app: AppHandle, ticket: u32) -> Result<(), String> {
    take_session(&app.state::<Sessions>().reader, ticket).map(drop)
}

#[tauri::command]
pub async fn start_recovery_update(
    app: AppHandle,
    selected_id: String,
    prefix_bytes: usize,
    assets: Vec<Asset>,
    sources: Vec<AssetSource>,
) -> Result<WriteTicket, String> {
    let path = draft_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let sessions = app.state::<Sessions>();
        let mut slot = sessions.writer.lock().map_err(|error| error.to_string())?;
        let mut ranges = HashMap::new();
        for source in sources {
            if assets
                .get(source.index)
                .is_none_or(|asset| source.range.size != asset.size)
                || ranges.insert(source.index, source.range).is_some()
            {
                return Err("自动保存资源来源无效。".into());
            }
        }
        let mut update = Update::start(
            path.parent().ok_or("自动保存位置无效。")?,
            Catalog {
                selected_id,
                assets,
            },
            prefix_bytes,
        )
        .map_err(|error| error.to_string())?;
        let mut native_sources = HashMap::new();
        for &index in update.missing() {
            if let Some(range) = ranges.get(&index) {
                native_sources.insert(index, read_stream::snapshot_range(&app, range)?);
            }
        }
        update
            .copy_sources(&native_sources)
            .map_err(|error| error.to_string())?;
        let ticket = sessions.next.fetch_add(1, Ordering::Relaxed);
        let missing = update.missing().to_vec();
        *slot = Some((ticket, update));
        Ok(WriteTicket { ticket, missing })
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn append_recovery_chunk(app: AppHandle, request: Request<'_>) -> Result<(), String> {
    let (ticket, bytes) = file_packet(request)?;
    tauri::async_runtime::spawn_blocking(move || {
        with_session(&app.state::<Sessions>().writer, ticket, |update| {
            update.append(&bytes).map_err(|error| error.to_string())
        })
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn commit_recovery_update(app: AppHandle, ticket: u32) -> Result<WriteReceipt, String> {
    let path = draft_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let update = take_session(&app.state::<Sessions>().writer, ticket)?;
        update.commit(&path).map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn cancel_recovery_update(app: AppHandle, ticket: u32) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        take_session(&app.state::<Sessions>().writer, ticket).map(drop)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn clear_recovery(app: AppHandle) -> Result<(), String> {
    let path = draft_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        recovery_store::clear(path.parent().ok_or("自动保存位置无效。")?, &path)
            .map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}
