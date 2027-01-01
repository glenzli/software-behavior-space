import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { readFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { basename } from 'node:path';
import { promisify } from 'node:util';
import { normalizeIR } from '../../../src/compile/ir.mjs';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { same } from '../../compile/verify.mjs';

const ms = elapsed => Math.round(elapsed * 1000) / 1000;
const originalExecFile = childProcess.execFile;
const exec = promisify(originalExecFile);
const spawn = childProcess.spawn;
const costs = { compileMs: 0, executionMs: 0, compilations: 0, processes: 0 };

// The original adapter exposes one batched run. Measure its actual subprocesses
// here, in a fresh Node process, without patching the frozen adapter or host.
function instrument() {
  const measured = (...args) => originalExecFile(...args);
  measured[promisify.custom] = async (file, args, ...options) => {
    if (file !== 'nice' || args[2] !== 'clang++' || !args.includes('-o')) return exec(file, args, ...options);
    const start = performance.now();
    costs.compilations++;
    try {
      return await exec(file, args, ...options);
    } finally {
      costs.compileMs += performance.now() - start;
    }
  };
  childProcess.execFile = measured;
  childProcess.spawn = (file, args, ...options) => {
    const start = performance.now();
    const child = spawn(file, args, ...options);
    if (file === 'nice' && typeof args?.[2] === 'string' && basename(args[2]) === 'probe') {
      costs.processes++;
      child.once('close', () => { costs.executionMs += performance.now() - start; });
    }
    return child;
  };
  syncBuiltinESMExports();
}

async function main() {
  const { options, expected, selected, audit, schedule } = JSON.parse(readFileSync(0, 'utf8'));
  const runtimeStart = performance.now();
  let qt;
  try {
    const modules = Object.keys(expected.qt);
    const { stdout } = await exec('nice', ['-n', '12', 'pkg-config', '--modversion', ...modules], {
      cwd: options.work, env: { PATH: process.env.PATH ?? '', TMPDIR: options.work }, timeout: 5000,
    });
    const versions = stdout.trim().split('\n');
    assert.equal(versions.length, modules.length);
    qt = Object.fromEntries(modules.map((name, index) => [name, versions[index]]));
  } catch {
    return { reason: '本机无法取得封存 Qt6 模块的版本', preparation: { runtimeCheckMs: ms(performance.now() - runtimeStart) } };
  }
  const preparation = { runtimeCheckMs: ms(performance.now() - runtimeStart) };
  const host = { node: process.versions.node, platform: process.platform, arch: process.arch, qt };
  if (!same(qt, expected.qt) || host.platform !== expected.platform || host.arch !== expected.arch) {
    return { reason: '本机平台或 Qt 版本与封存身份不同', preparation, environment: host };
  }
  const { compile, run } = await importAdapter();
  const extractStart = performance.now();
  const extraction = await compile(options);
  preparation.extractMs = ms(performance.now() - extractStart);
  if (!extraction.ok) return { reason: extraction.reason, preparation };
  const frontend = extraction.analysis.frontend;
  const environment = { ...host, clang: frontend };
  const sources = extraction.sources.toSorted((a, b) => a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line);
  if (frontend !== expected.frontend || !same(sources, expected.sources)
      || jsonDigest(normalizeIR(extraction.ir)) !== expected.irDigest || extraction.analysis.closed !== true
      || extraction.analysis.unresolved.length || extraction.analysis.externalEffects.length) {
    return { reason: '冷提 AST、来源或本机 Clang 与封存身份不同', preparation, environment };
  }

  async function round(inputs) {
    if (!inputs.length) return { values: [], timing: { totalMs: 0, compileMs: 0, executionMs: 0,
      preparationMs: 0, compilations: 0, processes: 0 } };
    const prior = { ...costs };
    const start = performance.now();
    const values = await run({ ...options, inputs });
    const elapsed = performance.now() - start;
    const compileMs = costs.compileMs - prior.compileMs;
    const executionMs = costs.executionMs - prior.executionMs;
    const timing = { totalMs: ms(elapsed), compileMs: ms(compileMs), executionMs: ms(executionMs),
      preparationMs: ms(Math.max(0, elapsed - compileMs - executionMs)),
      compilations: costs.compilations - prior.compilations, processes: costs.processes - prior.processes };
    if (!Array.isArray(values)) return { reason: values.unknown, timing };
    assert.equal(timing.processes, 1, '未观察到原件批次的独立进程');
    return { values, timing };
  }

  if (schedule) {
    assert(Array.isArray(audit) && audit.length === 512 && selected.length === 4
      && schedule.length === 4, '配对基准须固定四组 4 对 512 输入');
    const calibration = await round(audit);
    if (!calibration.values) return { preparation, environment, reason: calibration.reason };
    const inputs = { selected, full: audit };
    const pairs = [];
    for (const order of schedule) {
      const sample = {};
      for (const kind of order) sample[kind] = await round(inputs[kind]);
      pairs.push(sample);
    }
    return { preparation, environment, calibration, pairs };
  }

  const first = await round(selected);
  const cold = audit ? await round(audit) : null;
  return { preparation, environment, selected: first, audit: cold };
}

async function importAdapter() {
  instrument();
  return import('../../compile/cpp/adapter.mjs');
}

try {
  console.log(JSON.stringify(await main()));
} catch {
  console.log(JSON.stringify({ reason: '隔离 C++ 探针无法完成或计时事件缺失' }));
}
