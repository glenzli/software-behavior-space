// Loaded as a test-only child of the export queue service in a fresh Git archive.
use super::*;
use serde_json::{Value, json};
use std::fs;

fn exercise(
    mode: &str,
    gap: &str,
    destination: &str,
    reopen: bool,
    changed: bool,
    conflict_flag: bool,
) -> Value {
    let private = tempfile::tempdir().unwrap();
    let dir = private.path();
    let source = dir.join("input.png");
    let out = dir.join("output.jpg");
    image::RgbImage::from_pixel(8, 6, image::Rgb([31, 115, 207]))
        .save(&source)
        .unwrap();
    let open =
        || crate::open_desktop_session_at(&dir.join("db.sqlite"), &dir.join("cache")).unwrap();
    let mut session = open();
    let fp = fingerprint_source(&source).unwrap();
    let asset = session
        .catalog
        .register_asset(&shadow_catalog::RegisterAsset {
            kind: shadow_domain::RepresentationKind::OriginalRaster,
            location: shadow_native_path::native_location(&source),
            byte_len: fp.byte_len,
            modified_at_ms: fp.modified_at_ms,
            now_ms: 1,
        })
        .unwrap();
    let target = ffi::FfiDurableExportTarget {
        recipe_commit_id: String::new(),
        representation_id: String::new(),
        photo_id: asset.photo_id.to_string(),
        source_path: source.display().to_string(),
        output_path: crate::native_path_ffi::location_to_ffi(&shadow_native_path::native_location(
            &out,
        ))
        .unwrap(),
    };
    let job = session
        .enqueue_durable_export_job(
            vec![target],
            r#"{"schema":"shadow-output-recipe-20260830.1","format":"jpeg","quality":80}"#,
        )
        .unwrap();
    let first = session.claim_next_durable_export_item().unwrap();
    let id = &first.item_id;
    session.begin_durable_export_render(id).unwrap();
    session.begin_durable_export_encoding(id).unwrap();
    session.begin_durable_export_write(id).unwrap();
    if mode == "conflict" {
        session.pause_durable_export_conflict(id).unwrap();
    } else {
        session
            .fail_durable_export_item(
                id,
                ffi::FfiDurableExportItemState::WritingTemp,
                "test",
                "controlled worker outcome",
                mode == "soft",
            )
            .unwrap();
    }
    if reopen {
        drop(session);
        session = open();
    }
    match gap {
        "cancel" => {
            session.cancel_durable_export_job(&job.job_id).unwrap();
        }
        "recover" => {
            session.recover_durable_export_queue().unwrap();
        }
        "inspect" => {
            session.durable_export_progress(&job.job_id).unwrap();
        }
        _ => unreachable!(),
    }
    match destination {
        "absent" => (),
        "file" => fs::write(&out, b"reserved").unwrap(),
        "directory" => fs::create_dir(&out).unwrap(),
        "dangling" => std::os::unix::fs::symlink(dir.join("missing"), &out).unwrap(),
        _ => unreachable!(),
    }
    if changed {
        fs::write(&source, b"SBS fixture replacement").unwrap();
    }
    let source_matches = fingerprint_source(&source).unwrap() == fp;
    let exists = out.exists();
    let entry = fs::symlink_metadata(&out).is_ok();
    let stored = session
        .catalog
        .export_item(parse_item_id(id).unwrap())
        .unwrap()
        .unwrap();
    let list = session.retryable_durable_export_outputs().unwrap();
    let listed = list.iter().any(|r| r.item_id == *id);
    let result = session.retry_durable_export_output(id, conflict_flag);
    let mut rendered = false;
    let outcome = match result {
        Err(e) => {
            assert!(e.to_string().contains("no longer eligible"), "{e:#}");
            "rejected"
        }
        Ok(item) if !item.has_item => "occupied",
        Ok(item) => {
            assert_eq!(item.item_id, *id);
            assert_eq!(item.settings_json, first.settings_json);
            assert_eq!(item.recipe_commit_id, first.recipe_commit_id);
            assert_eq!(item.attempt_count, 2);
            session.begin_durable_export_render(id).unwrap();
            let mut run = new_durable_export_raster_run();
            match run.prepare(&session, &item, 8) {
                Ok(pixels) => {
                    assert_eq!(pixels.pixels().bytes.len(), 8 * 6 * 3);
                    rendered = true;
                }
                Err(e) => {
                    assert_eq!(e.to_string(), SOURCE_CHANGED);
                }
            }
            "claimed"
        }
    };
    let after = session
        .catalog
        .export_item(parse_item_id(id).unwrap())
        .unwrap()
        .unwrap();
    if outcome != "claimed" {
        assert_eq!(stored, after);
    }
    match destination {
        "file" => assert_eq!(fs::read(&out).unwrap(), b"reserved"),
        "directory" => assert!(out.is_dir() && fs::read_dir(&out).unwrap().next().is_none()),
        "dangling" => assert_eq!(fs::read_link(&out).unwrap(), dir.join("missing")),
        "absent" => assert!(fs::symlink_metadata(&out).is_err()),
        _ => unreachable!(),
    }
    json!({"mode":mode,"gap":gap,"destination":destination,"reopen":reopen,"changed":changed,
        "conflictFlag":conflict_flag,"target":stored.state.as_str(),"retryable":stored.error.map(|e|e.retryable),
        "listed":listed,"matches":source_matches,"exists":exists,"entry":entry,
        "outcome":outcome,"rendered":rendered,"attempt":after.attempt_count})
}

#[test]
fn sbs_cross_layer() {
    let mut data = Vec::new();
    for mode in ["conflict", "soft", "hard"] {
        for gap in ["inspect", "cancel", "recover"] {
            for destination in ["absent", "file", "directory", "dangling"] {
                for bits in 0..8 {
                    data.push(exercise(
                        mode,
                        gap,
                        destination,
                        bits & 1 != 0,
                        bits & 2 != 0,
                        bits & 4 != 0,
                    ));
                }
            }
        }
    }
    fs::write(
        std::env::var("SBS_RESULT").unwrap(),
        serde_json::to_vec(&data).unwrap(),
    )
    .unwrap();
}
