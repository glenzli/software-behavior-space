import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { compiler, compilerSha256, parse, sha256 } from '../../retry/storybook/source.mjs';
import { inspect } from './syntax.mjs';
import { cases, fixture } from './fixtures.mjs';
import { evaluate } from './model.mjs';

export const versions = Object.freeze([
  'b33ed49913b36f2af67cdf0ce611ba2c88e62645',
  'ab8371de04373479200c63fc0f8afbe9b9dcc34c',
  '9e3353d39418f1577248dfe74d986099ebd4e16f',
]);
export const dependencies = ['experiments/retry/storybook/source.mjs'];
const workspace = fileURLToPath(new URL('../../../', import.meta.url));
const file = 'app/src/project/history.ts';
const gitEnv = { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1',
  GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };
const safety = error => error.message.split('\n', 1)[0].replace(/\/(?:Users|private|tmp|home)\/\S+/g, '<work>');

export function runtimeIdentity() {
  return { kind: 'node-vm', node: process.versions.node, v8: process.versions.v8,
    typescript: { version: '6.0.3', sha256: compilerSha256 } };
}

export function readSource(revision) {
  assert(versions.includes(revision), 'Storybook 修订须在固定队列中');
  const repo = resolve(process.env.SBS_REPO_ROOT ?? resolve(workspace, '..'), 'storybook-co-editor');
  const git = (...args) => execFileSync('git', ['--no-replace-objects', '-C', repo, ...args], { env: gitEnv,
    maxBuffer: 500_000, timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] });
  const entry = git('ls-tree', '-z', '--full-tree', revision, '--', file).toString('utf8');
  const [metadata, name] = entry.slice(0, -1).split('\t');
  const [mode, kind, blob] = metadata.split(' ');
  assert(entry.endsWith('\0') && name === file && kind === 'blob' && /^100(?:644|755)$/.test(mode) && /^[a-f0-9]{40}$/.test(blob),
    '源码不是已登记的普通 Git 对象');
  const bytes = git('cat-file', 'blob', blob);
  const text = bytes.toString('utf8');
  assert(bytes.equals(Buffer.from(text)), '源码须为 UTF-8');
  return { repo, source: { file, blob, sha256: sha256(bytes), text } };
}

export function modelFor(ts, source, revision) {
  const { text, ...identity } = source;
  let ir;
  try {
    ir = { ...inspect(parse(ts, source)), tool: { version: ts.version, sha256: compilerSha256 } };
  } catch (error) {
    const reason = '未支持源码形状：' + safety(error);
    return { revision, sources: [identity], ir: { supported: false, reason },
      cases: cases.map(entry => ({ ...entry, predicted: null, reason, deps: { source: identity.sha256 } })) };
  }
  const predicted = cases.map(entry => {
    try { return { ...entry, ...evaluate(ir, entry.input) }; }
    catch (error) { return { ...entry, predicted: null, reason: '推演未定义：' + safety(error), deps: { source: identity.sha256 } }; }
  });
  return { revision, sources: [identity], ir, cases: predicted };
}

export async function extract(revision) {
  const { repo, source } = readSource(revision);
  return modelFor(compiler(repo), source, revision);
}

function probe(test) {
  const { history, draft, rewind, clone } = test;
  let recording = false, pushCloneCalls = 0;
  const events = [], failure = Error('injected-clone');
  const store = new exports.ProjectHistory(value => {
    if (recording) {
      pushCloneCalls++;
      if (clone === 'after') events.push('clone-notice');
      if (clone !== 'ok') throw failure;
    }
    return structuredClone(value);
  }, 50, exports.sameProjectContent);
  store.reset(history[0]);
  for (const next of history.slice(1)) store.push(next);
  if (rewind) store.undo();
  const beforeCanRedo = store.canRedo;
  if (store.entries.length !== 3 || store.index !== (rewind ? 1 : 2) || beforeCanRedo !== rewind) throw Error('fixture-history-was-not-built');
  recording = true;
  let push = 'ok';
  try { store.push(draft); }
  catch (error) {
    if (error !== failure) throw error;
    push = 'throw';
  }
  recording = false;
  const canRedoAfterPush = store.canRedo, canUndoAfterPush = store.canUndo;
  const cursorAfterPush = store.index, lengthAfterPush = store.entries.length;
  const current = store.entries[cursorAfterPush];
  const redo = store.redo();
  return { facts: { push, beforeCanRedo, canRedoAfterPush, canUndoAfterPush, cursorAfterPush, lengthAfterPush,
    pushCloneCalls, currentValue: current.global_script, currentName: current.project_name,
    redoValue: redo === null ? 'none' : redo.global_script, cursorAfterRedo: store.index, noticeCount: events.length }, events };
}

export async function run(revision, ids) {
  assert(Array.isArray(ids));
  if (ids.length === 0) return [];
  assert.equal(new Set(ids).size, ids.length, '原件 ID 不得重复');
  const selected = ids.map(id => {
    const row = cases.find(item => item.id === id);
    assert(row, '原件 ID 超出登记候选');
    return { id, test: fixture(row.input) };
  });
  const { repo, source } = readSource(revision);
  const ts = compiler(repo);
  // Admission captures syntax only. It does not compute or consult expected observations.
  try { inspect(parse(ts, source)); }
  catch (error) { throw Error('原件不在安全切片语法：' + safety(error)); }
  const { outputText, diagnostics } = ts.transpileModule(source.text, { fileName: file, reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } });
  assert.equal(diagnostics.length, 0, '原件转译失败');
  assert.doesNotMatch(outputText, /\brequire\s*\(/, '不允许隔离执行过程加载模块');
  const program = '"use strict"; const exports = Object.create(null);\n' + outputText + '\nJSON.stringify('
    + JSON.stringify(selected) + '.map(({id,test})=>({id,observed:(' + probe.toString() + ')(test)})));';
  const local = vm.createContext(Object.assign(Object.create(null), { structuredClone }),
    { codeGeneration: { strings: false, wasm: false } });
  try {
    return JSON.parse(new vm.Script(program, { filename: 'history-probe.cjs' }).runInContext(local, { timeout: 1500 }));
  } catch (error) {
    throw Error('原件隔离执行失败：' + safety(error));
  }
}
