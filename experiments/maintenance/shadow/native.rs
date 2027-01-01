use super::*;
use serde_json::{Value, json};

fn patch(id: &str, photo: PhotoId, old: PhotoDecisionState, flag: PhotoFlag, rating: u8)
    -> NewPhotoDecisionEvent {
    NewPhotoDecisionEvent {
        event_id: id.into(), photo_id: photo, occurred_at_unix_ms: 500,
        origin: PhotoDecisionOrigin::Human, expected_head_sequence: old.head_sequence,
        before_flag: old.flag, before_rating: old.rating, after_flag: flag, after_rating: rating,
    }
}

fn stamp(state: PhotoDecisionState) -> Value {
    json!([state.head_sequence, state.flag.as_str(), state.rating])
}

fn observe(catalog: &Catalog, first: PhotoId, second: PhotoId) -> Value {
    let count = |table| catalog.connection.query_row(&format!("SELECT COUNT(*) FROM {table}"),
        [], |row| row.get::<_, i64>(0)).unwrap();
    let decision_heads: Vec<(i64, i64)> = catalog.connection.prepare(
        "SELECT sequence, before_head_sequence FROM photo_decision_events ORDER BY sequence")
        .unwrap().query_map([], |row| Ok((row.get(0)?, row.get(1)?))).unwrap()
        .collect::<Result<_, _>>().unwrap();
    json!({
        "first": stamp(catalog.photo_decision_state(first).unwrap()),
        "second": stamp(catalog.photo_decision_state(second).unwrap()),
        "events": decision_heads,
        "albums": count("library_albums"),
        "memberships": count("library_album_memberships"),
    })
}

fn outsider_aba(other: &mut Catalog, target: PhotoId, original: PhotoDecisionState) {
    let middle = other.append_photo_decision_event(&patch(
        "outside-middle", target, original, PhotoFlag::Unflagged, 2)).unwrap();
    other.append_photo_decision_event(&patch("outside-restore", target,
        middle.after_state().unwrap(), original.flag, original.rating)).unwrap();
}

fn open_two(name: &str) -> (Catalog, Catalog, PhotoId, PhotoId) {
    let directory = std::env::var("SBS_SHADOW_FIXTURES").unwrap();
    let path = Path::new(&directory).join(format!("{name}.sqlite3"));
    let mut primary = Catalog::open(&path, true).unwrap();
    let first = primary.register_fixture(1);
    let second = primary.register_fixture(2);
    let other = Catalog::open(&path, false).unwrap();
    (primary, other, first, second)
}

fn classify<T>(result: Result<T, CatalogError>) -> &'static str {
    match result {
        Ok(_) => "accepted",
        Err(CatalogError::PhotoDecisionHeadMismatch { .. }) => "head-mismatch",
        Err(CatalogError::PhotoDecisionBeforeStateMismatch { .. }) => "before-mismatch",
        Err(CatalogError::Sql(rusqlite::Error::SqliteFailure(code, _)))
            if code.code == rusqlite::ErrorCode::DatabaseBusy => "database-busy",
        Err(error) => panic!("unexpected fixture result: {error:?}"),
    }
}

fn single(name: &str, aba: bool) -> Value {
    let (mut catalog, mut other, first, second) = open_two(name);
    let saved = other.append_photo_decision_event(&patch("seed", second,
        PhotoDecisionState::default(), PhotoFlag::Picked, 3)).unwrap().after_state().unwrap();
    let pending = patch("pending", second, saved, PhotoFlag::Picked, 4);
    if aba { outsider_aba(&mut other, second, saved); }
    let before = observe(&other, first, second);
    let result = classify(catalog.append_photo_decision_event(&pending));
    json!({"id": name, "before": before, "outcome": result, "after": observe(&other, first, second)})
}

#[cfg(feature = "apply")]
fn apply(name: &str, mode: &str) -> Value {
    use decision::ReviewAlbumSnapshot;
    let (mut catalog, mut other, first, second) = open_two(name);
    let saved = other.append_photo_decision_event(&patch("seed", second,
        PhotoDecisionState::default(), PhotoFlag::Picked, 3)).unwrap().after_state().unwrap();
    let staged = [
        patch("batch-first", first, PhotoDecisionState::default(), PhotoFlag::Picked, 5),
        patch("batch-second", second, saved, PhotoFlag::Rejected, 0),
    ];
    if mode == "aba" { outsider_aba(&mut other, second, saved); }
    let album = ReviewAlbumSnapshot { name: "Shortlist".into(), photo_ids: vec![first, second] };
    let before = observe(&other, first, second);
    let outcome = if mode == "busy" {
        let lock = other.connection.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate).unwrap();
        let result = classify(catalog.apply_review_batch(&staged, Some(&album), 600));
        lock.rollback().unwrap();
        result
    } else {
        classify(catalog.apply_review_batch(&staged, Some(&album), 600))
    };
    json!({"id": name, "before": before, "outcome": outcome, "after": observe(&other, first, second)})
}

#[cfg(feature = "undo")]
fn undo(name: &str, mode: &str) -> Value {
    use decision::{ReviewAlbumSnapshot, ReviewBatchUndoResult};
    let (mut catalog, mut other, first, second) = open_two(name);
    let album = ReviewAlbumSnapshot { name: "Shortlist".into(), photo_ids: vec![first, second] };
    let staged = [
        patch("batch-first", first, PhotoDecisionState::default(), PhotoFlag::Rejected, 0),
        patch("batch-second", second, PhotoDecisionState::default(), PhotoFlag::Picked, 5),
    ];
    let receipt = catalog.apply_review_batch(&staged, Some(&album), 600).unwrap();
    if mode != "clean" && mode != "album-changed" {
        outsider_aba(&mut other, second, receipt.decisions[1].after_state().unwrap());
    }
    if mode == "album-changed" {
        other.connection.execute("UPDATE library_albums SET name = 'Changed', updated_at_ms = 650", []).unwrap();
    }
    let result;
    let before = observe(&other, first, second);
    #[cfg(feature = "mutants")]
    {
        result = match mode {
            "no-front" => catalog.undo_without_front(&receipt, &[first, second], 700),
            "no-both" => catalog.undo_without_heads(&receipt, &[first, second], 700),
            "early-commit" => catalog.undo_early_commit(&receipt, &[first, second], 700),
            _ => catalog.undo_review_batch(&receipt, &[first, second], 700),
        };
    }
    #[cfg(not(feature = "mutants"))]
    {
        result = catalog.undo_review_batch(&receipt, &[first, second], 700);
    }
    let outcome = match result.unwrap() {
        ReviewBatchUndoResult::Undone(_) => "undone",
        ReviewBatchUndoResult::AlbumChanged => "album-changed",
        ReviewBatchUndoResult::DecisionsChanged => "decisions-changed",
    };
    json!({"id": name, "before": before, "outcome": outcome, "after": observe(&other, first, second)})
}

#[cfg(feature = "mutants")]
fn wrong_initial_head(name: &str, omit_front: bool) -> Value {
    let (mut catalog, mut other, first, second) = open_two(name);
    let foreign = other.append_photo_decision_event(&patch("foreign", first,
        PhotoDecisionState::default(), PhotoFlag::Picked, 1)).unwrap().sequence;
    let simulated = PhotoDecisionState { head_sequence: foreign, ..PhotoDecisionState::default() };
    let request = patch("initial", second, simulated, PhotoFlag::Picked, 2);
    let before = observe(&other, first, second);
    let result = if omit_front {
        let transaction = catalog.connection.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
            .unwrap();
        let outcome = classify(Catalog::append_without_front(&transaction, &request));
        if outcome == "accepted" { transaction.commit().unwrap(); }
        outcome
    } else {
        classify(catalog.append_photo_decision_event(&request))
    };
    json!({"id": name, "before": before, "outcome": result, "after": observe(&other, first, second)})
}

#[test]
fn capture_fixed_schedules() {
    let mut out = vec![single("single-clean", false), single("single-aba", true)];
    #[cfg(feature = "apply")]
    out.extend([apply("apply-clean", "clean"), apply("apply-aba", "aba"), apply("apply-busy", "busy")]);
    #[cfg(feature = "undo")]
    out.extend([undo("undo-clean", "clean"), undo("undo-aba", "aba"), undo("undo-album-changed", "album-changed")]);
    #[cfg(feature = "mutants")]
    out.extend([undo("undo-no-front", "no-front"), undo("undo-no-both", "no-both"),
        undo("undo-early-commit", "early-commit"),
        wrong_initial_head("initial-wrong-head", false),
        wrong_initial_head("initial-wrong-head-no-front", true)]);
    println!("SBS_SHADOW={}", json!({"sqlite": rusqlite::version(), "rows": out}));
}
