#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod codex;
mod color;
mod local_repair;
mod read_stream;
mod recovery;
mod recovery_store;
mod save_stream;
mod subject_selection;

use std::{
    fs::File,
    io::{self, Write},
    path::{Path, PathBuf},
};
use tauri::{
    ipc::{InvokeBody, Request},
    AppHandle, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};

const MAX_FILE_BYTES: usize = 512 * 1024 * 1024;
const MAX_PROJECT_BYTES: usize = 4 * 1024 * 1024 * 1024;
const MAX_PSB_BYTES: usize = 4 * 1024 * 1024 * 1024;
const MAX_IMAGE_PIXELS: usize = 64_000_000;
const IMAGES: &[&str] = &[
    "png", "jpg", "jpeg", "webp", "avif", "bmp", "gif", "tif", "tiff",
];

fn write_atomically(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let parent = path
        .parent()
        .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidInput, "保存位置无效"))?;
    let mut file = tempfile::NamedTempFile::new_in(parent)?;
    file.write_all(bytes)?;
    file.as_file().sync_all()?;
    file.persist(path).map_err(|error| error.error)?;
    Ok(())
}

#[tauri::command]
async fn open_file(app: AppHandle, kind: String) -> Result<Option<read_stream::Ticket>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let dialog = app.dialog().file();
        let dialog = match kind.as_str() {
            "image" => dialog.add_filter("图片", IMAGES),
            "proposal" => dialog.add_filter("画布提案", &["json"]),
            "lut" => dialog.add_filter("三维颜色查找表", &["cube"]),
            "icc" => dialog.add_filter("印刷 ICC 配置档", &["icc", "icm"]),
            _ => dialog.add_filter(
                "Paint 项目、分层文件与图片",
                &[&["paint", "ora", "psd", "psb"], IMAGES].concat(),
            ),
        };
        let Some(path) = dialog.blocking_pick_file() else {
            return Ok(None);
        };
        let path = path.into_path().map_err(|error| error.to_string())?;
        let name = path.file_name().ok_or("文件名无效")?.to_string_lossy().into_owned();
        let project = kind == "document" && path.extension().is_some_and(|value| value.eq_ignore_ascii_case("paint"));
        let limit = if kind == "icc" {
            color::MAX_ICC_BYTES
        } else if kind == "document" && path.extension().is_some_and(|value| value.eq_ignore_ascii_case("psb")) {
            MAX_PSB_BYTES
        } else if project {
            MAX_PROJECT_BYTES
        } else {
            MAX_FILE_BYTES
        };
        let file = File::open(&path).map_err(|error| error.to_string())?;
        if project {
            read_stream::start_project(&app, file, name, limit).map(Some)
        } else {
            read_stream::start(&app, file, name, limit).map(Some)
        }
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn save_file(app: AppHandle, request: Request<'_>) -> Result<Option<String>, String> {
    let InvokeBody::Raw(raw) = request.body() else {
        return Err("需要二进制文件数据".into());
    };
    if raw.len() < 2 || raw.len() > MAX_FILE_BYTES + u16::MAX as usize + 2 {
        return Err("文件数据大小无效".into());
    }
    let name_end = 2 + u16::from_le_bytes([raw[0], raw[1]]) as usize;
    let name = std::str::from_utf8(raw.get(2..name_end).ok_or("文件名数据不完整")?)
        .map_err(|error| error.to_string())?
        .replace(['/', '\\', '\0'], "-");
    let bytes = raw.get(name_end..).ok_or("文件内容不完整")?.to_vec();
    if bytes.is_empty() || bytes.len() > MAX_FILE_BYTES {
        return Err("文件数据大小无效".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = file_destination(&app, name)? else {
            return Ok(None);
        };
        let saved_name = path
            .file_name()
            .ok_or("文件名无效")?
            .to_string_lossy()
            .into_owned();
        write_atomically(&path, &bytes).map_err(|error| error.to_string())?;
        Ok(Some(saved_name))
    })
    .await
    .map_err(|error| error.to_string())?
}

fn file_destination(app: &AppHandle, name: String) -> Result<Option<PathBuf>, String> {
    let name = name.replace(['/', '\\', '\0'], "-");
    let (description, extension) = match name.rsplit_once('.').map(|(_, ext)| ext) {
        Some("paint") => ("Paint 项目", "paint"),
        Some("ora") => ("OpenRaster 分层图像", "ora"),
        Some("psd") => ("Photoshop 分层图像", "psd"),
        Some("psb") => ("Photoshop 大型文档", "psb"),
        Some("png") => ("PNG 图片", "png"),
        Some("jpg") => ("JPEG 图片", "jpg"),
        _ => return Err("文件扩展名无效".into()),
    };
    app.dialog()
        .file()
        .set_file_name(name)
        .add_filter(description, &[extension])
        .blocking_save_file()
        .map(|path| path.into_path().map_err(|error| error.to_string()))
        .transpose()
}

#[tauri::command]
async fn open_style_window(app: AppHandle) -> Result<(), String> {
    let window = match app.get_webview_window("styles") {
        Some(window) => window,
        None => WebviewWindowBuilder::new(&app, "styles", WebviewUrl::App("index.html".into()))
            .title("画风 · Paint")
            .inner_size(1060.0, 730.0)
            .min_inner_size(700.0, 510.0)
            .disable_drag_drop_handler()
            .center()
            .build()
            .map_err(|error| error.to_string())?,
    };
    window
        .show()
        .and_then(|_| window.set_focus())
        .map_err(|error| error.to_string())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .on_window_event(|window, event| {
            if window.label() == "main" && matches!(event, WindowEvent::Destroyed) {
                if let Some(styles) = window.app_handle().get_webview_window("styles") {
                    let _ = styles.close();
                }
            }
        })
        .manage(codex::CodexSessions::default())
        .manage(local_repair::RepairJobs::default())
        .manage(subject_selection::SubjectJobs::default())
        .manage(color::DecodedImages::default())
        .manage(read_stream::Streams::default())
        .manage(save_stream::Streams::default())
        .manage(recovery::Sessions::default())
        .invoke_handler(tauri::generate_handler![
            open_file,
            read_stream::read_file_stream_chunk,
            read_stream::read_file_stream_range,
            read_stream::close_file_read,
            save_file,
            save_stream::start_file_stream,
            save_stream::append_file_stream,
            save_stream::stage_file_stream_chunk,
            save_stream::assemble_file_stream,
            save_stream::finish_file_stream,
            save_stream::cancel_file_stream,
            color::color_available,
            color::display_p3_profile,
            color::prepare_color_proof,
            color::export_color_tiff,
            color::decode_p3_image,
            color::decode_p3_snapshot_range,
            color::read_p3_pixels_chunk,
            color::close_p3_pixels,
            color::export_p3_image,
            confirm_discard,
            recovery::read_recovery,
            recovery::read_recovery_snapshot,
            recovery::read_recovery_prefix,
            recovery::read_recovery_asset,
            recovery::close_recovery_snapshot,
            recovery::start_recovery_update,
            recovery::append_recovery_chunk,
            recovery::commit_recovery_update,
            recovery::cancel_recovery_update,
            recovery::clear_recovery,
            open_style_window,
            codex::runtime::codex_runtime,
            codex::runtime::choose_codex_executable,
            codex::runtime::reset_codex_executable,
            codex::codex_models,
            codex::codex_chat,
            codex::sketch::codex_generate_sketch,
            codex::sketch::codex_generate_style,
            codex::sketch::codex_generate_asset,
            codex::codex_cancel,
            codex::codex_forget,
            local_repair::local_repair_status,
            local_repair::select_repair_credential,
            local_repair::complete_local_repair,
            local_repair::cancel_local_repair,
            subject_selection::select_local_subject,
            subject_selection::cancel_local_subject
        ])
        .run(tauri::generate_context!())
        .expect("could not start Paint");
}

#[tauri::command]
async fn confirm_discard(app: AppHandle, close: bool) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .message("画布有未保存的更改。")
            .title("放弃未保存的更改？")
            .kind(MessageDialogKind::Warning)
            .buttons(MessageDialogButtons::OkCancelCustom(
                if close {
                    "关闭窗口"
                } else {
                    "切换文档"
                }
                .into(),
                "继续编辑".into(),
            ))
            .blocking_show()
    })
    .await
    .map_err(|error| error.to_string())
}
