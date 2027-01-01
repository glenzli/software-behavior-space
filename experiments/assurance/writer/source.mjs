import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const versions = Object.freeze([
  '3e85289ca69ce948787da2349b33685f1e4731e7',
  '9947e6052df18157a92cc55bbd56e2ca2b2939a6',
  'cbc18af56eeef1a584e92fabc4081fe6d8af2423',
]);
export const project = resolve(fileURLToPath(new URL('../../../', import.meta.url)));
const repo = resolve(process.env.SBS_REPO_ROOT ?? dirname(project), 'shadow');
const base = 'crates/shadow-catalog/src/';
const paths = {
  writer: 'writer.rs', request: 'writer/handle.rs', handle: 'writer/handle/edit_history.rs',
  message: 'writer/protocol.rs', protocol: 'writer/protocol/edit_history.rs', dispatch: 'writer/dispatch/edit_history.rs',
  recipe: 'recipe.rs', variants: 'recipe/variants.rs', schema: 'schema.rs',
};
export const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const eq = assert.deepEqual;

function git(args) {
  return execFileSync('git', ['--no-replace-objects', '--literal-pathspecs', '-C', repo, ...args], {
    cwd: project, timeout: 6000, maxBuffer: 4 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
    env: { PATH: process.env.PATH ?? '', GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1',
      GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
  });
}

function read(revision, file) {
  const raw = git(['ls-tree', '-z', '--full-tree', revision, '--', file]).toString('utf8');
  const [entry, listed] = raw.slice(0, -1).split('\t');
  const [mode, kind, blob] = entry.split(' ');
  assert(raw.endsWith('\0') && listed === file && kind === 'blob' && /^100(?:644|755)$/.test(mode)
    && /^[a-f0-9]{40}$/.test(blob), '固定 Git 文件不存在或不唯一 ' + file);
  const bytes = git(['cat-file', 'blob', blob]);
  const text = bytes.toString('utf8');
  assert(bytes.equals(Buffer.from(text)), '仅支持 UTF-8 源码');
  return { file, blob, sha256: digest(bytes), text, tokens: tokenize(text) };
}

const endings = Object.freeze({ '(': ')', '{': '}', '[': ']' });

export function tokenize(text) {
  const chunks = /(?:\s+|\/\/[^\n]*|(?:[bc])?"(?:[^"\\]|\\[\s\S])*"|(?:b)?'(?:[^'\\\r\n]|\\[^'\r\n]+)'|'[A-Za-z_][A-Za-z_0-9]*|[A-Za-z_][A-Za-z_0-9]*|[0-9][A-Za-z_0-9]*|::|=>|->|==|!=|<=|>=|&&|\|\||\.\.=|\.\.|[{}()[\].,;:&|^?!=+\-*/<>#%@$~])/gy;
  const raw = /(?:[bc])?r(#*)"/gy;
  const tokens = [];
  let pos = 0;
  let line = 1;
  while (pos < text.length) {
    const start = pos;
    if (text.startsWith('/*', pos)) {
      let depth = 1;
      pos += 2;
      while (depth && pos < text.length) {
        if (text.startsWith('/*', pos)) { depth++; pos += 2; }
        else if (text.startsWith('*/', pos)) { depth--; pos += 2; }
        else pos++;
      }
      assert.equal(depth, 0, '未闭合的 Rust 注释');
    } else {
      raw.lastIndex = pos;
      const opening = raw.exec(text);
      if (opening) {
        const end = text.indexOf('"' + opening[1], raw.lastIndex);
        assert(end >= raw.lastIndex, '未闭合的 Rust 原始字符串');
        pos = end + 1 + opening[1].length;
      } else {
        chunks.lastIndex = pos;
        assert(chunks.exec(text), '未支持的 Rust 字符，行 ' + line);
        pos = chunks.lastIndex;
      }
      const value = text.slice(start, pos);
      if (!/^(?:\s|\/\/)/.test(value)) tokens.push({ value, start, end: pos, line });
    }
    line += (text.slice(start, pos).match(/\n/g) ?? []).length;
  }
  return tokens;
}

const words = (str) => tokenize(str).map(({ value }) => value);
const values = (tokens) => tokens.map(({ value }) => value);

function search(tokens, spelling) {
  const expected = words(spelling);
  const hits = [];
  for (let i = 0; i <= tokens.length - expected.length; i++) {
    if (expected.every((word, offset) => tokens[i + offset].value === word)) hits.push({ start: i, end: i + expected.length });
  }
  return hits;
}

function only(tokens, spelling) {
  const hits = search(tokens, spelling);
  assert.equal(hits.length, 1, 'Rust 源结构缺失或含歧义 ' + spelling.slice(0, 105));
  return hits[0];
}

function close(tokens, start) {
  const stack = [];
  assert(Object.hasOwn(endings, tokens[start].value));
  for (let i = start; i < tokens.length; i++) {
    const name = tokens[i].value;
    if (Object.hasOwn(endings, name)) stack.push(endings[name]);
    else if ([')', '}', ']'].includes(name)) {
      assert.equal(stack.pop(), name, 'Rust 分隔符不匹配');
      if (stack.length === 0) return i;
    }
  }
  throw Error('Rust 分隔符未闭合');
}

function piece(record, first, last) {
  const start = record.tokens[first];
  const end = record.tokens[last];
  assert(start && end && first <= last);
  const text = record.text.slice(start.start, end.end);
  return { text, tokens: record.tokens.slice(first, last + 1), at: { file: record.file, line: start.line },
    sha256: digest(text) };
}

function functionPiece(record, name) {
  const { tokens } = record;
  const sig = only(tokens, 'fn ' + name);
  const paren = tokens.findIndex((token, i) => i >= sig.end && token.value === '(');
  assert(paren >= sig.end);
  const argsEnd = close(tokens, paren);
  const brace = tokens.findIndex((token, i) => i > argsEnd && token.value === '{');
  assert(brace > argsEnd);
  let start = sig.start;
  if (tokens[start - 1]?.value === 'pub') start--;
  if (values(tokens.slice(start - 4, start)).join(' ') === 'pub ( crate )'
    || values(tokens.slice(start - 4, start)).join(' ') === 'pub ( super )') start -= 4;
  const finish = close(tokens, brace);
  return { ...piece(record, start, finish), body: tokens.slice(brace + 1, finish) };
}

function span(record, start, marker) {
  const hit = only(record.tokens, start);
  const open = record.tokens.findIndex((token, i) => i >= hit.start && token.value === marker);
  return piece(record, hit.start, close(record.tokens, open));
}

function clause(part, snippet) {
  return { file: part.at.file, line: part.body[only(part.body, snippet).start].line };
}

function sqlTable(record, name) {
  const pattern = new RegExp('CREATE TABLE ' + name + ' \\([\\s\\S]*?\\) STRICT;', 'g');
  const [item, ...others] = [...record.text.matchAll(pattern)];
  assert(item && !others.length, '固定结构缺少唯一表 ' + name);
  const [text] = item;
  assert(record.tokens.some((token) => token.start < item.index && token.end >= item.index + text.length
    && /^(?:[bc])?r#*"/.test(token.value)), 'DDL 未来自 Rust 原始字符串');
  return { text, sha256: digest(text), at: { file: record.file, line: record.text.slice(0, item.index).split('\n').length } };
}

const requestBody = `let (response_sender, response_receiver) = mpsc::sync_channel(0);
  self.sender.send(message(response_sender)).map_err(|_| CatalogError::ActorUnavailable)?;
  response_receiver.recv().map_err(|_| CatalogError::ActorUnavailable)?`;
const handleBody = `self.request(|response| { Message::EditHistory(EditHistoryMessage::CommitRecipeForVariant(
  Box::new(request.clone()), expected_variant_id, response,
  )) })`;
const dispatchBody = `EditHistoryMessage::CommitRecipeForVariant(request, variant_id, response) => {
  let _ = response.send(catalog.commit_recipe_for_variant(request.as_ref(), variant_id));
}`;
const methodTail = `variants::ensure_active_variant(&transaction, request.photo_id, expected_variant_id)?;
  let record = commit_recipe_in_transaction(&transaction, request)?; transaction.commit()?; Ok(record)`;
const tables = ['recipe_commits', 'recipe_commit_parents', 'recipe_refs', 'photo_variants', 'photo_variant_state'];
const helperNames = ['commit_recipe_in_transaction', 'ensure_photo', 'ensure_commit_absent', 'ensure_commit_owner',
  'ensure_ref_expectation', 'upsert_ref', 'validate_ref_name'];
const reviewed = {
  commit_recipe_in_transaction: 'c696f0f5dfef8f09e2b5e5ccf5b8ad0e10ee45fcb780b7d591814f04486f74ac',
  ensure_photo: 'ebac9ec83bd74989f482e0c5481801b1179600fcc432ac9f66d8a65948b5f6e9',
  ensure_commit_absent: '3f7061af5c4391486a08b55a9b8182f224eac4ca31677b79a3b1edbabbf494b7',
  ensure_commit_owner: 'c96f0d1db3f690b70f441088266262d1df409dada04f401b83a7285fb306d2c5',
  ensure_ref_expectation: '82e18ae135120a7c516ce5417b81facad3adc18207d10d31a0ce56a43536353e',
  upsert_ref: '045048f5bd9a4af25ed763c33b5358afe8a5ee0b4fcd2cfa0d8d5766b349e48a',
  validate_ref_name: '91bfd4b2c9b607bb578cb1205c47c0d99dbc8484dcdcece958d8bd40b071c9d2',
  ensure_active_variant: 'e11cbac472c9a9ed43b0de12cd873717f8ac06254f6e26ad1e830121c9421cb6',
  update_active_variant_head: 'd5b72e9aded6fdf4049e4e1011e216a03c52c0cfeeefb6a71b1f64d20bb8c919',
};

export function checkReviewedClosure(shape) {
  eq(shape, reviewed, '被调用的事务体或 SQL 助手超出已审阅词法子集');
}

export function extractSlices(revision) {
  assert(versions.includes(revision), '未登记的 Shadow 修订');
  const records = Object.fromEntries(Object.entries(paths).map(([role, file]) => [role, read(revision, base + file)]));
  const request = functionPiece(records.request, 'request');
  const handleMethod = functionPiece(records.handle, 'commit_recipe_for_variant');
  const commitMethod = functionPiece(records.recipe, 'commit_recipe_for_variant');
  const handleType = span(records.writer, 'pub struct CatalogHandle {', '{');
  const envelope = span(records.message, 'EditHistory(EditHistoryMessage)', '(');
  const variantMessage = span(records.protocol, 'CommitRecipeForVariant(', '(');
  const dispatch = span(records.dispatch, 'EditHistoryMessage::CommitRecipeForVariant(', '{');
  eq(values(request.body), words(requestBody), 'request 不再是已核对的送出→取回');
  eq(values(handleMethod.body), words(handleBody), '公共 handle 不再只包装目标请求');
  eq(values(dispatch.tokens), words(dispatchBody), '对应 dispatch 臂出现额外路径');
  eq(values(handleType.tokens), words('pub struct CatalogHandle { sender: Sender<Message>, }'));
  eq(values(variantMessage.tokens), words('CommitRecipeForVariant(Box<CommitRecipe>, PhotoVariantId, SyncSender<Result<RecipeCommitRecord, CatalogError>>, )'));
  const starts = {
    deferred: 'let transaction = self.connection.transaction()?;',
    immediate: 'let transaction = self.connection.transaction_with_behavior(TransactionBehavior::Immediate)?;',
  };
  const mode = Object.keys(starts).find((kind) => JSON.stringify(values(commitMethod.body)) === JSON.stringify(words(starts[kind] + methodTail)));
  assert(mode, '未知事务开始/提交顺序');
  const helpers = Object.fromEntries(helperNames.map((name) => [name, functionPiece(records.recipe, name)]));
  const variants = Object.fromEntries(['ensure_active_variant', 'update_active_variant_head']
    .map((name) => [name, functionPiece(records.variants, name)]));
  const schema = Object.fromEntries(tables.map((name) => [name, sqlTable(records.schema, name)]));
  const loc = {
    rendezvous: clause(request, 'let (response_sender, response_receiver) = mpsc::sync_channel(0);'),
    send: clause(request, '.send(message(response_sender))'),
    receive: clause(request, 'response_receiver.recv()'),
    dispatch: dispatch.at,
    txBegin: clause(commitMethod, starts[mode]),
    variantCheck: clause(commitMethod, 'variants::ensure_active_variant(&transaction, request.photo_id, expected_variant_id)?;'),
    insideTx: clause(commitMethod, 'let record = commit_recipe_in_transaction(&transaction, request)?;'),
    commit: clause(commitMethod, 'transaction.commit()?;'),
    variantRead: clause(variants.ensure_active_variant, '"SELECT active_variant_id FROM photo_variant_state WHERE photo_id = ?1"'),
    expectedHead: clause(helpers.ensure_ref_expectation, 'RecipeRefExpectation::At(commit_id) => actual == Some(commit_id),'),
    casCall: clause(helpers.commit_recipe_in_transaction, 'ensure_ref_expectation(transaction, request.photo_id, target)?;'),
    refWrite: clause(helpers.commit_recipe_in_transaction, 'upsert_ref(transaction, request.photo_id, &target.name, target.kind, request.commit.id(), request.commit.created_at_ms(),)?;'),
    variantHeadWrite: clause(helpers.commit_recipe_in_transaction, 'variants::update_active_variant_head(transaction, request.photo_id, request.commit.id(), request.commit.created_at_ms(),)?;'),
  };
  const commitInsert = helpers.commit_recipe_in_transaction.body.find((token) => token.value.startsWith('"INSERT INTO recipe_commits('));
  assert(commitInsert);
  loc.commitInsert = { file: records.recipe.file, line: commitInsert.line };
  assert(loc.casCall.line < loc.commitInsert.line && loc.commitInsert.line < loc.refWrite.line && loc.refWrite.line < loc.variantHeadWrite.line);
  const parts = { request, handleMethod, commitMethod, handleType, envelope, variantMessage, dispatch, ...helpers, ...variants,
    ...Object.fromEntries(Object.entries(schema).map(([name, value]) => ['table_' + name, value])) };
  const sources = Object.values(records).map(({ file, sha256, blob }) => ({ file, sha256, blob })).sort((a, b) => a.file.localeCompare(b.file));
  const report = Object.fromEntries(Object.entries(parts).map(([name, value]) => [name, { ...value.at, sha256: value.sha256 }]));
  const shape = Object.fromEntries([...Object.entries(helpers), ...Object.entries(variants)]
    .map(([name, value]) => [name, digest(JSON.stringify(values(value.body)))]));
  checkReviewedClosure(shape);
  return { revision, mode, sources, loc, report, shape, parts: Object.fromEntries(Object.entries(parts).map(([name, value]) => [name, value.text])) };
}
