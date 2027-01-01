import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { before, after, bind, compiler, contract, file, helper, entry, overlay, targets } from './manifest.mjs';
import { lower } from './static/index.mjs';
import { plan } from './plan.mjs';

const base = fileURLToPath(new URL('./', import.meta.url));
const app = process.env.SBS_STORYBOOK ?? join(base, '../../../storybook-co-editor');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const pins = text => Object.fromEntries(Object.entries(text).map(([name, data]) => [name, sha(data)]));

export function tools() {
  const paths = ['PROTOCOL.md', 'manifest.mjs', 'native.mjs', 'plan.mjs', 'seal.mjs', 'audit.mjs',
    'region.mjs', '../../scripts/qualify.mjs', '../../src/transfer/challenge.mjs', '../../src/compile/constraints.mjs',
    '../../src/compile/ir.mjs', '../../src/region/solve.mjs', '../../src/region/check.mjs', '../../src/region/input.mjs'];
  for (const dir of ['judge', 'static']) {
    for (const name of readdirSync(join(base, dir))) if (name.endsWith('.mjs')) paths.push(dir + '/' + name);
  }
  return Object.fromEntries(paths.sort().map(name => [name, sha(readFileSync(join(base, name)))]));
}

function compilerPath() {
  const path = realpathSync(process.env.SBS_QUALIFICATION_TYPESCRIPT ??
    join(app, 'app/node_modules/typescript/lib/typescript.js'));
  assert.equal(sha(readFileSync(path)), compiler, '编译器已更换，原范围失效');
  return path;
}

function git(rev) {
  return Object.fromEntries([file, helper].map(path => [path,
    execFileSync('git', ['-C', app, 'show', rev + ':' + path], { encoding: 'utf8' })]));
}

function compile(ts, modules, name) {
  const start = performance.now();
  const source = ts.createSourceFile(file, modules[file], ts.ScriptTarget.Latest, true);
  const entries = source.statements.filter(item => ts.isFunctionDeclaration(item) && item.name?.text === entry);
  assert.equal(entries.length, 1);
  const ir = lower(ts, modules, file, entry);
  const pin = { name, revision: name === 'old' ? before : after, modules: pins(modules),
    entryText: sha(entries[0].getText(source)), ir: jsonDigest(ir) };
  return { cut: { pin, ir }, compileMs: performance.now() - start };
}

export function pull(seed) {
  const start = performance.now();
  const ts = createRequire(import.meta.url)(compilerPath());
  const next = git(after);
  const text = { old: git(before), ...Object.fromEntries(targets.map(name => [name, overlay(next, name, seed)])) };
  const prepareMs = performance.now() - start;
  const cuts = {}, compileMs = {};
  for (const [name, modules] of Object.entries(text)) {
    const out = compile(ts, modules, name);
    cuts[name] = out.cut;
    compileMs[name] = out.compileMs;
  }
  return { text, cuts, prepareMs, compileMs };
}

export function checkRun(run, rows, pin) {
  assert.deepEqual(run.observations.map(item => item.id), rows.map(item => item.id), '原件清单不匹配');
  for (const item of run.observations) assert.equal(typeof item.value, 'boolean');
  assert.equal(run.calls, rows.length);
  assert.equal(run.slices.length, 2);
  assert.deepEqual(Object.fromEntries(run.slices.map(slice => [slice.file, slice.sourceSha256])), pin.modules,
    '运行器的声明来源与静态模型不一致');
  for (const time of [run.setupMs, run.callMs, run.processMs]) assert(Number.isFinite(time) && time >= 0);
}

export function native(modules, records) {
  const start = performance.now();
  const path = compilerPath();
  const worker = join(base, 'native.mjs');
  const allowed = [path, worker, join(base, 'judge')];
  const rows = records.map(({ id, args }) => ({ id, args }));
  const run = JSON.parse(execFileSync(process.execPath,
    ['--permission', '--preserve-symlinks', ...allowed.map(file => '--allow-fs-read=' + file), worker, path],
    { cwd: base, env: {}, input: JSON.stringify({ modules, rows, compiler }), timeout: 30_000 }));
  run.processMs = performance.now() - start;
  checkRun(run, rows, { modules: pins(modules) });
  return run;
}

function decisions(spec, cuts, old) {
  const estimates = {}, planMs = {};
  for (const name of targets) {
    const start = performance.now();
    const binding = bind(spec, cuts[name].pin);
    const decision = plan(spec.rows, cuts.old.ir, cuts[name].ir, old.run.observations);
    estimates[name] = { binding, oldEvidence: jsonDigest(old), decision };
    planMs[name] = performance.now() - start;
  }
  return { estimates, planMs };
}

export function prepare() {
  const started = new Date().toISOString();
  const program = tools();
  const spec = contract(randomBytes(16).toString('hex'));
  const { text, cuts, prepareMs, compileMs } = pull(spec.seed);
  const old = { binding: bind(spec, cuts.old.pin), run: native(text.old, spec.rows) };
  const { estimates, planMs } = decisions(spec, cuts, old);
  assert.deepEqual(tools(), program);
  return { spec, cuts, old, estimates, program, times: { prepareMs, compileMs, planMs },
    node: process.version, started, sealed: new Date().toISOString() };
}

export function verifySeal(data, anchor) {
  assert.equal(jsonDigest(data), anchor, '封存摘要不一致');
  const { spec, cuts, old } = data;
  assert.deepEqual(data.program, tools(), '隔离或规划程序字节已变化');
  assert.deepEqual(spec, contract(spec.seed), '协议或观察域被调换');
  assert.deepEqual(Object.keys(cuts).sort(), ['old', ...targets].sort());
  for (const [name, { pin, ir }] of Object.entries(cuts)) {
    assert.equal(pin.revision, name === 'old' ? before : after);
    assert.equal(pin.name, name);
    assert.equal(pin.ir, jsonDigest(ir));
    assert.equal(pin.entryText, cuts.old.pin.entryText, '仅入口文本负对照已不适用');
  }
  assert.deepEqual(old.binding, bind(spec, cuts.old.pin));
  checkRun(old.run, spec.rows, cuts.old.pin);
  assert.deepEqual(data.estimates, decisions(spec, cuts, old).estimates, '清单与旧证据、IR 不一致');
  return anchor;
}
