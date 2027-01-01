#![allow(dead_code)]
use rusqlite::{Connection, OptionalExtension, Row, Transaction, TransactionBehavior, params};
use std::path::Path;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct PhotoId([u8; 16]);
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct RecipeCommitId([u8; 16]);

impl PhotoId {
    fn as_bytes(&self) -> &[u8; 16] { &self.0 }
}
impl RecipeCommitId {
    fn as_bytes(&self) -> &[u8; 16] { &self.0 }
}

trait FixtureId { fn from_bytes(bytes: [u8; 16]) -> Self; }
impl FixtureId for PhotoId {
    fn from_bytes(bytes: [u8; 16]) -> Self { Self(bytes) }
}
impl FixtureId for RecipeCommitId {
    fn from_bytes(bytes: [u8; 16]) -> Self { Self(bytes) }
}
fn read_id<T: FixtureId>(row: &Row<'_>, column: usize) -> rusqlite::Result<T> {
    let bytes = row.get::<_, Vec<u8>>(column)?;
    let fixed = bytes.try_into().map_err(|_| rusqlite::Error::InvalidQuery)?;
    Ok(T::from_bytes(fixed))
}

#[derive(Clone, Copy, Debug)]
enum RecipeRefExpectation { Missing, At(RecipeCommitId) }
#[derive(Clone, Copy)]
struct RecipeRefKind;
impl RecipeRefKind {
    fn as_str(self) -> &'static str { "working" }
}
struct RecipeRefTarget {
    name: String,
    expectation: Option<RecipeRefExpectation>,
}
#[derive(Debug)]
enum CatalogError {
    Sql(rusqlite::Error),
    InjectedAbort,
    RecipeRefExpectationMismatch { photo_id: PhotoId, name: String, expected: RecipeRefExpectation, actual: Option<RecipeCommitId> },
    RecipeCommitOwnerMismatch { photo_id: PhotoId, commit_id: RecipeCommitId },
    RecipeCommitNotFound(RecipeCommitId),
}
impl From<rusqlite::Error> for CatalogError {
    fn from(error: rusqlite::Error) -> Self { Self::Sql(error) }
}

/* PRODUCTION_HELPERS */
const DDL: &str = /* PRODUCTION_DDL */;
const INSERT_COMMIT: &str = /* PRODUCTION_INSERT_COMMIT */;
const INSERT_PARENT: &str = /* PRODUCTION_INSERT_PARENT */;
const PHOTO: PhotoId = PhotoId([1; 16]);
const RECIPE: [u8; 16] = [2; 16];
const WORKING: &str = "working";

fn id(value: u8) -> RecipeCommitId {
    RecipeCommitId([value; 16])
}

fn insert_commit(tx: &Transaction<'_>, item: u8, parent: Option<u8>) -> Result<(), CatalogError> {
    tx.execute(INSERT_COMMIT, params![id(item).as_bytes().as_slice(), PHOTO.as_bytes().as_slice(), RECIPE.as_slice(),
        "{}", [0u8; 32].as_slice(), i64::from(item)])?;
    if let Some(parent) = parent {
        tx.execute(INSERT_PARENT, params![id(item).as_bytes().as_slice(), id(parent).as_bytes().as_slice(),
            PHOTO.as_bytes().as_slice(), 0i64])?;
    }
    Ok(())
}

fn setup(conn: &mut Connection) -> Result<(), CatalogError> {
    conn.execute_batch("PRAGMA foreign_keys = ON; CREATE TABLE photos(id BLOB PRIMARY KEY) STRICT;")?;
    conn.execute_batch(DDL)?;
    conn.execute("INSERT INTO photos(id) VALUES (?1)", [PHOTO.as_bytes().as_slice()])?;
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
    insert_commit(&tx, b'e', None)?;
    upsert_ref(&tx, PHOTO, WORKING, RecipeRefKind, id(b'e'), 0)?;
    tx.commit()?;
    Ok(())
}

fn publish(conn: &mut Connection, item: u8, expected: u8, abort: bool) -> Result<(), CatalogError> {
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let target = RecipeRefTarget { name: WORKING.to_owned(), expectation: Some(RecipeRefExpectation::At(id(expected))) };
    ensure_ref_expectation(&tx, PHOTO, &target)?;
    ensure_commit_owner(&tx, PHOTO, id(expected))?;
    insert_commit(&tx, item, Some(expected))?;
    upsert_ref(&tx, PHOTO, WORKING, RecipeRefKind, id(item), i64::from(item))?;
    if abort {
        return Err(CatalogError::InjectedAbort);
    }
    tx.commit()?;
    Ok(())
}

fn set_existing(conn: &mut Connection, target: u8) -> Result<(), CatalogError> {
    let tx = conn.transaction()?;
    ensure_commit_owner(&tx, PHOTO, id(target))?;
    upsert_ref(&tx, PHOTO, WORKING, RecipeRefKind, id(target), 0)?;
    tx.commit()?;
    Ok(())
}

fn q(value: u8) -> String { format!("\"{}\"", char::from(value)) }
fn list(values: &[u8]) -> String { format!("[{}]", values.iter().copied().map(q).collect::<Vec<_>>().join(",")) }
fn head(conn: &Connection) -> rusqlite::Result<u8> {
    conn.query_row("SELECT commit_id FROM recipe_refs WHERE photo_id = ?1 AND name = ?2",
        params![PHOTO.as_bytes().as_slice(), WORKING], |row| Ok(read_id::<RecipeCommitId>(row, 0)?.0[0]))
}
fn state(conn: &Connection) -> rusqlite::Result<String> {
    let exists = |value| conn.query_row("SELECT EXISTS(SELECT 1 FROM recipe_commits WHERE id = ?1)",
        [id(value).as_bytes().as_slice()], |row| row.get::<_, bool>(0));
    let parent = |value| -> rusqlite::Result<String> {
        let found = conn.query_row("SELECT parent_id FROM recipe_commit_parents WHERE commit_id = ?1 AND position = 0",
            [id(value).as_bytes().as_slice()], |row| Ok(read_id::<RecipeCommitId>(row, 0)?.0[0])).optional()?;
        Ok(found.map(q).unwrap_or_else(|| "\"none\"".to_owned()))
    };
    Ok(format!("{{\"head\":{},\"ownA\":{},\"ownB\":{},\"external\":{},\"parentA\":{},\"parentB\":{}}}",
        q(head(conn)?), exists(b'a')?, exists(b'b')?, exists(b'x')?, parent(b'a')?, parent(b'b')?))
}
fn event(name: &str, values: &[u8]) -> String {
    format!("{{\"event\":\"{name}\",\"values\":{}}}", list(values))
}
fn frame(conn: &Connection, value: Option<u8>, reason: Option<&str>, attempted: &[u8], event: Option<String>) -> rusqlite::Result<String> {
    let status = if reason.is_some() { "fail" } else { "return" };
    let value = value.map(q).unwrap_or_else(|| "null".to_owned());
    let why = reason.map(|reason| format!(",\"reason\":\"{reason}\"")).unwrap_or_default();
    Ok(format!("{{\"status\":\"{status}\",\"value\":{value}{why},\"state\":{},\"attempted\":{},\"events\":[{}]}}",
        state(conn)?, list(attempted), event.unwrap_or_default()))
}

fn autosave(writer: &mut Connection, reader: &Connection, version: &str, candidate: u8, fault: &str) -> Result<String, CatalogError> {
    // The bridge and transport are modeled. SQLite CAS, parent and ref writes are real.
    if version == "prepare" && fault == "receipt" {
        return Ok(frame(reader, None, Some("receipt-rejected"), &[], None)?);
    }
    let mut expected = b'e';
    let mut attempted = vec![expected];
    match publish(writer, candidate, expected, fault == "precommit") {
        Ok(()) => {}
        Err(CatalogError::InjectedAbort) => {
            return Ok(frame(reader, None, Some("precommit-abort"), &attempted, None)?);
        }
        Err(CatalogError::RecipeRefExpectationMismatch { actual, .. }) => {
            if version != "rebase" {
                return Ok(frame(reader, None, Some("cas-conflict"), &attempted, None)?);
            }
            expected = actual.expect("a fixed fixture always has a working head").0[0];
            let read_tx = writer.transaction()?;
            ensure_commit_owner(&read_tx, PHOTO, id(expected))?;
            read_tx.commit()?;
            attempted.push(expected);
            publish(writer, candidate, expected, false)?;
        }
        Err(error) => return Err(error),
    }
    let emitted = Some(event("own-commit", &[candidate, expected]));
    if fault == "receipt" {
        return Ok(frame(reader, None, Some("receipt-rejected"), &attempted, emitted)?);
    }
    if fault == "loss" || fault == "aba" {
        return Ok(frame(reader, None, Some("response-lost"), &attempted, emitted)?);
    }
    assert_eq!(head(reader)?, candidate);
    Ok(frame(reader, Some(candidate), None, &attempted, emitted)?)
}

fn exercise(base: &Path, version: &str, scenario: &str) -> Result<String, CatalogError> {
    let path = base.join(format!("{version}-{scenario}.sqlite"));
    assert!(!path.exists());
    let mut writer = Connection::open(&path)?;
    setup(&mut writer)?;
    let mut reader = Connection::open(&path)?;
    reader.execute_batch("PRAGMA foreign_keys = ON")?;
    let fault = if scenario == "concurrent" { "precommit" } else { scenario };
    let first = autosave(&mut writer, &reader, version, b'a', fault)?;
    let between = match scenario {
        "concurrent" => {
            publish(&mut reader, b'x', b'e', false)?;
            frame(&writer, Some(b'x'), None, &[], Some(event("external-commit", &[b'x'])))?
        }
        "aba" => {
            set_existing(&mut reader, b'e')?;
            frame(&writer, Some(b'e'), None, &[], Some(event("working-ref-reset", &[b'e'])))?
        }
        _ => "null".to_owned(),
    };
    let retry = if scenario == "normal" { "null".to_owned() } else { autosave(&mut writer, &reader, version, b'b', "")? };
    Ok(format!("{{\"version\":\"{version}\",\"scenario\":\"{scenario}\",\"first\":{first},\"between\":{between},\"retry\":{retry}}}"))
}

fn main() {
    let root = std::env::current_dir().expect("fixture directory");
    for version in ["rebase", "strict", "prepare"] {
        for scenario in ["normal", "precommit", "receipt", "loss", "concurrent", "aba"] {
            if scenario == "aba" && version != "prepare" { continue; }
            println!("{}", exercise(&root, version, scenario).expect("isolated SQLite exercise"));
        }
    }
}
