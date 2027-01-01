#![allow(dead_code)]

extern crate self as shadow_domain;

use rusqlite::{Connection, OptionalExtension, params};
use std::{path::Path, sync::atomic::{AtomicU32, Ordering}, time::Duration};
pub use domain::*;

mod decision;
mod domain;
#[cfg(feature = "apply")]
mod collections;
#[cfg(test)]
mod native;

#[derive(Clone, Copy, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct PhotoId([u8; 16]);

pub type CollectionId = PhotoId;

pub trait EntityId {
    fn as_bytes(&self) -> &[u8; 16];
    fn from_bytes(bytes: [u8; 16]) -> Self;
}

impl EntityId for PhotoId {
    fn as_bytes(&self) -> &[u8; 16] { &self.0 }
    fn from_bytes(bytes: [u8; 16]) -> Self { Self(bytes) }
}

impl PhotoId {
    pub fn new_v7() -> Self {
        static NEXT: AtomicU32 = AtomicU32::new(0);
        let mut bytes = [0; 16];
        bytes[12..].copy_from_slice(&NEXT.fetch_add(1, Ordering::Relaxed).to_be_bytes());
        Self(bytes)
    }
}

mod row_codec {
    use crate::EntityId;
    pub fn read_id<T: EntityId>(row: &rusqlite::Row<'_>, column: usize) -> rusqlite::Result<T> {
        let bytes: [u8; 16] = row.get(column)?;
        Ok(T::from_bytes(bytes))
    }
}

mod cache_artifact {
    pub fn digest(bytes: Vec<u8>, col: usize) -> rusqlite::Result<[u8; 32]> {
        let size = bytes.len();
        bytes.try_into().map_err(|_| rusqlite::Error::FromSqlConversionFailure(
            col, rusqlite::types::Type::Blob, format!("invalid fixture digest length {size}").into()))
    }
}

struct Uuid(PhotoId);
impl Uuid {
    fn now_v7() -> Self { Self(PhotoId::new_v7()) }
}
impl std::fmt::Display for Uuid {
    fn fmt(&self, writer: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(writer, "fixture-{}", u32::from_be_bytes(self.0.0[12..].try_into().unwrap()))
    }
}

#[derive(Debug, Clone, Copy, Eq, PartialEq)]
enum AlbumKind { Manual, Smart }
impl AlbumKind {
    fn as_str(self) -> &'static str {
        match self { Self::Manual => "manual", Self::Smart => "smart" }
    }
}

#[derive(Debug, Clone, Eq, PartialEq)]
pub struct AlbumRecord {
    id: CollectionId,
    kind: AlbumKind,
    name: String,
    query_json: Option<String>,
    created_at_ms: i64,
    updated_at_ms: i64,
}

fn read_album(row: &rusqlite::Row<'_>) -> rusqlite::Result<AlbumRecord> {
    let kind: String = row.get(1)?;
    let kind = match kind.as_str() {
        "manual" => AlbumKind::Manual,
        "smart" => AlbumKind::Smart,
        _ => return Err(rusqlite::Error::InvalidQuery),
    };
    Ok(AlbumRecord {
        id: row_codec::read_id(row, 0)?,
        kind, name: row.get(2)?, query_json: row.get(3)?,
        created_at_ms: row.get(4)?, updated_at_ms: row.get(5)?,
    })
}

fn validate_album(kind: AlbumKind, name: &str, query_json: Option<&str>)
    -> Result<(String, Option<String>), CatalogError> {
    let name = name.trim();
    if kind != AlbumKind::Manual || query_json.is_some() || name.is_empty() || name.len() > 256 {
        return Err(CatalogError::InvalidAlbum("outside manual fixture scope".into()));
    }
    Ok((name.to_owned(), None))
}

fn ensure_photo_exists_connection(connection: &Connection, photo_id: PhotoId) -> Result<(), CatalogError> {
    let found = connection.query_row("SELECT 1 FROM photos WHERE id = ?1",
        [photo_id.as_bytes().as_slice()], |row| row.get::<_, i64>(0)).optional()?;
    if found.is_none() { return Err(CatalogError::PhotoNotFound(photo_id)); }
    Ok(())
}

#[derive(Debug)]
pub enum CatalogError {
    Sql(rusqlite::Error),
    InvalidAlbum(String),
    PhotoNotFound(PhotoId),
    InvalidPhotoDecision(String),
    PhotoDecisionEventAlreadyExists(String),
    PhotoDecisionHeadMismatch { photo_id: PhotoId, expected: u64, actual: u64 },
    PhotoDecisionBeforeStateMismatch {
        photo_id: PhotoId, head_sequence: u64, expected_flag: PhotoFlag, expected_rating: u8,
        actual_flag: PhotoFlag, actual_rating: u8,
    },
    PhotoDecisionJson(serde_json::Error),
    PhotoDecisionSequenceExhausted,
    InvalidPhotoDecisionPageLimit { limit: usize, maximum: usize },
    InvalidPersistedPhotoDecision(&'static str),
}

impl From<rusqlite::Error> for CatalogError {
    fn from(error: rusqlite::Error) -> Self { Self::Sql(error) }
}

pub struct Catalog { connection: Connection }
impl Catalog {
    fn configured(connection: Connection, create: bool) -> rusqlite::Result<Self> {
        connection.busy_timeout(Duration::ZERO)?;
        connection.execute_batch("PRAGMA foreign_keys = ON;")?;
        if create { connection.execute_batch(include_str!("schema.sql"))?; }
        Ok(Self { connection })
    }

    fn open_in_memory() -> rusqlite::Result<Self> {
        Self::configured(Connection::open_in_memory()?, true)
    }

    fn open(path: &Path, create: bool) -> rusqlite::Result<Self> {
        Self::configured(Connection::open(path)?, create)
    }

    fn register_fixture(&mut self, index: u8) -> PhotoId {
        let mut bytes = [0; 16];
        bytes[0] = index;
        let id = PhotoId(bytes);
        self.connection.execute("INSERT INTO photos(id, created_at_ms) VALUES (?1, 100)",
            params![id.as_bytes()]).unwrap();
        id
    }
}
