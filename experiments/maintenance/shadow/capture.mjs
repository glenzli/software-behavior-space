import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { promisify } from 'node:util';
import { configureCargo, direct, hash, manifest } from './offline.mjs';

const exec = promisify(execFile);
export const revisions = [
  '72df1d44d365c20650662dee24ca1808c1812960',
  'b4a1f37b82f1c9cae6a5b590cae5cf1b9cf7e0e8',
  '904f00744c241889285dd2470fd135b52655c4af',
  'c80d2d11506f9882a7af05e315441b0fc4badca9',
  'cbc18af56eeef1a584e92fabc4081fe6d8af2423',
];

export const files = {
  decision: 'crates/shadow-catalog/src/decision.rs',
  tests: 'crates/shadow-catalog/src/decision/tests.rs',
  schema: 'crates/shadow-catalog/src/schema.rs',
  collections: 'crates/shadow-catalog/src/library/collections.rs',
  domain: 'crates/shadow-domain/src/decision.rs',
  client: 'apps/desktop/src/codex_photo_assistant.cpp',
};
const paths = Object.keys(files);
const sourceTests = ['initial_state_is_implicit_and_flag_rating_transitions_preserve_each_other',
  'noop_stale_head_and_before_mismatch_never_append'];
const batchTest = 'reviewed_batch_rolls_back_album_and_every_decision_on_conflict';
const undoTests = ['review_batch_undo_appends_inverse_events_and_removes_only_its_album',
  'review_batch_undo_later_decision_rolls_back_other_inverses_and_album_removal'];
export const expectedTests = (apply, undo) =>
  [...sourceTests, ...(apply ? [batchTest] : []), ...(undo ? undoTests : [])].sort();

function item(source, signature, indent = '') {
  const start = source.indexOf('\n' + indent + signature);
  const end = source.indexOf('\n' + indent + '}\n', start + 1);
  assert.ok(start >= 0 && end > start && source.lastIndexOf('\n' + indent + signature) === start,
    'projection declined unsupported item ' + signature);
  return source.slice(start + 1, end + indent.length + 2);
}

function once(source, before, after) {
  const start = source.indexOf(before);
  assert.ok(start >= 0 && source.lastIndexOf(before) === start, 'unmatched projection anchor: ' + before);
  return source.slice(0, start) + after + source.slice(start + before.length);
}

function qualified(source, anchor, after = 0) {
  const start = source.indexOf(anchor, after);
  assert.ok(start >= 0, 'unsupported source shape: ' + anchor);
  return start;
}

function quotes(source, token, count) {
  assert.equal(source.split(token).length - 1, count, 'effect boundary: ' + token);
}

function guardedShape(source, features, mutations = {}) {
  const decision = new Map([
    ['append', item(source.decision, 'pub fn append_photo_decision_event(', '    ')],
  ]);
  const record = (value, file, anchor, offset = 0) => {
    const index = qualified(source[file], anchor, offset);
    return { value, file: files[file], line: source[file].slice(0, index).split('\n').length };
  };
  const append = decision.get('append');
  const hasHelper = source.decision.includes('    fn append_photo_decision_in(');
  const core = hasHelper ? item(source.decision, 'fn append_photo_decision_in(', '    ') : append;
  const coreStart = source.decision.indexOf(core);
  const head = 'if current.head_sequence != request.expected_head_sequence {';
  const before = 'if current.flag != request.before_flag || current.rating != request.before_rating {';
  const sql = 'WHERE photo_decision_current.head_sequence = ?3';
  const moved = 'if moved != 1 {';
  const immediate = '.transaction_with_behavior(TransactionBehavior::Immediate)?';
  const commit = 'transaction.commit()?;';
  const writeOrder = [head, before, 'INSERT INTO photo_decision_events(', 'INSERT INTO photo_decision_current(', sql, moved];
  let current = 0;
  for (const anchor of writeOrder) current = qualified(core, anchor, current) + anchor.length;
  quotes(core, 'transaction.execute(', 2);
  quotes(append, immediate, 1);
  quotes(append, commit, 1);
  if (hasHelper) qualified(append, 'Self::append_photo_decision_in(&transaction, request)?;');
  const facts = {
    frontHead: record(!(mutations.front ?? false), 'decision', head, coreStart),
    beforeValues: record(true, 'decision', before, coreStart),
    sqlHead: record(!(mutations.sql ?? false), 'decision', sql, coreStart),
    rowsChecked: record(true, 'decision', moved, coreStart),
    singleImmediate: record(true, 'decision', immediate, source.decision.indexOf(append)),
    singleCommitOnce: record(true, 'decision', commit, source.decision.indexOf(append)),
  };
  const apply = source.decision.includes('    pub fn apply_review_batch(');
  const undo = source.decision.includes('    pub fn undo_review_batch(');
  assert.equal(apply, features.apply);
  assert.equal(undo, features.undo);
  if (apply) {
    const body = item(source.decision, 'pub fn apply_review_batch(', '    ');
    const start = source.decision.indexOf(body);
    const writeAlbum = 'Self::insert_manual_album_snapshot(\n                    &transaction,';
    const writeDecisions = 'Self::append_photo_decision_in(&transaction, decision)';
    const collect = '.collect::<Result<_, _>>()?;';
    quotes(body, immediate, 1);
    quotes(body, commit, 1);
    quotes(body, 'Self::', 2);
    let index = qualified(body, writeAlbum);
    index = qualified(body, writeDecisions, index);
    index = qualified(body, collect, index);
    qualified(body, commit, index);
    const album = item(source.collections, 'pub(crate) fn insert_manual_album_snapshot(', '    ');
    qualified(album, 'insert_library_album(connection, AlbumKind::Manual');
    qualified(album, 'INSERT INTO library_album_memberships');
    assert.ok(!/transaction|commit|execute_batch/.test(album));
    facts.applyImmediate = record(true, 'decision', immediate, start);
    facts.applyShared = record(true, 'decision', writeAlbum, start);
    facts.applyAbortBeforeCommit = record(true, 'decision', collect, start);
    facts.membershipWrite = record(true, 'collections', 'INSERT INTO library_album_memberships');
  }
  if (undo) {
    const body = item(source.decision, 'pub fn undo_review_batch(', '    ');
    const start = source.decision.indexOf(body);
    const remove = 'Self::remove_unchanged_review_album(&transaction, album, album_members)?';
    const checks = ') => return Ok(ReviewBatchUndoResult::DecisionsChanged),';
    quotes(body, immediate, 1);
    quotes(body, commit, 1);
    quotes(body, 'Self::', 2);
    let index = qualified(body, remove);
    index = qualified(body, 'return Ok(ReviewBatchUndoResult::AlbumChanged);', index);
    index = qualified(body, 'expected_head_sequence: original.sequence,', index);
    index = qualified(body, 'Self::append_photo_decision_in(&transaction, &inverse)', index);
    for (const token of ['CatalogError::PhotoDecisionHeadMismatch', 'CatalogError::PhotoDecisionBeforeStateMismatch', checks, commit]) {
      index = qualified(body, token, index);
    }
    const album = item(source.collections, 'pub(crate) fn remove_unchanged_review_album(', '    ');
    for (const token of ['album.as_ref() != Some(original)', 'ORDER BY sort_key, photo_id',
      'read_id::<PhotoId>(row, 0)? != *photo_id', 'original.created_at_ms',
      '!= Some(index)', 'rows.next()?.is_some()', 'DELETE FROM library_albums WHERE id = ?1']) {
      qualified(album, token);
    }
    assert.ok(!/transaction|commit|execute_batch/.test(album));
    facts.undoImmediate = record(true, 'decision', immediate, start);
    facts.undoChecksAlbum = record(true, 'decision', remove, start);
    facts.undoAlbumAndInverseShared = record(true, 'decision', 'Self::append_photo_decision_in(&transaction, &inverse)', start);
    facts.undoLateRejectBeforeCommit = record(!(mutations.earlyCommit ?? false), 'decision', checks, start);
  }
  if (apply) {
    const clientStart = source.client.indexOf('void CodexPhotoAssistant::acceptOrganization()');
    const client = item(source.client, 'void CodexPhotoAssistant::acceptOrganization()');
    const guard = 'outdatedMarkCount() != 0';
    const hasStaleGuard = client.includes(guard);
    assert.equal(hasStaleGuard, features.client);
    if (hasStaleGuard) {
      qualified(source.client, 'return mark.before != workset_.photos.at(index).decision;');
    }
    facts.clientChecksOutdatedMark = record(hasStaleGuard, 'client',
      hasStaleGuard ? guard : 'void CodexPhotoAssistant::acceptOrganization()', clientStart);
  }
  const checkedSqliteDrop = 'return Ok(ReviewBatchUndoResult::DecisionsChanged)';
  if (undo) qualified(source.decision, checkedSqliteDrop);
  return facts;
}

function projectCatalog(source, features) {
  let decision = source.decision.replace('use uuid::Uuid;', 'use crate::Uuid;');
  if (features.mutants) {
    const append = item(decision, 'fn append_photo_decision_in(', '    ');
    const undo = item(decision, 'pub fn undo_review_batch(', '    ');
    const head = append.match(/^        if current\.head_sequence != request\.expected_head_sequence \{\n[\s\S]*?^        }\n/m);
    assert.ok(head, 'control selection needs exact early-head check');
    const noFront = once(append, head[0], '').replace('fn append_photo_decision_in(', 'pub(crate) fn append_without_front(');
    const noHeads = once(noFront, '\n             WHERE photo_decision_current.head_sequence = ?3', '')
      .replace('fn append_without_front(', 'fn append_without_heads(')
      .replace('                before_head_sql,\n            ],\n        )?;', '            ],\n        )?;');
    assert.ok(!noHeads.includes('WHERE photo_decision_current.head_sequence'));
    const variants = [
      undo.replace('pub fn undo_review_batch(', 'pub(crate) fn undo_without_front(')
        .replace('Self::append_photo_decision_in(', 'Self::append_without_front('),
      undo.replace('pub fn undo_review_batch(', 'pub(crate) fn undo_without_heads(')
        .replace('Self::append_photo_decision_in(', 'Self::append_without_heads('),
      once(undo, ') => return Ok(ReviewBatchUndoResult::DecisionsChanged),',
        ') => {\n                    transaction.commit()?;\n                    return Ok(ReviewBatchUndoResult::DecisionsChanged);\n                }')
        .replace('pub fn undo_review_batch(', 'pub(crate) fn undo_early_commit('),
    ];
    decision += '\nimpl Catalog {\n' + [noFront, noHeads, ...variants].join('\n\n') + '\n}\n';
  }
  return decision;
}

function projectCollections(source, undo) {
  const methodNames = ['insert_manual_album_snapshot', 'library_albums', 'albums_for_photo'];
  if (undo) methodNames.push('remove_unchanged_review_album');
  const methods = methodNames.map(name => {
    const signature = name.startsWith('library_') || name.startsWith('albums_') ? 'pub fn ' : 'pub(crate) fn ';
    return item(source, signature + name + '(', '    ');
  });
  return 'use rusqlite::{Connection, OptionalExtension, params};\n'
    + 'use crate::{Catalog, CatalogError, PhotoId, CollectionId, EntityId, AlbumRecord, AlbumKind, '
    + 'row_codec::read_id, validate_album, read_album, ensure_photo_exists_connection};\n'
    + 'impl Catalog {\n' + methods.join('\n\n') + '\n}\n'
    + item(source, 'fn insert_library_album(') + '\n';
}

function projectSchema(source) {
  const tables = ['photos', 'photo_decision_events', 'photo_decision_current',
    'library_albums', 'library_album_memberships'].map(table => {
    const start = qualified(source, 'CREATE TABLE ' + table + ' (');
    const end = qualified(source, ') STRICT;', start) + ') STRICT;'.length;
    return source.slice(start, end);
  });
  const triggers = ['photo_decision_events_no_update', 'photo_decision_events_no_delete',
    'photo_decision_current_only_forward'].map(name => {
    const start = qualified(source, 'CREATE TRIGGER ' + name + '\n');
    return source.slice(start, qualified(source, '\nEND;', start) + '\nEND;'.length);
  });
  return [...tables, ...triggers].join('\n\n') + '\n';
}

function projectTests(source, features) {
  const methods = ['request', 'catalog_with_decision'].map(name => item(source, 'fn ' + name + '('));
  if (features.undo) {
    const fixture = item(source, 'fn undo_batch_fixture(');
    const workset = fixture.match(/^    let workset = catalog\n[\s\S]+?\.expect\("add initial workset member"\);$/m);
    assert.ok(workset, 'original workset helper');
    methods.push(once(fixture, workset[0],
      '    let workset = Catalog::insert_manual_album_snapshot(&catalog.connection, "Original workset", &[first], 100).unwrap();'));
  }
  const register = 'fn register_photo(catalog: &mut Catalog, index: u8) -> PhotoId { catalog.register_fixture(index) }';
  const tests = expectedTests(features.apply, features.undo).map(name =>
    '#[test]\n' + item(source, 'fn ' + name + '('));
  return 'use super::*;\n' + [register, ...methods, ...tests].join('\n\n') + '\n';
}

async function read(repo, revision, path) {
  return (await exec('git', ['--no-optional-locks', '--no-replace-objects', '-C', repo,
    'show', '--no-ext-diff', '--no-textconv', revision + ':' + path],
  { maxBuffer: 2 ** 20, env: { ...process.env, GIT_NO_LAZY_FETCH: '1' } })).stdout;
}

const config = index => ({ apply: index >= 1, client: index >= 2, undo: index >= 3, mutants: index === 4 });
export const nativeIndexes = [0, 1, 3, 4];

export async function captureNative({ repo, work }) {
  assert.ok(isAbsolute(repo) && isAbsolute(work));
  assert.deepEqual(await readdir(work), []);
  work = await realpath(work);
  const sourceRows = [];
  for (const revision of revisions) {
    const available = revision === revisions[0] ? paths.filter(key => key !== 'client') : paths;
    sourceRows.push(Object.fromEntries(await Promise.all(available.map(async key =>
      [key, await read(repo, revision, files[key])]))));
  }
  const lock = await read(repo, revisions.at(-1), 'Cargo.lock');
  const shelf = await configureCargo(work, lock);
  const support = await readFile(new URL('./support.rs', import.meta.url), 'utf8');
  const harness = await readFile(new URL('./native.rs', import.meta.url), 'utf8');
  const versions = sourceRows.map((source, index) => ({
    revision: revisions[index],
    files: Object.fromEntries(Object.keys(source).map(key => [files[key], hash(source[key])])),
    facts: guardedShape(source, config(index)),
  }));
  const latest = sourceRows.at(-1);
  const negativeFacts = {
    noFront: guardedShape(latest, config(4), { front: true }),
    noHeads: guardedShape(latest, config(4), { front: true, sql: true }),
    earlyCommit: guardedShape(latest, config(4), { earlyCommit: true }),
  };
  const native = [];
  for (const index of nativeIndexes) {
    const source = sourceRows[index];
    const features = config(index);
    const dir = join(work, 'v' + index);
    const src = join(dir, 'src');
    const temp = join(dir, 'fixtures');
    await mkdir(join(src, 'decision'), { recursive: true });
    await mkdir(temp);
    const mainFiles = {
      'lib.rs': support, 'native.rs': harness,
      'domain.rs': source.domain.replace('#[cfg(test)]\nmod tests;', ''),
      'decision.rs': projectCatalog(source, features),
      'decision/tests.rs': projectTests(source.tests, features),
      'schema.sql': projectSchema(source.schema),
    };
    if (features.apply) mainFiles['collections.rs'] = projectCollections(source.collections, features.undo);
    await Promise.all([
      writeFile(join(dir, 'Cargo.toml'), manifest),
      writeFile(join(dir, 'Cargo.lock'), lock),
      ...Object.entries(mainFiles).map(([path, body]) => writeFile(join(src, path), body)),
    ]);
    const enabled = ['apply', 'undo', 'mutants'].filter(feature => features[feature]).join(',');
    const args = ['test', '--lib', '--offline', '-j', '1',
      ...(enabled ? ['--features', enabled] : []), '--', '--nocapture', '--test-threads=1'];
    const env = { ...shelf, SBS_SHADOW_FIXTURES: temp };
    const { stdout } = await exec('cargo', args, { cwd: dir, env, timeout: 120000, maxBuffer: 2 ** 20 });
    const data = stdout.match(/SBS_SHADOW=(\{.*\})$/m);
    assert.ok(data, 'capture-only test produced no JSON');
    const tests = [...stdout.matchAll(/^test decision::tests::([a-z0-9_:]+) \.\.\. ok$/gm)]
      .map(match => match[1]).sort();
    assert.deepEqual(tests, expectedTests(features.apply, features.undo));
    native.push({ revision: revisions[index], tests, projections: Object.fromEntries(
      Object.entries(mainFiles).map(([path, content]) => [path, hash(content)])), ...JSON.parse(data[1]) });
  }
  return { versions, negativeFacts, native, dependencies: direct, inputLock: hash(lock) };
}
