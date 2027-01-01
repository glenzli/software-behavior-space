use std::{fs, path::{Path, PathBuf}};

// The unique per-case directory supplies uniqueness.
mod uuid {
    pub struct Uuid;
    impl Uuid {
        pub fn now_v7() -> &'static str { "controlled" }
    }
}

fn inspect_directory(root: &Path, prefix: &str, items: &mut Vec<(String, String, Option<String>)>) {
    for entry in fs::read_dir(root).unwrap() {
        let entry = entry.unwrap();
        let file_name = entry.file_name().into_string().unwrap();
        let entry_label = format!("{prefix}{file_name}");
        let file_type = entry.file_type().unwrap();
        if file_type.is_dir() {
            items.push((entry_label.clone(), "directory".into(), None));
            inspect_directory(&entry.path(), &format!("{entry_label}/"), items);
        } else {
            assert!(file_type.is_file());
            items.push((entry_label, "file".into(), Some(fs::read_to_string(entry.path()).unwrap())));
        }
    }
}

fn inspect(root: &Path) -> String {
    let mut result = Vec::new();
    inspect_directory(root, "", &mut result);
    result.sort();
    let parts = result.into_iter().map(|(path, kind, contents)| {
        let contents = contents.map(|value| quote(&value)).unwrap_or_else(|| "null".into());
        format!("{{\"path\":{},\"kind\":{},\"contents\":{contents}}}", quote(&path), quote(&kind))
    }).collect::<Vec<_>>();
    format!("[{}]", parts.join(","))
}

fn effect(phase: &str, root: &Path) -> String {
    format!("{{\"phase\":{},\"tree\":{}}}", quote(phase), inspect(root))
}

fn stage_probe(root: &Path, action: &str) -> String {
    assert!(root.is_absolute() && root.read_dir().unwrap().next().is_none());
    let target = root.join("published.deck");
    if action == "already-there" {
        fs::create_dir(&target).unwrap();
        fs::write(target.join("guard"), b"prior destination").unwrap();
    }
    let before = effect("before", root);
    let stage = match ProjectStage::new(&target) {
        Ok(stage) => stage,
        Err(error) => {
            let after = effect("after-new-refusal", root);
            return observation(returned(Err::<(), _>(error), |_| "null".into()), format!("[{before},{after}]"));
        }
    };
    assert_eq!(stage.path.parent().unwrap().parent(), Some(root));
    fs::create_dir(&stage.path).unwrap();
    fs::write(stage.path.join("page"), b"synthetic deck").unwrap();
    fs::write(stage.path.with_file_name("scratch"), b"synthetic staging only").unwrap();
    if action == "conflict" {
        fs::create_dir(&target).unwrap();
        fs::write(target.join("guard"), b"competing destination").unwrap();
    }
    let prepared = effect("prepared", root);
    let answer = if action == "abandon" {
        drop(stage);
        Ok(())
    } else {
        stage.publish()
    };
    observation(returned(answer, |_| "null".into()),
        format!("[{before},{prepared},{}]", effect("after", root)))
}
