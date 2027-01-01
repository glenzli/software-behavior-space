use super::*;
use crate::storyboard_jobs::TaskDirectory;
use serde_json::json;

fn case_path(directory: &Path, label: &str) -> PathBuf {
    assert!(label.ends_with(".scproj"));
    assert_eq!(Path::new(label).components().count(), 1);
    directory.join(label)
}

fn label(directory: &Path, path: &Path) -> String {
    path.strip_prefix(directory).unwrap().to_str().unwrap().into()
}

fn normalized(directory: &Path, mut settings: Value) -> Value {
    for entry in settings["recentProjects"].as_array_mut().unwrap() {
        entry["path"] = label(directory, Path::new(entry["path"].as_str().unwrap())).into();
    }
    settings
}

#[test]
fn capture_synthetic_transitions() {
    let fixtures: Vec<Value> = serde_json::from_str(include_str!("fixtures.json")).unwrap();
    let mut records = Vec::new();
    for fixture in fixtures {
        let temp = TaskDirectory::create().unwrap();
        let root = temp.path();
        for file in fixture["files"].as_array().unwrap() {
            fs::write(case_path(root, file.as_str().unwrap()), b"fixture").unwrap();
        }
        for (alias, target) in fixture["aliases"].as_object().unwrap() {
            std::os::unix::fs::symlink(
                case_path(root, target.as_str().unwrap()),
                case_path(root, alias),
            ).unwrap();
        }
        let mut settings = fixture["initial"].clone();
        for entry in settings["recentProjects"].as_array_mut().unwrap() {
            entry["path"] = case_path(root, entry["path"].as_str().unwrap()).to_str().unwrap().into();
        }
        let settings_path = root.join(SETTINGS_FILE);
        write_private_json(&settings_path, &settings).unwrap();
        for (index, action) in fixture["actions"].as_array().unwrap().iter().enumerate() {
            let action_path = case_path(root, action["path"].as_str().unwrap());
            let action_path = action_path.to_str().unwrap();
            crate::start_trace();
            let returned = match action["op"].as_str().unwrap() {
                "remember" => remember_project(
                    &settings_path,
                    action_path,
                    action["name"].as_str().unwrap().into(),
                    action["lastOpened"].as_i64().unwrap(),
                ),
                "forget" => forget_project(&settings_path, action_path),
                op => panic!("unknown fixture operation: {op}"),
            }.unwrap();
            let trace: Vec<_> = crate::stop_trace()
                .into_iter()
                .map(|(kind, path)| json!({ "kind": kind, "path": label(root, &path) }))
                .collect();
            let returned = normalized(root, json!({"recentProjects": returned}));
            let persisted = normalized(root, serde_json::from_slice(&fs::read(&settings_path).unwrap()).unwrap());
            assert_eq!(returned["recentProjects"], persisted["recentProjects"]);
            records.push(json!({
                "fixture": fixture["id"],
                "step": index,
                "trace": trace,
                "returned": returned["recentProjects"],
                "persisted": persisted,
            }));
        }
    }
    println!("SBS_{}={}", VERSION, json!(records));
}
