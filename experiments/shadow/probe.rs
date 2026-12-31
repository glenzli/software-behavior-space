// Compiled as an example in an isolated, unmodified shadow-catalog snapshot.
// The two method names and the optional expected-state argument come from its public API.
use serde::Deserialize;
use serde_json::{Value, json};
use shadow_catalog::*;
use shadow_domain::{
    AssetLocation, EntityId, Platform, RecipeCommit, RecipeCommitId, RecipeId, RecipeSnapshot,
    RepresentationKind,
};
use std::io::{self, BufRead};

#[derive(Deserialize)]
struct Case {
    from: u32,
    to: u32,
    outcomes: [String; 2],
    slot: usize,
    gap: String,
    query: String,
    #[serde(default)]
    disk: bool,
}
fn location(name: &str) -> AssetLocation {
    AssetLocation::new(Platform::MacOs, name.as_bytes().to_vec(), name)
}
fn settings(quality: u32) -> String {
    json!({"format":"jpeg","quality":quality}).to_string()
}

fn seed(db: &mut Catalog, from: u32) -> (ExportPresetRevisionRecord, ExportJobRecord) {
    let src = db
        .register_asset(&RegisterAsset {
            kind: RepresentationKind::OriginalRaw,
            location: location("/synthetic/source.nef"),
            byte_len: 42,
            modified_at_ms: Some(1),
            now_ms: 1,
        })
        .unwrap();
    let commit = RecipeCommit::new(
        RecipeCommitId::new_v7(),
        RecipeId::new_v7(),
        vec![],
        RecipeSnapshot::empty(),
        None,
        2,
    )
    .unwrap();
    let rec = db
        .commit_recipe(&CommitRecipe {
            photo_id: src.photo_id,
            commit,
            update_refs: vec![],
        })
        .unwrap();
    let preset = db.create_export_preset("SBS", &settings(from), 3).unwrap();
    let items = ["/synthetic/a.jpg", "/synthetic/b.jpg"]
        .iter()
        .map(|name| NewExportItem {
            photo_id: src.photo_id,
            representation_id: src.representation_id,
            recipe_commit_id: rec.commit.id(),
            recipe_snapshot_digest: rec.snapshot_digest,
            edit_commit_id: None,
            source_identity_json: json!({"source":"synthetic"}).to_string(),
            render_plan_json: json!({"quality":"full"}).to_string(),
            output: location(name),
        })
        .collect();
    let job = db
        .enqueue_export_job(&EnqueueExportJob {
            settings: ExportSettingsSource::PresetRevision(preset.id),
            items,
            now_ms: 4,
        })
        .unwrap();
    (preset, job)
}

fn finish(
    db: &mut Catalog,
    item: ExportItemRecord,
    mode: &str,
    t: i64,
    publication: bool,
) -> ExportItemRecord {
    use ExportItemState::*;
    for (i, (expected_state, next_state)) in [
        (Preparing, Rendering),
        (Rendering, Encoding),
        (Encoding, WritingTemp),
    ]
    .into_iter()
    .enumerate()
    {
        db.advance_export_item(&AdvanceExportItem {
            item_id: item.id,
            expected_state,
            next_state,
            failure: None,
            receipt: None,
            now_ms: t + i as i64,
        })
        .unwrap();
    }
    let next_state = match mode {
        "ok" => Completed,
        "conflict" => PausedConflict,
        "soft" | "hard" => Failed,
        "stop" => Cancelled,
        "interrupt" => Interrupted,
        _ => panic!("unknown outcome"),
    };
    let receipt = NewExportOutputReceipt {
        output: item.output,
        output_format: "jpeg".into(),
        byte_len: 123,
        content_digest: Some([item.position as u8 + 1; 32]),
        receipt_json: "{}".into(),
    };
    if publication && matches!(next_state, Completed | PausedConflict) {
        let pending = ExportPublication {
            item_id: item.id,
            attempt_count: item.attempt_count,
            receipt,
        };
        db.record_export_publication(&pending).unwrap();
        let outcome = if next_state == Completed {
            ExportPublicationOutcome::Published
        } else {
            ExportPublicationOutcome::Conflict
        };
        assert!(
            db.resolve_export_publication(item.id, item.attempt_count, outcome, t + 3)
                .unwrap()
        );
        return db.export_item(item.id).unwrap().unwrap();
    }
    let failure = matches!(next_state, Failed | Interrupted).then(|| ExportFailure {
        code: "test".into(),
        message: "controlled worker outcome".into(),
        retryable: mode != "hard",
    });
    db.advance_export_item(&AdvanceExportItem {
        item_id: item.id,
        expected_state: WritingTemp,
        next_state,
        failure,
        receipt: (next_state == Completed).then_some(receipt),
        now_ms: t + 3,
    })
    .unwrap()
}

fn between(db: &mut Catalog, id: ExportJobId, op: &str, t: i64) {
    match op {
        "inspect" => {
            db.export_job_progress(id).unwrap();
        }
        "cancel" => {
            db.cancel_export_job(id, t).unwrap();
        }
        "recover" => {
            db.recover_and_requeue_interrupted_export_items(t).unwrap();
        }
        _ => panic!("unknown intervention"),
    }
}
fn read(db: &Catalog, job: &ExportJobRecord, slot: usize) -> (Value, Vec<ExportItemRecord>) {
    let saved = db.export_job(job.id).unwrap().unwrap();
    let items = db.export_job_items(job.id).unwrap();
    let listed = db.__LIST__().unwrap();
    let target = &items[slot];
    let sibling = &items[1 - slot];
    let value = json!({
        "job":saved.state.as_str(),"target":target.state.as_str(),
        "other":sibling.state.as_str(),"attempt":target.attempt_count,
        "retryable":target.error.as_ref().map(|e|e.retryable),
        "listed":listed.iter().any(|r|r.item_id==target.id && r.output==target.output),
        "frozen":saved.settings_json==job.settings_json && saved.settings_digest==job.settings_digest
          && saved.preset_revision_id==job.preset_revision_id,
    });
    (value, items)
}

fn probe(c: Case) -> Value {
    let dir = c.disk.then(|| tempfile::tempdir().unwrap());
    let path = dir.as_ref().map(|dir| dir.path().join("catalog.sqlite"));
    let mut db = match &path {
        Some(p) => Catalog::open(p),
        None => Catalog::open_in_memory(),
    }
    .unwrap();
    let (preset, job) = seed(&mut db, c.from);
    assert_eq!(job.settings_json, settings(c.from));
    let mut initial = Vec::new();
    for (i, mode) in c.outcomes.iter().enumerate() {
        let now = 5 + 6 * i as i64;
        let claimed = db.claim_next_export_item(now).unwrap().unwrap();
        assert_eq!(claimed.position, i as u32);
        initial.push(finish(&mut db, claimed, mode, now + 1, c.disk));
    }
    let target = &initial[c.slot];
    let edit = db
        .revise_export_preset(preset.preset_id, &settings(c.to), 18)
        .unwrap();
    assert_eq!(edit.revision, 2);
    assert_eq!(edit.settings_json, settings(c.to));
    if let Some(p) = &path {
        drop(db);
        db = Catalog::open(p).unwrap();
    }
    between(&mut db, job.id, &c.gap, 19);
    let (before, prior) = read(&db, &job, c.slot);
    let receipts = |db: &Catalog| {
        initial
            .iter()
            .map(|r| db.export_output_receipt(r.id).unwrap())
            .collect::<Vec<_>>()
    };
    let original = receipts(&db);
    let mut accepted = None;
    if c.query == "retry" {
        // Always probe the public method, including when the list did not offer it.
        accepted = Some(match db.__CLAIM__(target.id, __TIME__) {
            Ok(item) => {
                assert_eq!(item.id, target.id);
                true
            }
            Err(
                CatalogError::ExportItemStateMismatch { .. }
                | CatalogError::InvalidExportTransition { .. }
                | CatalogError::InvalidExport(_),
            ) => false,
            Err(error) => panic!("unexpected claim error: {error:?}"),
        });
    } else {
        between(&mut db, job.id, &c.query, 20);
    }
    if let Some(p) = &path {
        drop(db);
        db = Catalog::open(p).unwrap();
    }
    let (after, items) = read(&db, &job, c.slot);
    let same = initial.iter().zip(&items).all(|(a, b)| {
        a.id == b.id
            && a.job_id == b.job_id
            && a.recipe_commit_id == b.recipe_commit_id
            && a.recipe_snapshot_digest == b.recipe_snapshot_digest
            && a.source_identity_digest == b.source_identity_digest
            && a.render_plan_digest == b.render_plan_digest
            && a.output == b.output
            && a.photo_id == b.photo_id
            && a.representation_id == b.representation_id
    });
    let current = receipts(&db);
    let intact = original == current
        && initial.iter().zip(&current).all(|(a, r)| {
            if a.state == ExportItemState::Completed {
                r.as_ref().is_some_and(|r| {
                    r.output == a.output && r.content_digest == Some([a.position as u8 + 1; 32])
                })
            } else {
                r.is_none()
            }
        });
    let mut finalized = None;
    if c.disk && accepted == Some(true) {
        let row = finish(&mut db, items[c.slot].clone(), "ok", 22, true);
        drop(db);
        db = Catalog::open(path.as_ref().unwrap()).unwrap();
        let receipt = db.export_output_receipt(row.id).unwrap().unwrap();
        let saved = db.export_job(job.id).unwrap().unwrap();
        finalized = Some(
            receipt.output == target.output
                && saved.settings_json == settings(c.from)
                && row.attempt_count == 2
                && row.state == ExportItemState::Completed
                && db.export_output_receipt(items[1 - c.slot].id).unwrap() == original[1 - c.slot],
        );
    }
    json!({"before":before,"accepted":accepted,"after":after,
        "same":same,"receipts":intact,"untouched":items[1-c.slot]==prior[1-c.slot],
        "noWrite":items==prior,"finalized":finalized})
}
fn main() {
    for line in io::stdin().lock().lines() {
        println!("{}", probe(serde_json::from_str(&line.unwrap()).unwrap()));
    }
}
