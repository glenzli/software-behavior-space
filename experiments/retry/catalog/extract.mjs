import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { isAbsolute } from 'node:path';
import assert from 'node:assert/strict';

export const versions = {
  rebase: '552e5dcbad5be8a3a7a49df831443e82a7e11814',
  strict: '3e85289ca69ce948787da2349b33685f1e4731e7',
  prepare: 'cbc18af56eeef1a584e92fabc4081fe6d8af2423',
};
export const bridgeFile = 'crates/shadow-desktop-bridge/src/session_edit_history.rs';
export const recipeFile = 'crates/shadow-catalog/src/recipe.rs';
export const schemaFile = 'crates/shadow-catalog/src/schema.rs';
const method = 'autosave_grade_stack_working_for_variant_at';
export const sha256 = value => createHash('sha256').update(value).digest('hex');

const env = { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1',
  GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };

function read(repo, revision, file) {
  assert(isAbsolute(repo));
  const git = (...args) => execFileSync('git', ['--no-replace-objects', '-C', repo, ...args],
    { env, maxBuffer: 2_000_000, timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] });
  const entry = git('ls-tree', '-z', '--full-tree', revision, '--', file).toString('utf8');
  const [info, relative] = entry.slice(0, -1).split('\t');
  const [mode, type, blob] = info.split(' ');
  assert(entry.endsWith('\0') && /^100(?:644|755)$/.test(mode) && type === 'blob' && relative === file);
  const bytes = git('cat-file', 'blob', blob);
  const text = bytes.toString('utf8');
  assert(bytes.equals(Buffer.from(text, 'utf8')));
  return { file, revision, blob, sha256: sha256(bytes), text };
}

const opening = new Map([['{', '}'], ['(', ')'], ['[', ']']]);

function tokenize(text) {
  const recognized = /(?:\s+|\/\/[^\n]*|(?:b|c)?r(#+)?"[\s\S]*?"\1|(?:b|c)?"(?:[^"\\]|\\[\s\S])*"|(?:b)?'(?:[^'\\\n]|\\[^'\n]+)'|[A-Za-z_][A-Za-z_0-9]*|[0-9][A-Za-z_0-9]*|::|=>|->|==|!=|<=|>=|&&|\|\||\.\.=|\.\.|[{}()[\].,;:&|^?!=+\-*/<>#%@$~'])/gy;
  const tokens = [];
  let pos = 0, line = 1;
  while (pos < text.length) {
    // Rust accepts nested block comments. Advance to the matching terminator.
    if (text.startsWith('/*', pos)) {
      let depth = 1, end = pos + 2;
      while (depth && end < text.length) {
        if (text.startsWith('/*', end)) { depth++; end += 2; }
        else if (text.startsWith('*/', end)) { depth--; end += 2; }
        else end++;
      }
      assert.equal(depth, 0, 'Rust 注释未闭合');
      line += (text.slice(pos, end).match(/\n/g) ?? []).length;
      pos = end;
      continue;
    }
    recognized.lastIndex = pos;
    const found = recognized.exec(text);
    assert(found, 'Rust 词法范围未知，行 ' + line);
    const [value] = found;
    if (!/^(?:\s|\/\/)/.test(value)) tokens.push({ value, line, start: pos, end: recognized.lastIndex });
    line += (value.match(/\n/g) ?? []).length;
    pos = recognized.lastIndex;
  }
  return tokens;
}

const words = text => tokenize(text).map(token => token.value);
const values = tokens => tokens.map(token => token.value);

function search(tokens, needle) {
  const pattern = words(needle);
  const found = [];
  for (let i = 0; i <= tokens.length - pattern.length; i++) {
    if (pattern.every((word, j) => tokens[i + j].value === word)) found.push({ start: i, end: i + pattern.length });
  }
  return found;
}

function matches(tokens, needle) {
  const found = search(tokens, needle);
  assert.equal(found.length, 1, '预期唯一的 Rust 源码位置 ' + needle.slice(0, 150));
  return found[0];
}

function ending(tokens, start) {
  const required = [];
  for (let index = start; index < tokens.length; index++) {
    const { value } = tokens[index];
    if (opening.has(value)) required.push(opening.get(value));
    else if (['}', ')', ']'].includes(value)) {
      assert.equal(value, required.pop(), 'Rust 括号不配对');
      if (required.length === 0) return index;
    }
  }
  throw Error('Rust 括号未闭合');
}

function fn(source, name) {
  const tokens = tokenize(source.text);
  const hit = matches(tokens, 'fn ' + name + ' (');
  const argsEnd = ending(tokens, hit.end - 1);
  const start = tokens.findIndex((token, index) => index > argsEnd && token.value === '{');
  assert(start > argsEnd);
  const finish = ending(tokens, start);
  return { source, tokens: tokens.slice(start + 1, finish),
    line: tokens[hit.start].line, text: source.text.slice(tokens[hit.start].start, tokens[finish].end) };
}

const anchor = (body, spelling) => ({ file: body.source.file, line: body.tokens[matches(body.tokens, spelling).start].line });
const sourceId = ({ text, ...source }) => source;

function verifyTail(body, text) {
  const end = matches(body.tokens, text);
  assert.equal(end.end, body.tokens.length, '受检事务/回执动作之后还有未识别语句');
  return end;
}

function rebaseShape(body, sources) {
  verifyTail(body, 'if !published { bail!("autosave could not publish after {AUTOSAVE_WORKING_REF_REBASE_ATTEMPTS} concurrent working-state updates"); } self.photo_edit_state_for(photo_id, &source.location.display_path)');
  const loop = matches(body.tokens, 'for _ in 0..AUTOSAVE_WORKING_REF_REBASE_ATTEMPTS {');
  const region = { ...body, tokens: body.tokens.slice(loop.end, ending(body.tokens, loop.end - 1)) };
  const arm = matches(region.tokens, 'Err(CatalogError::RecipeRefExpectationMismatch { name, actual, .. }) if name == WORKING_RECIPE_REF => {');
  const armEnd = ending(region.tokens, arm.end - 1);
  const conflict = { ...region, tokens: region.tokens.slice(arm.end, armEnd) };
  const retarget = matches(conflict.tokens, 'expected_working = actual;');
  assert.equal(retarget.end, conflict.tokens.length);
  assert.deepEqual(values(conflict.tokens.slice(0, retarget.start)), words(
    'rebased_working_record = actual.map(|commit_id| { self.catalog.recipe_commit(photo_id, commit_id)?.ok_or_else(|| { anyhow!("autosave conflict refers to unavailable working Recipe commit {commit_id}") }) }).transpose()?;'));
  assert.equal(region.tokens[armEnd + 1].value, 'Err');
  const fileTokens = tokenize(sources.text);
  const constant = matches(fileTokens, 'const AUTOSAVE_WORKING_REF_REBASE_ATTEMPTS: usize = 8;');
  return { order: ['prepare', 'commit', 'readback'], hasRebase: true, bound: 8, boundLine: fileTokens[constant.start].line,
    prepare: anchor(region, 'let request = autosave_request(parent, expected_working)?;'),
    commit: anchor(region, '.commit_recipe_for_variant(&request, expected_variant_id)'),
    mismatch: { file: sources.file, line: region.tokens[arm.start].line },
    retarget: anchor(conflict, 'expected_working = actual;'),
    readback: anchor(body, 'self.photo_edit_state_for(photo_id, &source.location.display_path)') };
}

const strictTail = 'self.catalog.commit_recipe_for_variant(&request, expected_variant_id)?; self.photo_edit_state_for(photo_id, &source.location.display_path)';
const signatures = {
  rebase: 'for _ in 0..AUTOSAVE_WORKING_REF_REBASE_ATTEMPTS {',
  strict: strictTail,
  prepare: 'let acknowledged = self.photo_edit_state_for_prepared_working(&request, variant_id, source_path)?;',
};

function bridge(sources) {
  const body = fn(sources, method);
  const candidates = Object.entries(signatures).filter(([, test]) => search(body.tokens, test).length === 1);
  assert.equal(candidates.length, 1, '不能唯一识别 Rust 桥接边界');
  const [[kind]] = candidates;
  let stages;
  if (kind === 'rebase') stages = rebaseShape(body, sources);
  else if (kind === 'strict') {
    verifyTail(body, strictTail);
    matches(body.tokens, 'expectation: Some(expected_working_commit_id.map_or(RecipeRefExpectation::Missing, RecipeRefExpectation::At),)');
    stages = { order: ['prepare', 'commit', 'readback'], hasRebase: false,
      prepare: anchor(body, 'let snapshot = grade_stack_recipe_v1_snapshot('),
      commit: anchor(body, '.commit_recipe_for_variant(&request, expected_variant_id)?'),
      readback: anchor(body, 'self.photo_edit_state_for(photo_id, &source.location.display_path)') };
  } else {
    const exact = 'let (request, _, variant_id) = self.prepare_grade_stack_working_for_variant_at(photo_id, source_path,'
      + 'base_commit_id, expected_working_commit_id, grade_stack, created_at_ms, expected_variant_id, None,)?;'
      + 'let acknowledged = self.photo_edit_state_for_prepared_working(&request, variant_id, source_path)?;'
      + 'self.catalog.commit_recipe_for_variant(&request, variant_id)?; Ok(acknowledged)';
    assert.equal(verifyTail(body, exact).start, 0, '新入口在四步边界外含未识别操作');
    const getter = fn(sources, 'photo_edit_state_for_prepared_working');
    matches(getter.tokens, 'acknowledged.working_commit_id = request.commit.id().to_string();');
    stages = { order: ['prepare', 'ack', 'commit'], hasRebase: false,
      prepare: anchor(body, 'self.prepare_grade_stack_working_for_variant_at('),
      ack: anchor(body, 'self.photo_edit_state_for_prepared_working(&request, variant_id, source_path)?'),
      commit: anchor(body, '.commit_recipe_for_variant(&request, variant_id)?'),
      return: anchor(body, 'Ok(acknowledged)') };
  }
  return { shape: kind, ...stages, entry: { file: sources.file, line: body.line }, source: sourceId(sources) };
}

function table(source, name) {
  const found = [...source.text.matchAll(new RegExp('CREATE TABLE ' + name + ' \\([\\s\\S]*?\\) STRICT;', 'g'))];
  assert.equal(found.length, 1, '生产表结构没有唯一匹配');
  return { sql: found[0][0], line: source.text.slice(0, found[0].index).split('\n').length };
}

function sql(body, startsWith) {
  const hits = body.tokens.filter(token => token.value.startsWith('"' + startsWith));
  assert.equal(hits.length, 1, '生产 SQL 不唯一 ' + startsWith);
  const [found] = hits;
  assert(!found.value.includes('\\'), '生产 SQL 字符串含未支持转义');
  return { sql: found.value.slice(1, -1), file: body.source.file, line: found.line };
}

export function extract(repo) {
  const all = Object.fromEntries(Object.entries(versions).map(([kind, revision]) => {
    const source = read(repo, revision, bridgeFile);
    const structure = bridge(source);
    assert.equal(structure.shape, kind, '识别后的源码形状偏离登记版本');
    return [kind, { bridge: structure, source, catalog: read(repo, revision, recipeFile) }];
  }));
  const control = all.strict.source;
  const scope = fn(control, method);
  const selected = matches(scope.tokens, '.commit_recipe_for_variant(&request, expected_variant_id)?;');
  const position = scope.tokens[selected.end - 1].end;
  const changed = control.text.slice(0, position) + '\n    unknown_after_commit()?;\n' + control.text.slice(position);
  assert.throws(() => bridge({ ...control, text: changed, sha256: sha256(changed) }), /不能唯一识别/);
  const latest = all.prepare.catalog;
  const names = ['ensure_ref_expectation', 'upsert_ref', 'ensure_commit_owner'];
  const parts = Object.fromEntries([...names, 'commit_recipe_in_transaction', 'commit_recipe_for_variant', 'set_recipe_ref']
    .map(name => [name, fn(latest, name)]));
  const guard = parts.ensure_ref_expectation;
  matches(guard.tokens, 'RecipeRefExpectation::At(commit_id) => actual == Some(commit_id),');
  matches(guard.tokens, '"SELECT commit_id FROM recipe_refs WHERE photo_id = ?1 AND name = ?2"');
  const transaction = parts.commit_recipe_for_variant;
  matches(transaction.tokens, 'transaction_with_behavior(TransactionBehavior::Immediate)?;');
  assert(anchor(transaction, 'variants::ensure_active_variant(').line < anchor(transaction, 'transaction.commit()?;').line);
  const rewind = parts.set_recipe_ref;
  assert(anchor(rewind, 'ensure_commit_owner(').line < anchor(rewind, 'upsert_ref(').line);
  assert(anchor(rewind, 'upsert_ref(').line < anchor(rewind, 'transaction.commit()?;').line);
  for (const item of Object.values(all)) for (const name of names) {
    assert.deepEqual(values(fn(item.catalog, name).tokens), values(parts[name].tokens), '三个版本的被执行 Catalog 助手不同 ' + name);
  }
  const schema = read(repo, versions.prepare, schemaFile);
  const ddl = Object.fromEntries(['recipe_commits', 'recipe_commit_parents', 'recipe_refs'].map(name => [name, table(schema, name)]));
  const insert = Object.fromEntries(['recipe_commits', 'recipe_commit_parents'].map(name =>
    [name, sql(parts.commit_recipe_in_transaction, 'INSERT INTO ' + name + '(')]));
  assert(anchor(parts.commit_recipe_in_transaction, 'ensure_ref_expectation(transaction, request.photo_id, target)?;').line < insert.recipe_commits.line);
  assert(insert.recipe_commits.line < anchor(parts.commit_recipe_in_transaction, 'upsert_ref(').line);
  const report = { versions: Object.fromEntries(Object.entries(all).map(([kind, item]) => [kind, {
    ...item.bridge, catalog: sourceId(item.catalog),
  }])), schema: sourceId(schema), negative: { id: 'unknown-after-commit', sourceSha256: sha256(changed), result: 'unsupported' },
  anchors: Object.fromEntries(Object.entries(parts).map(([name, part]) => [name, { file: latest.file, line: part.line }])),
  tables: Object.fromEntries(Object.entries(ddl).map(([name, value]) => [name, { file: schema.file, line: value.line, sha256: sha256(value.sql) }])),
  inserts: Object.fromEntries(Object.entries(insert).map(([name, { sql, ...at }]) => [name, { ...at, sha256: sha256(sql) }])),
  nativeHelpers: Object.fromEntries(names.map(name => [name, sha256(parts[name].text)])) };
  return { report, parts: Object.fromEntries(names.map(name => [name, parts[name].text])),
    ddl: Object.values(ddl).map(item => item.sql).join('\n'), insert };
}
