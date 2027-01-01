#![allow(dead_code)]
use rusqlite::{Connection, OptionalExtension, Row, Transaction, TransactionBehavior, params};
use std::{cell::RefCell, ops::Deref, path::{Path, PathBuf}, sync::{Arc, Mutex, mpsc::{self, Sender, SyncSender}}, thread};

macro_rules! fixture_id {
    ($kind:ident) => {
        #[derive(Clone, Copy, Debug, PartialEq, Eq)]
        struct $kind([u8; 16]);
        impl FixtureId for $kind { fn from_bytes(bytes: [u8; 16]) -> Self { Self(bytes) } }
        impl $kind { fn as_bytes(&self) -> &[u8; 16] { &self.0 } }
    };
}
trait FixtureId { fn from_bytes(bytes: [u8; 16]) -> Self; }
fixture_id!(PhotoId);
fixture_id!(PhotoVariantId);
fixture_id!(RecipeCommitId);
fixture_id!(RecipeId);
mod shadow_domain { pub(super) use super::PhotoVariantId; }
fn read_id<T: FixtureId>(row: &Row<'_>, index: usize) -> rusqlite::Result<T> {
    let bytes: Vec<u8> = row.get(index)?;
    let id = bytes.try_into().map_err(|_| rusqlite::Error::InvalidQuery)?;
    Ok(T::from_bytes(id))
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum RecipeRefKind { Working }
impl RecipeRefKind { const fn as_str(self) -> &'static str { "working" } }
#[derive(Clone, Copy, Debug)]
enum RecipeRefExpectation { Missing, At(RecipeCommitId) }
#[derive(Clone, Debug)]
struct RecipeRefTarget { name: String, kind: RecipeRefKind, expectation: Option<RecipeRefExpectation> }
#[derive(Clone, Debug)]
struct Snapshot;
#[derive(Clone, Debug)]
struct RecipeCommit { id: RecipeCommitId, parents: Vec<RecipeCommitId> }
#[derive(Clone, Debug)]
struct CommitRecipe { photo_id: PhotoId, commit: RecipeCommit, update_refs: Vec<RecipeRefTarget> }
#[derive(Debug)]
struct RecipeCommitRecord { photo_id: PhotoId, commit: RecipeCommit, snapshot_digest: [u8; 32] }
impl RecipeCommit {
    fn id(&self) -> RecipeCommitId { self.id }
    fn recipe_id(&self) -> RecipeId { RecipeId([9; 16]) }
    fn parents(&self) -> &[RecipeCommitId] { &self.parents }
    fn created_at_ms(&self) -> i64 { i64::from(self.id.0[0]) }
    fn snapshot(&self) -> &Snapshot { &Snapshot }
    fn validate(&self) -> Result<(), std::convert::Infallible> { Ok(()) }
}
// Domain codecs are stubs. The production SQL binds concrete synthetic data.
mod serde_json {
    pub fn to_string(_: &super::RecipeCommit) -> Result<String, std::convert::Infallible> { Ok("{}".to_string()) }
}
fn canonical_recipe_snapshot_digest(_: &Snapshot) -> Result<[u8; 32], std::convert::Infallible> { Ok([0; 32]) }

#[derive(Debug)]
enum CatalogError {
    ActorUnavailable,
    Sqlite(rusqlite::Error),
    PhotoNotFound(PhotoId),
    PhotoVariantExpectationMismatch { photo_id: PhotoId, expected: PhotoVariantId, actual: PhotoVariantId },
    RecipeRefExpectationMismatch { photo_id: PhotoId, name: String, expected: RecipeRefExpectation, actual: Option<RecipeCommitId> },
    RecipeCommitAlreadyExists(RecipeCommitId),
    RecipeCommitOwnerMismatch { photo_id: PhotoId, commit_id: RecipeCommitId },
    RecipeCommitNotFound(RecipeCommitId),
    InvalidPhotoVariant(String),
    InvalidRecipe(String),
    RecipeJson(std::convert::Infallible),
    InvalidRecipeRefName(String),
    DuplicateRecipeRefName(String),
    InjectedRollback,
}
impl From<rusqlite::Error> for CatalogError {
    fn from(error: rusqlite::Error) -> Self { Self::Sqlite(error) }
}

const PHOTO: PhotoId = PhotoId([1; 16]);
const VARIANT: PhotoVariantId = PhotoVariantId([2; 16]);
const ANOTHER: PhotoVariantId = PhotoVariantId([3; 16]);
const OLD: RecipeCommitId = RecipeCommitId([b'o'; 16]);
const TARGET: RecipeCommitId = RecipeCommitId([b't'; 16]);
const RIVAL: RecipeCommitId = RecipeCommitId([b'r'; 16]);
const WORKING: &str = "working";
const DDL: &str = /* SOURCE_DDL */;

/* SOURCE_HANDLE_TYPE */
enum Message { /* SOURCE_ENVELOPE */ }
enum EditHistoryMessage { /* SOURCE_VARIANT_MESSAGE */ }
impl CatalogHandle {
/* SOURCE_REQUEST */
/* SOURCE_HANDLE_METHOD */
}
struct Catalog { connection: TracedConnection }
impl Catalog {
/* SOURCE_COMMIT_METHOD */
}
fn dispatch(catalog: &mut Catalog, message: EditHistoryMessage) {
    match message { /* SOURCE_DISPATCH */ }
}

mod original_ref {
    use super::*;
/* SOURCE_ENSURE_REF */
    pub(super) fn check(tx: &Transaction<'_>, photo: PhotoId, target: &RecipeRefTarget) -> Result<(), CatalogError> {
        ensure_ref_expectation(tx, photo, target)
    }
}
mod variants {
    use super::*;
    mod original {
        use super::*;
/* SOURCE_ENSURE_VARIANT */
/* SOURCE_UPDATE_VARIANT */
    }
    pub(super) fn update_active_variant_head(tx: &Transaction<'_>, photo: PhotoId, commit: RecipeCommitId, at: i64)
        -> Result<(), CatalogError> {
        original::update_active_variant_head(tx, photo, commit, at)
    }
    pub(super) fn ensure_active_variant(tx: &Transaction<'_>, photo: PhotoId, expected: PhotoVariantId) -> Result<(), CatalogError> {
        emit("variant-check");
        original::ensure_active_variant(tx, photo, expected)
    }
}

/* SOURCE_HELPERS */

#[derive(Clone)]
struct Trace {
    events: Arc<Mutex<Vec<&'static str>>>,
    path: PathBuf,
    after_check: bool,
}
thread_local! { static TRACE: RefCell<Option<Trace>> = const { RefCell::new(None) }; }

fn current() -> Option<Trace> { TRACE.with(|cell| cell.borrow().clone()) }
fn emit(event: &'static str) {
    if let Some(trace) = current() { trace.events.lock().unwrap().push(event); }
}

fn without_trace<T>(call: impl FnOnce() -> T) -> T {
    let trace = TRACE.with(|cell| cell.replace(None));
    let result = call();
    TRACE.with(|cell| cell.replace(trace));
    result
}

struct TracedConnection { raw: Connection, rollback_at_commit: bool }
struct TracedTransaction<'a> { raw: Transaction<'a>, rollback_at_commit: bool }
impl<'a> Deref for TracedTransaction<'a> {
    type Target = Transaction<'a>;
    fn deref(&self) -> &Self::Target { &self.raw }
}
impl TracedConnection {
    fn transaction(&mut self) -> rusqlite::Result<TracedTransaction<'_>> {
        let raw = self.raw.transaction()?;
        emit("begin");
        Ok(TracedTransaction { raw, rollback_at_commit: self.rollback_at_commit })
    }
    fn transaction_with_behavior(&mut self, behavior: TransactionBehavior) -> rusqlite::Result<TracedTransaction<'_>> {
        let raw = self.raw.transaction_with_behavior(behavior)?;
        emit("begin");
        Ok(TracedTransaction { raw, rollback_at_commit: self.rollback_at_commit })
    }
}
impl TracedTransaction<'_> {
    fn commit(self) -> Result<(), CatalogError> {
        if self.rollback_at_commit {
            // This cut happens after the production SQL but before real commit.
            let outside = connect(&current().expect("active trace").path)?;
            assert_eq!(count(&self.raw, TARGET)?, 1);
            assert_eq!(head(&self.raw)?, TARGET);
            assert_eq!(count(&outside, TARGET)?, 0);
            emit("target-staged");
            drop(self.raw);
            return Err(CatalogError::InjectedRollback);
        }
        self.raw.commit()?;
        emit("target-commit");
        Ok(())
    }
}

fn connect(path: &Path) -> rusqlite::Result<Connection> {
    let db = Connection::open(path)?;
    db.busy_timeout(std::time::Duration::ZERO)?;
    db.execute_batch("PRAGMA foreign_keys = ON;")?;
    Ok(db)
}

fn intent(id: RecipeCommitId) -> CommitRecipe {
    CommitRecipe { photo_id: PHOTO, commit: RecipeCommit { id, parents: vec![OLD] }, update_refs: vec![
        RecipeRefTarget { name: WORKING.to_owned(), kind: RecipeRefKind::Working, expectation: Some(RecipeRefExpectation::At(OLD)) }
    ] }
}

fn setup(path: &Path) -> Result<(), CatalogError> {
    assert!(!path.exists());
    let mut db = connect(path)?;
    let mode: String = db.query_row("PRAGMA journal_mode = WAL", [], |row| row.get(0))?;
    assert_eq!(mode, "wal");
    db.execute_batch("CREATE TABLE photos(id BLOB PRIMARY KEY) STRICT;")?;
    db.execute_batch(DDL)?;
    let photo = PHOTO.as_bytes().as_slice();
    let variant = VARIANT.as_bytes().as_slice();
    db.execute("INSERT INTO photos(id) VALUES (?1)", [photo])?;
    let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let seed = CommitRecipe { photo_id: PHOTO, commit: RecipeCommit { id: OLD, parents: Vec::new() }, update_refs: Vec::new() };
    commit_recipe_in_transaction(&tx, &seed)?;
    tx.execute("INSERT INTO photo_variants(id,photo_id,name,head_commit_id,is_default,created_at_ms,updated_at_ms)
        VALUES (?1,?2,'fixture',?3,1,0,0)", params![variant, photo, OLD.as_bytes().as_slice()])?;
    tx.execute("INSERT INTO photo_variant_state(photo_id,active_variant_id,updated_at_ms) VALUES(?1,?2,0)", params![photo, variant])?;
    upsert_ref(&tx, PHOTO, WORKING, RecipeRefKind::Working, OLD, 0)?;
    tx.commit()?;
    Ok(())
}

fn publish_rival(path: &Path) -> Result<(), CatalogError> {
    let mut db = connect(path)?;
    let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
    variants::ensure_active_variant(&tx, PHOTO, VARIANT)?;
    commit_recipe_in_transaction(&tx, &intent(RIVAL))?;
    tx.commit()?;
    Ok(())
}

fn response_kind(error: &CatalogError) -> &'static str {
    match error {
        CatalogError::ActorUnavailable => "actor-unavailable",
        CatalogError::PhotoVariantExpectationMismatch { .. } => "variant-conflict",
        CatalogError::RecipeRefExpectationMismatch { .. } => "head-conflict",
        CatalogError::Sqlite(rusqlite::Error::SqliteFailure(error, _))
            if error.extended_code == rusqlite::ffi::SQLITE_BUSY_SNAPSHOT => "busy-snapshot",
        CatalogError::Sqlite(rusqlite::Error::SqliteFailure(error, _))
            if error.code == rusqlite::ErrorCode::DatabaseBusy => "busy",
        _ => panic!("unmodeled result {error:?}"),
    }
}

fn ensure_ref_expectation(tx: &Transaction<'_>, photo: PhotoId, target: &RecipeRefTarget) -> Result<(), CatalogError> {
    let guarded = original_ref::check(tx, photo, target);
    emit("head-check");
    if let Some(trace) = current() {
        if trace.after_check && guarded.is_ok() {
            match without_trace(|| publish_rival(&trace.path)) {
                Ok(()) => emit("rival-commit"),
                Err(error) if response_kind(&error) == "busy" => emit("rival-busy"),
                Err(error) => panic!("unexpected first rival result {error:?}"),
            }
        }
    }
    guarded
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Fault { None, BeforeSend, BeforeCommit, AfterCommit, AfterDecision }
#[derive(Clone, Copy, PartialEq, Eq)]
enum Race { None, BeforeBegin, AfterCheck }

fn worker(receiver: mpsc::Receiver<Message>, trace: Trace, fault: Fault) -> Result<(), CatalogError> {
    let raw = connect(&trace.path)?;
    TRACE.with(|cell| cell.replace(Some(trace)));
    let Message::EditHistory(message) = receiver.recv().expect("one prescribed request");
    emit("receive");
    let mut catalog = Catalog { connection: TracedConnection { raw, rollback_at_commit: fault == Fault::BeforeCommit } };
    if fault == Fault::None {
        dispatch(&mut catalog, message);
    } else {
        // Here channel loss is injected at an explicit cut around the very
        // same Catalog call in the production arm. The normal path uses it verbatim.
        let EditHistoryMessage::CommitRecipeForVariant(request, variant, response) = message;
        let result = catalog.commit_recipe_for_variant(request.as_ref(), variant);
        if matches!(result, Err(CatalogError::InjectedRollback)) {
            emit("drop-before-commit");
            drop(response);
        } else if fault == Fault::AfterDecision || (fault == Fault::AfterCommit && result.is_ok()) {
            emit("drop-after-decision");
            drop(response);
        } else {
            let _ = response.send(result);
        }
    }
    Ok(())
}

fn count(db: &Connection, id: RecipeCommitId) -> rusqlite::Result<u32> {
    db.query_row("SELECT COUNT(*) FROM recipe_commits WHERE photo_id = ?1 AND id = ?2",
        params![PHOTO.as_bytes().as_slice(), id.as_bytes().as_slice()], |row| row.get(0))
}
fn head(db: &Connection) -> rusqlite::Result<RecipeCommitId> {
    db.query_row("SELECT commit_id FROM recipe_refs WHERE photo_id = ?1 AND name = ?2",
        params![PHOTO.as_bytes().as_slice(), WORKING], |row| read_id::<RecipeCommitId>(row, 0))
}
fn active_head(db: &Connection) -> rusqlite::Result<RecipeCommitId> {
    db.query_row("SELECT head_commit_id FROM photo_variants WHERE photo_id = ?1 AND id = ?2",
        params![PHOTO.as_bytes().as_slice(), VARIANT.as_bytes().as_slice()], |row| read_id::<RecipeCommitId>(row, 0))
}

fn exercise(root: &Path, args: &[String]) -> Result<String, CatalogError> {
    let [case, fault, race, variant_matches, attempt, intent_id]: &[String; 6] = args.try_into().unwrap();
    assert!(case.chars().all(|ch| ch.is_ascii_alphanumeric() || ch == '_'));
    assert_eq!(attempt, &format!("attempt-{case}"));
    assert_eq!(intent_id, "working-target");
    let fault = match fault.as_str() {
        "none" => Fault::None,
        "before-send" => Fault::BeforeSend,
        "before-commit" => Fault::BeforeCommit,
        "after-commit" => Fault::AfterCommit,
        "after-decision" => Fault::AfterDecision,
        _ => panic!("unknown fault"),
    };
    let race = match race.as_str() {
        "none" => Race::None,
        "before-begin" => Race::BeforeBegin,
        "after-check" => Race::AfterCheck,
        _ => panic!("unknown race"),
    };
    let variant_matches = variant_matches.parse::<bool>().unwrap();
    assert!(!(fault == Fault::BeforeSend && race != Race::None));
    let path = root.join(format!("{case}.sqlite"));
    setup(&path)?;
    let events = Arc::new(Mutex::new(Vec::new()));
    if race == Race::BeforeBegin {
        publish_rival(&path)?;
        events.lock().unwrap().push("rival-commit");
    }
    let (sender, receiver) = mpsc::channel();
    let handle = CatalogHandle { sender };
    let joining = if fault == Fault::BeforeSend {
        drop(receiver);
        None
    } else {
        let trace = Trace { events: Arc::clone(&events), path: path.clone(), after_check: race == Race::AfterCheck };
        Some(thread::spawn(move || worker(receiver, trace, fault)))
    };
    let request = intent(TARGET);
    let variant = if variant_matches { VARIANT } else { ANOTHER };
    let answer = handle.commit_recipe_for_variant(&request, variant);
    let (reply, acknowledged, event) = match answer {
        Ok(record) => ("ok", record.commit.id() == request.commit.id() && record.photo_id == request.photo_id, "reply-ok"),
        Err(error) => {
            let result = response_kind(&error);
            let event = if result != "actor-unavailable" { "reply-error" }
                else if fault == Fault::BeforeSend { "send-closed" }
                else { "reply-lost" };
            (result, false, event)
        }
    };
    events.lock().unwrap().push(event);
    if let Some(join) = joining { join.join().expect("isolated worker panicked")?; }
    let blocked_rival = events.lock().unwrap().contains(&"rival-busy");
    if blocked_rival {
        match publish_rival(&path) {
            Ok(()) => events.lock().unwrap().push("rival-commit"),
            Err(error) if response_kind(&error) == "head-conflict" => events.lock().unwrap().push("rival-head-conflict"),
            Err(error) => panic!("unmodeled delayed rival {error:?}"),
        }
    }
    let observed = connect(&path)?;
    let working = head(&observed)?;
    assert_eq!(working, active_head(&observed)?);
    let head = if working == OLD { "old" } else if working == TARGET { "target" }
        else if working == RIVAL { "rival" } else { panic!("unmodeled durable id") };
    let target = count(&observed, TARGET)?;
    let rival = count(&observed, RIVAL)?;
    let events = events.lock().unwrap();
    let received = events.contains(&"receive");
    Ok(format!("{{\"id\":{case:?},\"observed\":{{\"facts\":{{\"received\":{received},\"reply\":{reply:?},\"head\":{head:?},\"targetCommits\":{target},\"rivalCommits\":{rival},\"acknowledged\":{acknowledged}}},\"events\":{events:?}}}}}"))
}

fn main() {
    let dir = std::env::current_dir().unwrap();
    let args: Vec<_> = std::env::args().skip(1).collect();
    assert_eq!(args.len() % 6, 0);
    println!("{{\"sqlite\":{:?}}}", rusqlite::version());
    for case in args.chunks_exact(6) {
        println!("{}", exercise(&dir, case).expect("fixed Writer fixture"));
    }
}
