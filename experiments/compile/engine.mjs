import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseContract } from '../../src/compile/constraints.mjs';
import { canReuseExtraction, analyzeRevision, compareStatic } from '../../src/compile/incremental.mjs';
import { normalizeIR, record } from '../../src/compile/ir.mjs';
import { nativeStepInput } from '../../src/compile/obligations.mjs';
import {
  checkExtraction, compareRounds, normalizeNative, portable, readArtifact, safeRelative, same,
  seal, semantic, usesInput, verifiedObservation, verifyDirectory, verifyFrozen, verifyPlan, verifyRun,
} from './verify.mjs';

const here = fileURLToPath(new URL('./', import.meta.url));
const project = path.resolve(here, '../..');
const workRoot = path.join(project, 'runs/compile/core');
const frontends = ['ts', 'python', 'rust', 'cpp'];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const elapsedMs = start => Math.round(Number(process.hrtime.bigint() - start) / 1000) / 1000;
const gitEnv = { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1',
  GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };

export function diagnosticsPath(directory) {
  return path.relative(project, directory);
}

function temporary(prefix) {
  mkdirSync(workRoot, { recursive: true });
  return mkdtempSync(path.join(workRoot, prefix + '-'));
}

function store(directory, stage, artifact) {
  writeFileSync(path.join(directory, stage + '.json'), JSON.stringify(artifact) + '\n', { flag: 'wx' });
}

function programIdentity() {
  const files = [
    ...['cli.mjs', 'engine.mjs', 'verify.mjs',
      'ts/adapter.mjs', 'python/adapter.mjs', 'python/frontend.py',
      'rust/adapter.mjs', 'rust/parser.mjs', 'rust/parser.rs', 'cpp/adapter.mjs', 'cpp/host.mjs',
    ].map(file => path.join(here, file)),
    ...['constraints.mjs', 'incremental.mjs', 'ir.mjs', 'obligations.mjs'].map(file => path.join(project, 'src/compile', file)),
    ...['src/transfer/challenge.mjs', 'src/behavior/clang.mjs', 'src/behavior/ir.mjs'].map(file => path.join(project, file)),
  ];
  return Object.fromEntries(files.sort().map(file => [path.relative(project, file), sha(readFileSync(file))]));
}

function version(command, args) {
  try {
    const value = execFileSync(command, args, {
      cwd: project, timeout: 3000, maxBuffer: 20_000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    }).trim().split('\n')[0];
    return value ? portable(value) : null;
  } catch { return null; }
}

async function environment() {
  const parser = await import('./rust/parser.mjs');
  let rustc = null;
  try { rustc = version(parser.toolchain().rustc, ['--version']); } catch { /* runtime unavailable */ }
  return {
    node: process.versions.node, v8: process.versions.v8, os: process.platform, arch: process.arch,
    git: version('git', ['--version']), python: version('python3', ['-I', '-S', '-B', '--version']),
    clang: version('clang++', ['--version']), rustc,
    qt: Object.fromEntries(['Qt6Core', 'Qt6Gui', 'Qt6Concurrent'].map(name =>
      [name, version('pkg-config', ['--modversion', name])])),
  };
}

function cohort(file) {
  const filename = realpathSync(file);
  const root = path.dirname(filename);
  const raw = parseContract(readFileSync(filename, 'utf8'));
  record(raw, ['format', 'budget', 'cases'], '队列');
  assert.equal(raw.format, 'sbs.compile-cohort/1');
  record(raw.budget, ['cells', 'native'], '预算');
  const budget = { cells: raw.budget.cells ?? 4096, native: raw.budget.native ?? 32 };
  assert(Array.isArray(raw.cases) && raw.cases.length > 0 && raw.cases.length <= 128, '用例数超出控制范围');
  let positions = 0;
  const cases = raw.cases.map(item => {
    record(item, ['id', 'frontend', 'repo', 'file', 'entry', 'contract', 'revisions'], '队列用例');
    const { contract: contractPath, ...identity } = item;
    safeRelative(contractPath, '用例合同');
    const target = realpathSync(path.join(root, contractPath));
    assert(target.startsWith(root + path.sep), '合同位置越出队列目录');
    const bytes = readFileSync(target);
    assert(Array.isArray(item.revisions), '修订须为列表');
    positions += item.revisions.length;
    return { ...identity, contractPath, contractSha256: sha(bytes), contract: parseContract(bytes.toString('utf8')) };
  });
  assert(positions <= 512, '修订位置超出控制范围');
  return { budget, cases };
}

export async function freezeCohort(file, directory = temporary('freeze')) {
  const freeze = seal('freeze', {
    semantic, config: cohort(file), program: programIdentity(), environment: await environment(),
  });
  verifyFrozen(freeze);
  store(directory, 'freeze', freeze);
  return { directory, freeze };
}

async function current(freeze) {
  verifyFrozen(freeze);
  assert(same(freeze.program, programIdentity()), '封存后核心或前端发生变化');
  assert(same(freeze.environment, await environment()), '封存后已记录的工具环境发生变化');
}

function repoFor(name) {
  return path.join(path.resolve(process.env.SBS_REPO_ROOT ?? path.dirname(project)), name);
}

function git(repo, args) {
  return execFileSync('git', ['--no-replace-objects', '--literal-pathspecs', '-C', repo, ...args], {
    cwd: project, env: gitEnv, maxBuffer: 8 * 1024 * 1024, timeout: 12_000, stdio: ['ignore', 'pipe', 'ignore'],
  });
}

function opening(repo, revision) {
  const values = new Map();
  let valid;
  try { valid = git(repo, ['cat-file', '-t', revision]).toString().trim() === 'commit'; }
  catch { valid = false; }
  function get(file) {
    if (values.has(file)) return values.get(file);
    safeRelative(file, '固定来源');
    let result;
    if (!valid) result = { status: 'unknown' };
    else {
      try {
        const raw = git(repo, ['ls-tree', '-z', '--full-tree', revision, '--', file]).toString('utf8');
        if (!raw.length) result = { status: 'absent' };
        else {
          const [entry, ...rest] = raw.slice(0, -1).split('\0');
          const tab = entry.indexOf('\t');
          const [, kind, blob] = entry.slice(0, tab).split(' ');
          assert(tab >= 0 && !rest.length && entry.slice(tab + 1) === file && /^[a-f0-9]{40,64}$/.test(blob));
          if (kind !== 'blob' || !/^100(?:644|755) /.test(entry)) result = { status: 'nonregular' };
          else {
            const bytes = git(repo, ['cat-file', 'blob', blob]);
            result = { status: 'present', blob, sha256: sha(bytes),
              lines: bytes.toString('utf8').split(/\r\n|[\n\r]/).length };
          }
        }
      } catch { result = { status: 'unknown' }; }
    }
    values.set(file, result);
    return result;
  }
  function report() { return Object.fromEntries([...values].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)); }
  return { get, report };
}

function reason(value, fallback) {
  const message = typeof value === 'string' ? value.trim().split('\n')[0].slice(0, 240) : '';
  if (!message) return fallback;
  try { return portable(message); } catch { return fallback; }
}

function provenance(result, read, file) {
  assert(result && typeof result.ok === 'boolean', '前端提取结果无状态');
  const sources = (result.sources ?? []).map(anchor => {
    const source = read.get(anchor.file);
    assert(source.status === 'present' && source.sha256 === anchor.sha256
      && Number.isSafeInteger(anchor.line) && anchor.line > 0 && anchor.line <= source.lines, '前端来源与固定 Git 对象不符');
    return { file: anchor.file, line: anchor.line, sha256: source.sha256, blob: source.blob };
  }).sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line));
  const absent = typeof result.absentSources === 'undefined' ? [] : result.absentSources;
  assert(Array.isArray(absent) && absent.every(candidate => read.get(candidate).status === 'absent'),
    '前端声称缺席的来源未经 Git 核实');
  const extraction = result.ok ? { ok: true, ir: normalizeIR(result.ir), sources }
    : { ok: false, reason: reason(result.reason, '前端拒绝该入口'), ...(sources.length ? { sources } : {}) };
  if (absent.length) extraction.absentSources = [...absent].sort();
  for (const key of ['analysis', 'dependencies', 'storage', 'parameters', 'toolchain', 'provenance']) {
    if (Object.hasOwn(result, key) && result[key] !== undefined) extraction[key] = portable(result[key]);
  }
  checkExtraction(extraction, file);
  return extraction;
}

async function adapter(frontend) {
  assert(frontends.includes(frontend));
  return import('./' + frontend + '/adapter.mjs');
}

async function prepare(item, revision, budget, previous) {
  const start = process.hrtime.bigint();
  const repo = repoFor(item.repo);
  const read = opening(repo, revision);
  const main = read.get(item.file);
  let extraction;
  let sourceAction = 'unavailable';
  let parseMs = 0;
  if (main.status !== 'present') {
    const causes = { absent: '固定修订未包含源码文件', nonregular: '固定路径并非普通 Git 源文件', unknown: '固定 Git 对象不可核实' };
    extraction = { ok: false, reason: causes[main.status] };
  } else {
    for (const { file } of previous?.extraction.sources ?? []) read.get(file);
    for (const file of previous?.extraction.absentSources ?? []) read.get(file);
    if (canReuseExtraction(previous?.extraction, read.report())) {
      sourceAction = 'reused';
      extraction = previous.extraction;
    } else {
      const began = process.hrtime.bigint();
      sourceAction = 'parsed';
      try {
        const { compile } = await adapter(item.frontend);
        const result = await compile({ repo, revision, file: item.file, entry: item.entry, work: temporary('static-' + item.id) });
        extraction = provenance(result, read, item.file);
      } catch (error) {
        extraction = { ok: false, reason: reason(error.message, '前端或来源校验不可用') };
      }
      parseMs = elapsedMs(began);
    }
  }
  const sourceMs = elapsedMs(start);
  const began = process.hrtime.bigint();
  const { model, key, reused } = analyzeRevision(item.contract, extraction, budget, previous);
  return {
    revision, extraction, sourceBindings: read.report(), sourceAction, key, model, nativePlan: model.nativePlan,
    modelAction: key === null ? 'unavailable' : reused ? 'reused' : 'computed',
    timing: { sourceMs, parseMs, modelMs: elapsedMs(began) },
  };
}

async function staticCases(freeze, useIncremental) {
  const results = [];
  for (const { revisions, ...item } of freeze.config.cases) {
    const rows = [];
    for (const revision of revisions) {
      rows.push(await prepare(item, revision, freeze.config.budget, useIncremental ? rows.at(-1) : null));
    }
    results.push({ ...item, revisions: rows });
  }
  return results;
}

export async function planCohort(directory) {
  const freeze = readArtifact(directory, 'freeze');
  await current(freeze);
  const plan = seal('plan', { freeze: freeze.seal, cases: await staticCases(freeze, true) });
  verifyPlan(freeze, plan);
  store(directory, 'plan', plan);
  return plan;
}

function confirms(repo, version) {
  const bindings = opening(repo, version.revision);
  for (const { file } of version.extraction.sources) bindings.get(file);
  for (const file of version.extraction.absentSources ?? []) bindings.get(file);
  return canReuseExtraction(version.extraction, bindings.report());
}

async function nativeVersion(item, version) {
  const begin = process.hrtime.bigint();
  const ir = version.extraction.ir;
  const rows = version.nativePlan.map(sample => ({
    id: sample.id, input: sample.input, frames: [], status: 'unknown',
  }));
  let requests = 0;
  const repo = repoFor(item.repo);
  if (rows.length && !confirms(repo, version)) {
    for (const row of rows) row.reason = '原件来源不再匹配封存';
  } else if (rows.length) {
    const { run } = await adapter(item.frontend);
    const steps = Math.max(...version.nativePlan.map(sample => sample.calls));
    for (let stage = 0; stage < steps; stage++) {
      const group = [];
      for (const row of rows) {
        if (row.reason || row.frames.length !== stage) continue;
        const step = nativeStepInput(item.contract, ir, row.input, row.frames);
        if (!step) continue;
        if (!usesInput(ir, step.input)) row.reason = '真实后态推导的下一步输入超出源签名';
        else group.push({ row, step });
      }
      if (!group.length) continue;
      let output;
      try {
        const work = temporary('native-' + item.id);
        requests += group.length;
        output = await run({
          repo, revision: version.revision, file: item.file, entry: item.entry, work,
          inputs: group.map(entry => entry.step.input),
        });
        assert(Array.isArray(output) && output.length === group.length,
          reason(output?.unknown, '原件返回的批次形状不符'));
      } catch (error) {
        for (const { row } of group) row.reason = reason(error.message, '原件批次执行无可核实输出');
        continue;
      }
      for (const [index, { row, step }] of group.entries()) {
        try { row.frames.push({ ...step, ...normalizeNative(ir, output[index]) }); }
        catch (error) { row.reason = reason(error.message, '原件返回超出受支持域'); }
      }
    }
    for (const [index, row] of rows.entries()) {
      const sample = version.nativePlan[index];
      if (row.frames.length === sample.calls) {
        row.status = 'observed';
        Object.assign(row, verifiedObservation(item, version, sample, row.frames));
      } else row.reason ??= '原件步骤未完整观测';
    }
  }
  return { revision: version.revision, rows, requests, timing: { nativeMs: elapsedMs(begin) } };
}

async function replayPlan(plan) {
  const cases = [];
  for (const item of plan.cases) {
    const revisions = [];
    for (const version of item.revisions) revisions.push(await nativeVersion(item, version));
    cases.push({ id: item.id, revisions });
  }
  const run = seal('run', { plan: plan.seal, cases });
  verifyRun(plan, run);
  return run;
}

function requireAuthorization(expected) {
  assert(typeof expected === 'string' && /^[a-f0-9]{64}$/.test(expected), '需传入独立见证计划的 --seal');
}

export async function runPlan(directory, expected) {
  requireAuthorization(expected);
  const { freeze, plan, run } = verifyDirectory(directory, expected);
  assert(!run, '首轮已存在，须在其他目录重采');
  await current(freeze);
  const collected = await replayPlan(plan);
  store(directory, 'run', collected);
  return collected;
}

export async function auditPlan(directory, expected) {
  requireAuthorization(expected);
  const { freeze, plan, run, audit } = verifyDirectory(directory, expected);
  assert(run && !audit, '冷复核要求首轮已完成且未封存冷轮');
  await current(freeze);
  const cold = (await staticCases(freeze, false)).map(({ id, revisions }) => ({ id, revisions }));
  for (const [index, item] of cold.entries()) {
    for (const [version, row] of item.revisions.entries()) compareStatic(plan.cases[index].revisions[version], row);
  }
  const replay = await replayPlan(plan);
  const checked = seal('audit', { plan: plan.seal, run: run.seal, cold, replay,
    comparison: compareRounds(run.cases, replay.cases) });
  store(directory, 'audit', checked);
  verifyDirectory(directory, expected);
  return checked;
}

function count(values) {
  const counts = {};
  for (const value of values) counts[value] = (counts[value] ?? 0) + 1;
  return counts;
}

export function summarize({ freeze, plan, run, audit }) {
  if (!plan) return { phase: 'freeze', seal: freeze.seal, cases: freeze.config.cases.length };
  const versions = plan.cases.flatMap(item => item.revisions);
  const sum = (rows, value) => rows.reduce((total, row) => total + (value(row) ?? 0), 0);
  const time = (rows, key) => Math.round(sum(rows, row => row.timing[key]) * 1000) / 1000;
  function original(result) {
    const revisions = result.cases.flatMap(item => item.revisions);
    const rows = revisions.flatMap(revision => revision.rows);
    return {
      requests: sum(revisions, row => row.requests), nativeMs: time(revisions, 'nativeMs'),
      samples: count(rows.map(row => row.status)), comparison: count(rows.flatMap(row => row.agreement ?? [])),
      obligations: count(rows.flatMap(row => row.verdict?.kind ?? [])),
    };
  }
  const summary = {
    phase: audit ? 'audit' : run ? 'run' : 'plan', cases: plan.cases.length, revisions: versions.length,
    plan: plan.seal, freeze: freeze.seal,
    static: {
      sourceActions: count(versions.map(row => row.sourceAction)),
      modelActions: count(versions.map(row => row.modelAction)),
      judgments: count(versions.map(row => row.model.verdict)),
      sourceMs: time(versions, 'sourceMs'), parserMs: time(versions, 'parseMs'), modelMs: time(versions, 'modelMs'),
      cells: sum(versions.filter(row => row.modelAction === 'computed'), row => row.model.work?.cells),
      expressionVisits: sum(versions.filter(row => row.modelAction === 'computed'), row => row.model.work?.expressionVisits),
      plannedSamples: sum(versions, row => row.nativePlan.length),
    },
  };
  if (run) summary.first = { seal: run.seal, ...original(run) };
  if (audit) {
    const clean = audit.cold.flatMap(item => item.revisions);
    summary.cold = {
      seal: audit.seal, ...original(audit.replay), comparison: audit.comparison.counts,
      cells: sum(clean, row => row.model.work?.cells),
      expressionVisits: sum(clean, row => row.model.work?.expressionVisits),
      sourceMs: time(clean, 'sourceMs'), parserMs: time(clean, 'parseMs'), modelMs: time(clean, 'modelMs'),
    };
  }
  return summary;
}
