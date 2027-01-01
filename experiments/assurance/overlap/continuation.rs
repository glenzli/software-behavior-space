use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

const B: RecipeCommitId = RecipeCommitId([b'b'; 16]);
const INTENT: &str = "working-target";

struct Gate {
    hit: SyncSender<u32>,
    release: mpsc::Receiver<()>,
}
thread_local! { static OVERLAP_GATE: RefCell<Option<Gate>> = const { RefCell::new(None) }; }

fn overlap_checkpoint(transaction: &Transaction<'_>) {
    if let Some(gate) = OVERLAP_GATE.with(|slot| slot.take()) {
        assert_eq!(head(transaction).unwrap(), TARGET);
        let staged = count(transaction, TARGET).unwrap();
        assert_eq!(staged, 1);
        gate.hit.send(staged).unwrap();
        gate.release.recv().expect("release A's fixture barrier");
    }
}

fn label(id: RecipeCommitId) -> &'static str {
    if id == OLD { "old" } else if id == TARGET { "A" } else if id == B { "B" }
    else { panic!("unexpected working head") }
}

struct State { head: &'static str, a: u32, b: u32 }
impl State {
    fn bound(db: &Connection) -> rusqlite::Result<Self> {
        let id = head(db)?;
        assert_eq!(id, active_head(db)?);
        Ok(Self { head: label(id), a: count(db, TARGET)?, b: count(db, B)? })
    }
    fn json(&self) -> String {
        format!("{{\"head\":{:?},\"aCommits\":{},\"bCommits\":{}}}", self.head, self.a, self.b)
    }
}

struct Receipt { reply: &'static str, receipt: Option<&'static str>, acknowledged: bool }
impl Receipt {
    fn take(result: Result<RecipeCommitRecord, CatalogError>, submitted: &CommitRecipe) -> Self {
        match result {
            Ok(record) => Self { reply: "ok", receipt: Some(label(record.commit.id())),
                acknowledged: record.photo_id == submitted.photo_id && record.commit.id() == submitted.commit.id() },
            Err(error) => Self { reply: response_kind(&error), receipt: None, acknowledged: false },
        }
    }
    fn json(&self, attempt: &str, expected: RecipeCommitId) -> String {
        let receipt = self.receipt.map(|id| format!("{id:?}")).unwrap_or_else(|| "null".to_string());
        format!("{{\"attempt\":{attempt:?},\"intent\":{INTENT:?},\"expected\":{:?},\"reply\":{:?},\"receipt\":{receipt},\"acknowledged\":{}}}",
                label(expected), self.reply, self.acknowledged)
    }
}

fn observer_case(name: &str, rollback: bool, retarget: bool) -> Result<String, CatalogError> {
    let db_path = std::env::current_dir().unwrap().join(format!("overlap-{name}.sqlite"));
    setup(&db_path)?;
    let observer = connect(&db_path)?;
    let (tx_a, rx_a) = mpsc::channel();
    let (hit, stopped) = mpsc::sync_channel(0);
    let (unblock, release) = mpsc::sync_channel(0);
    let trace_a = Arc::new(Mutex::new(Vec::new()));
    let a_trace = Trace { events: Arc::clone(&trace_a), path: db_path.clone(), after_check: false };
    let writer_a = thread::spawn(move || {
        OVERLAP_GATE.with(|slot| slot.replace(Some(Gate { hit, release })));
        worker(rx_a, a_trace, if rollback { Fault::BeforeCommit } else { Fault::AfterCommit })
    });
    let returned_a = Arc::new(AtomicBool::new(false));
    let local_returned = Arc::clone(&returned_a);
    let caller_a = thread::spawn(move || {
        let request = intent(TARGET);
        let result = CatalogHandle { sender: tx_a }.commit_recipe_for_variant(&request, VARIANT);
        let receipt = Receipt::take(result, &request);
        local_returned.store(true, Ordering::SeqCst);
        receipt
    });
    let staged = stopped.recv_timeout(Duration::from_secs(2)).expect("A must reach the fixture barrier");
    let early = State::bound(&observer)?;
    let a_returned_early = returned_a.load(Ordering::SeqCst);
    assert!(!a_returned_early);
    unblock.send(()).unwrap();
    let a = caller_a.join().expect("first caller");
    writer_a.join().expect("first writer")?;
    let after_a = State::bound(&observer)?;

    let expected = if retarget { head(&observer)? } else { OLD };
    let mut request = intent(B);
    request.commit.parents = vec![expected];
    request.update_refs[0].expectation = Some(RecipeRefExpectation::At(expected));
    let (tx_b, rx_b) = mpsc::channel();
    let trace_b = Arc::new(Mutex::new(Vec::new()));
    let b_trace = Trace { events: Arc::clone(&trace_b), path: db_path, after_check: false };
    let writer_b = thread::spawn(move || worker(rx_b, b_trace, Fault::None));
    let b = Receipt::take(CatalogHandle { sender: tx_b }.commit_recipe_for_variant(&request, VARIANT), &request);
    writer_b.join().expect("second writer")?;
    let after_b = State::bound(&observer)?;
    let a_trace = trace_a.lock().unwrap();
    let b_trace = trace_b.lock().unwrap();
    Ok(format!("{{\"id\":{name:?},\"early\":{},\"aStaged\":{staged},\"aReturnedEarly\":{a_returned_early},\"first\":{},\"afterA\":{},\"second\":{},\"afterB\":{},\"aTrace\":{a_trace:?},\"bTrace\":{b_trace:?}}}",
        early.json(), a.json("A", OLD), after_a.json(), b.json("B", expected), after_b.json()))
}

fn main() {
    println!("{{\"sqlite\":{:?}}}", rusqlite::version());
    for (name, rollback, retarget) in [("published-lost", false, false), ("rollback-lost", true, false),
        ("retargeted", false, true)] {
        println!("{}", observer_case(name, rollback, retarget).expect("isolated two-attempt fixture"));
    }
}
