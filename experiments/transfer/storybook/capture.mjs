import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { promisify } from 'node:util';
import { fixtures } from './fixtures.mjs';
import { prepareOfflineCargo } from './offline-cargo.mjs';

const exec = promisify(execFile);
const sha256 = source => createHash('sha256').update(source).digest('hex');
const sourcePaths = [
  'src/recent_projects.rs',
  'src/app_instance.rs',
  'src/instance_lock.rs',
  'src/storyboard_jobs.rs',
  'Cargo.lock',
];
const beforeRememberStart = '    tokio::task::spawn_blocking(move || {\n        update_recent(&settings_path(&app)?, ';
const writeCommandEnd = '\n    })\n    .await\n    .map_err(|_| WRITE_FAILED.to_string())?\n}';

function replaceOnce(source, before, after) {
  const index = source.indexOf(before);
  assert.ok(index >= 0 && source.indexOf(before, index + before.length) === -1, 'unexpected source anchor: ' + before);
  return source.slice(0, index) + after + source.slice(index + before.length);
}

function item(source, signature) {
  // These pinned files lay out each selected function at the top level.
  const start = source.indexOf('\n' + signature);
  const end = source.indexOf('\n}\n', start + 1);
  assert.ok(start >= 0 && end > start && source.lastIndexOf('\n' + signature) === start, signature);
  return source.slice(start + 1, end + 2);
}

function updateBody(command) {
  const start = command.indexOf(beforeRememberStart);
  const end = command.indexOf(writeCommandEnd);
  assert.ok(start >= 0 && end > start && command.endsWith(writeCommandEnd), 'unrecognized Tauri wrapper');
  return '    update_recent(settings_path, ' + command.slice(start + beforeRememberStart.length, end);
}

function projectRecent(source, version, harness) {
  let projected = replaceOnce(source, 'use chrono::Utc;\n', '');
  projected = replaceOnce(projected, 'use tauri::{AppHandle, Manager};\n', '');
  projected = replaceOnce(projected, item(projected, 'fn settings_path('), '');
  const list = item(projected, 'pub async fn list_recent_storybook_projects(');
  projected = replaceOnce(projected, '#[tauri::command]\n' + list, '');
  const remember = item(projected, 'pub async fn remember_recent_storybook_project(');
  const rememberSignature = 'fn remember_project(settings_path: &Path, opened_path: &str, name: String, last_opened: i64) -> Result<Vec<RecentProject>, String> {\n';
  const canonicalize = '    let path = canonical_recent_path(&path);\n';
  if (version === 'before') {
    assert.ok(remember.includes(canonicalize), 'previous canonicalization must remain before locking');
    const body = replaceOnce(updateBody(remember), 'last_opened.unwrap_or_else(|| Utc::now().timestamp_millis())', 'last_opened');
    projected = replaceOnce(projected, '#[tauri::command]\n' + remember,
      rememberSignature + '    let path = canonical_recent_path(opened_path);\n' + body + '\n}');
  } else {
    projected = replaceOnce(projected, '#[tauri::command]\n' + remember, '');
    // Give the upstream test a guaranteed-missing path inside its own temporary task directory.
    projected = replaceOnce(projected, '        let alias = alias.to_str().unwrap();\n',
      '        let alias = alias.to_str().unwrap();\n        let offline = directory.path().join("missing.scproj");\n        let offline = offline.to_str().unwrap();\n');
    projected = replaceOnce(projected, '"path": "/offline/book.scproj"', '"path": offline');
    projected = replaceOnce(projected, 'assert_eq!(recent[2].path, "/offline/book.scproj");',
      'assert_eq!(recent[2].path, offline);');
    projected = replaceOnce(projected, 'assert_eq!(recent[1].path, "/offline/book.scproj");',
      'assert_eq!(recent[1].path, offline);');
  }
  const forget = item(projected, 'pub async fn forget_recent_storybook_project(');
  projected = replaceOnce(projected, '#[tauri::command]\n' + forget,
    'fn forget_project(settings_path: &Path, path: &str) -> Result<Vec<RecentProject>, String> {\n'
    + updateBody(forget) + '\n}');
  return projected + '\n#[cfg(test)]\nmod conformance {\nconst VERSION: &str = "' + version + '";\n' + harness + '\n}\n';
}

function projectCanonicalizer(source) {
  const imports = 'use std::{fs, path::{Path, PathBuf}};\n';
  const error = 'const PROJECT_PATH_INVALID: &str = "PROJECT_PATH_INVALID";';
  assert.ok(source.includes(error), 'canonicalization error constant');
  const inner = item(source, 'pub(crate) fn canonical_open_project(');
  const leaf = item(source, 'fn canonical_filesystem_path(');
  return imports + 'mod original {\n' + imports + error + '\n' + inner + '\n' + leaf + '\n}\n'
    + 'pub(crate) fn canonical_open_project(path: &Path) -> Result<PathBuf, String> {\n'
    + '    crate::event("resolve", path);\n    original::canonical_open_project(path)\n}\n'
    + 'pub(crate) fn lock_file(path: &Path) -> Result<crate::instance_lock::InstanceFileLock, String> {\n'
    + '    crate::event("lock", path);\n    crate::instance_lock::lock_file(path)\n}\n';
}

function projectTaskDirectory(source) {
  const declaration = 'pub(crate) struct TaskDirectory(PathBuf);';
  const start = source.indexOf(declaration);
  const implementation = item(source, 'impl TaskDirectory {');
  const drop = item(source, 'impl Drop for TaskDirectory {');
  assert.ok(start >= 0, 'upstream task directory declaration');
  return 'use std::path::{Path, PathBuf};\nuse crate::fixture_token::Uuid;\n'
    + declaration + '\n' + implementation + '\n' + drop + '\n';
}

const lib = [
  '#![allow(dead_code)]',
  'mod before;',
  'mod after;',
  'mod app_instance;',
  'mod instance_lock;',
  'mod storyboard_jobs;',
  'mod fixture_token {',
  '    use std::sync::atomic::{AtomicUsize, Ordering};',
  '    pub(super) struct Uuid;',
  '    impl Uuid {',
  '        pub(super) fn new_v4() -> String {',
  '            static NEXT: AtomicUsize = AtomicUsize::new(0);',
  '            NEXT.fetch_add(1, Ordering::Relaxed).to_string()',
  '        }',
  '    }',
  '}',
  'use std::{cell::RefCell, path::{Path, PathBuf}};',
  'type Trace = Vec<(&\'static str, PathBuf)>;',
  'thread_local! { static TRACE: RefCell<Option<Trace>> = const { RefCell::new(None) }; }',
  'fn start_trace() { TRACE.with(|trace| assert!(trace.replace(Some(Vec::new())).is_none())); }',
  'fn stop_trace() -> Trace { TRACE.with(|trace| trace.take().unwrap()) }',
  'fn event(kind: &\'static str, path: &Path) {',
  '    TRACE.with(|trace| {',
  '        if let Some(trace) = trace.borrow_mut().as_mut() { trace.push((kind, path.into())); }',
  '    });',
  '}',
].join('\n');

async function readRevision(repo, revision) {
  const files = await Promise.all(sourcePaths.map(async path => {
    const { stdout } = await exec('git',
      ['--no-optional-locks', '--no-replace-objects', '-C', repo, 'show', '--no-ext-diff',
        '--no-textconv', revision + ':app/src-tauri/' + path],
      { encoding: 'buffer', env: { ...process.env, GIT_NO_LAZY_FETCH: '1' } });
    return [path, stdout];
  }));
  return Object.fromEntries(files);
}

export async function captureNative(spec, { repo, work }) {
  assert.ok(isAbsolute(repo) && isAbsolute(work), 'capture needs absolute repo and work paths');
  assert.deepEqual(await readdir(work), [], 'capture needs an empty work directory');
  assert.ok(process.platform === 'darwin' || process.platform === 'linux', 'capture needs Unix fixtures');
  work = await realpath(work);
  const sources = {};
  sources.before = await readRevision(repo, spec.before);
  sources.after = await readRevision(repo, spec.after);
  for (const path of sourcePaths.slice(1)) {
    assert.deepEqual(sources.before[path], sources.after[path], 'shared support must match in both revisions: ' + path);
  }
  const source = (version, path) => sources[version][path].toString('utf8');
  const harness = await readFile(new URL('./harness.rs', import.meta.url), 'utf8');
  const src = join(work, 'src');
  const temp = join(work, 'tmp');
  await mkdir(src);
  await mkdir(temp);
  const projected = {
    'lib.rs': lib,
    'before.rs': projectRecent(source('before', sourcePaths[0]), 'before', harness),
    'after.rs': projectRecent(source('after', sourcePaths[0]), 'after', harness),
    'app_instance.rs': projectCanonicalizer(source('before', sourcePaths[1])),
    'instance_lock.rs': replaceOnce(source('before', sourcePaths[2]), 'use uuid::Uuid;', 'use crate::fixture_token::Uuid;'),
    'storyboard_jobs.rs': projectTaskDirectory(source('before', sourcePaths[3])),
  };
  const { cargoHome, direct } = await prepareOfflineCargo(source('before', sourcePaths[4]), work);
  const dependencies = direct.map(({ name, version }) => {
    const feature = { serde: 'derive' }[name];
    return name + ' = { version = "=' + version + '"' + (feature ? ', features = ["' + feature + '"]' : '') + ' }';
  });
  const manifest = ['[package]', 'name = "sbs-storybook-slice"', 'version = "0.0.0"', 'edition = "2021"',
    '[dependencies]', ...dependencies, ''].join('\n');
  await Promise.all([
    ...Object.entries(projected).map(([path, contents]) => writeFile(join(src, path), contents)),
    writeFile(join(src, 'fixtures.json'), JSON.stringify(fixtures)),
    writeFile(join(work, 'Cargo.toml'), manifest),
  ]);

  const env = {
    ...process.env,
    TMPDIR: temp,
    TMP: temp,
    TEMP: temp,
    CARGO_HOME: cargoHome,
    CARGO_TARGET_DIR: join(work, 'target'),
    CARGO_NET_OFFLINE: 'true',
    CARGO_INCREMENTAL: '0',
    CARGO_BUILD_JOBS: '1',
    RUST_TEST_THREADS: '1',
  };
  const args = ['test', '--lib', '--offline', '-j', '1', '--', '--nocapture', '--test-threads=1'];
  const { stdout } = await exec('cargo', args, { cwd: work, env, timeout: 90000, maxBuffer: 2 ** 20 });
  const records = Object.fromEntries(['before', 'after'].map(version => {
    const match = stdout.match(new RegExp('SBS_' + version + '=(\\[.*\\])$', 'm'));
    assert.ok(match, 'missing native records from ' + version);
    return [version, JSON.parse(match[1])];
  }));
  const nativeTests = [...stdout.matchAll(/^test ([a-z0-9_:]+) \.\.\. ok$/gm)].map(match => match[1]);
  const { stdout: rustc } = await exec('rustc', ['--version'], { cwd: work, env });
  return {
    originals: Object.fromEntries(Object.entries(sources).map(([version, files]) =>
      [version, Object.fromEntries(Object.entries(files).map(([path, bytes]) => ['app/src-tauri/' + path, sha256(bytes)]))])),
    projection: Object.fromEntries(Object.entries(projected).map(([path, content]) => [path, sha256(content)])),
    cargoLock: sha256(await readFile(join(work, 'Cargo.lock'))),
    command: ['cargo', ...args],
    toolchain: { platform: process.platform, arch: process.arch, rustc: rustc.trim() },
    nativeTests,
    fixtures,
    records,
  };
}
