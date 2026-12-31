// Compile the local storage owner unchanged. Only blank, asset-free Paint fixtures enter
// this executable. No Tauri runtime, production path resolution or external file snapshots.
use std::{
    env, fs,
    io::{self, Read, Write},
    path::Path,
    process::{Command, Stdio},
};

const MAX_PROJECT_BYTES: usize = 4 * 1024 * 1024 * 1024;

#[allow(dead_code)]
mod read_stream {
    pub struct SnapshotRange;
    impl SnapshotRange {
        pub fn copy_to(&self, _: &mut impl std::io::Write) -> std::io::Result<()> {
            Err(std::io::Error::other(
                "external assets are outside the fixture",
            ))
        }
    }
}

#[allow(dead_code)]
mod store {
    include!(env!("PAINT_STORE_RS"));
}

fn prepare(root: &Path, bytes: &[u8]) -> io::Result<store::Update> {
    let doc: serde_json::Value = serde_json::from_slice(&bytes[8..])?;
    let catalog = store::Catalog {
        selected_id: doc["layers"][0]["id"].as_str().unwrap().to_owned(),
        assets: vec![],
    };
    let mut update = store::Update::start(root, catalog, bytes.len())?;
    assert!(update.missing().is_empty());
    update.append(bytes)?;
    Ok(update)
}

fn inspect(root: &Path, expected: &[u8]) -> io::Result<serde_json::Value> {
    let reader = store::Reader::open(root)?.expect("no committed index");
    assert_eq!(reader.prefix(), expected);
    let doc: serde_json::Value = serde_json::from_slice(&reader.prefix()[8..])?;
    assert_eq!(reader.catalog().selected_id, doc["layers"][0]["id"]);
    Ok(doc["layers"][0]["name"].clone())
}

fn main() -> io::Result<()> {
    let mut bytes = Vec::new();
    io::stdin().read_to_end(&mut bytes)?;
    if env::args().nth(1).as_deref() == Some("stop-before-commit") {
        let root = env::current_dir()?;
        assert_eq!(
            fs::read(root.join("probe.token"))?,
            env::var("PROBE_TOKEN").unwrap().as_bytes()
        );
        let _staged = prepare(&root, &bytes)?;
        // Skip Rust destructors. The lock is released on process exit.
        std::process::exit(73);
    }
    let pair: Vec<Vec<u8>> = serde_json::from_slice(&bytes)?;
    assert_eq!(pair.len(), 2);
    let temp = tempfile::tempdir()?;
    let root = temp.path();
    let legacy = root.join("latest.paintdraft");
    let token = format!("isolated-{}", std::process::id());
    fs::write(root.join("probe.token"), &token)?;
    prepare(root, &pair[0])?.commit(&legacy)?;
    let before = inspect(root, &pair[0])?;
    let mut child = Command::new(env::current_exe()?)
        .current_dir(root)
        .arg("stop-before-commit")
        .env("PROBE_TOKEN", token)
        .stdin(Stdio::piped())
        .spawn()?;
    child.stdin.take().unwrap().write_all(&pair[1])?;
    assert_eq!(child.wait()?.code(), Some(73));
    let after_exit = inspect(root, &pair[0])?;
    prepare(root, &pair[1])?.commit(&legacy)?;
    let retry = inspect(root, &pair[1])?;
    store::clear(root, &legacy)?;
    assert!(store::Reader::open(root)?.is_none());
    println!(
        "{}",
        serde_json::json!({"before":before,"afterExit":after_exit,
        "afterRetry":retry,"emptyAfterClear":true,"exitBeforeCommit":73})
    );
    Ok(())
}
