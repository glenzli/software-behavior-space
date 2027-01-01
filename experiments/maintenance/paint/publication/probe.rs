use std::{
    env, fs,
    io::{self, Read},
};

const MAX_PROJECT_BYTES: usize = 4 * 1024 * 1024 * 1024;

#[allow(dead_code)]
mod read_stream {
    pub struct SnapshotRange;

    impl SnapshotRange {
        pub fn copy_to(&self, _: &mut impl std::io::Write) -> std::io::Result<()> {
            Err(std::io::Error::other("native assets are outside the blank project probe"))
        }
    }
}

#[allow(dead_code)]
mod store {
    include!(env!("PAINT_MAINTENANCE_STORE_RS"));
}

fn main() -> io::Result<()> {
    let mut prefix = Vec::new();
    io::stdin().read_to_end(&mut prefix)?;
    assert!(prefix.starts_with(b"PNT1"));
    assert_eq!(u32::from_le_bytes(prefix[4..8].try_into().unwrap()) as usize, prefix.len() - 8);
    let manifest: serde_json::Value = serde_json::from_slice(&prefix[8..])?;
    let layers = manifest["layers"].as_array().expect("missing Paint layers");
    assert_eq!(layers.len(), 1);
    assert!(layers[0]["tiles"].as_array().unwrap().is_empty());
    assert!(layers[0]["source"].is_null());
    let selected = layers[0]["id"].as_str().expect("missing layer identifier");
    let base = env::current_dir()?;
    let mut evidence = vec![];
    for scenario in ["incomplete-prefix", "head-directory", "legacy-directory", "success"] {
        let private = tempfile::tempdir_in(&base)?;
        let root = private.path();
        let legacy = root.join("latest.paintdraft");
        let head = root.join("latest.paintindex");
        assert!(store::Reader::open(root)?.is_none());
        if scenario == "legacy-directory" {
            fs::create_dir(&legacy)?;
        }
        let catalog = store::Catalog { selected_id: selected.to_owned(), assets: vec![] };
        let mut update = store::Update::start(root, catalog, prefix.len())?;
        assert!(update.missing().is_empty());
        let count = prefix.len() - usize::from(scenario == "incomplete-prefix");
        update.append(&prefix[..count])?;
        if scenario == "head-directory" {
            fs::create_dir(&head)?;
        }
        let result = update.commit(&legacy);
        let head_after_return = head.is_file();
        let error_kind = result.as_ref().err().map(|error| format!("{:?}", error.kind()));
        if scenario == "head-directory" {
            assert!(head.is_dir());
            fs::remove_dir(&head)?;
        }
        if scenario == "legacy-directory" {
            assert!(legacy.is_dir());
            fs::remove_dir(&legacy)?;
        }
        let reopened = store::Reader::open(root)?;
        let present = reopened.is_some();
        let matches_payload = reopened.as_ref().is_some_and(|reader| {
            reader.prefix() == prefix && reader.catalog().selected_id == selected
        });
        assert_eq!(present, matches_payload);
        drop(reopened);
        store::clear(root, &legacy)?;
        let empty_after_clear = store::Reader::open(root)?.is_none();
        assert!(empty_after_clear);
        evidence.push(serde_json::json!({
            "scenario": scenario, "initiallyPresent": false, "ok": result.is_ok(),
            "headAfterReturn": head_after_return, "present": present, "matchesPayload": matches_payload, "emptyAfterExplicitClear": empty_after_clear,
            "errorKind": error_kind, "bytesAppended": count, "payloadBytes": prefix.len(),
        }));
    }
    println!("{}", serde_json::to_string(&evidence)?);
    Ok(())
}
