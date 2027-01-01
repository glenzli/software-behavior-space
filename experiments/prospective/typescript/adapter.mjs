import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import vm from 'node:vm';
import { discover, inspect, dialect, sha256 } from './frontend.mjs';
import { conforms, evaluate, pack, unpack } from './evaluate.mjs';
import { inputs } from './inputs.mjs';

const require = createRequire(import.meta.url);
const compilerHash = '569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39';
const disabledFolders = new Set(['test', 'tests', '__tests__', '__mocks__', 'mock', 'mocks',
  'fixtures', 'fixture', 'e2e', 'benchmark', 'benchmarks', 'stories']);
const production = name => name.endsWith('.ts') && !/\.(?:test|spec|d|stories|bench|fixture)\.ts$/.test(name)
  && !name.split('/').some(segment => disabledFolders.has(segment.toLowerCase()));
const order = (a, b) => a < b ? -1 : Number(a > b);

function compiler(repo) {
  const supplied = process.env.SBS_PROSPECTIVE_TYPESCRIPT;
  if (supplied) assert(path.isAbsolute(supplied), '自选已安装编译器必须是绝对文件名');
  const installed = supplied ?? require.resolve('typescript', { paths: [repo, path.join(repo, 'app'), import.meta.dirname] });
  assert.equal(sha256(readFileSync(installed)), compilerHash, '预注册的 TypeScript 编译器摘要不符');
  const ts = require(installed);
  assert.equal(ts.version, '6.0.3', '预注册的本地 TypeScript 工具链版本不符');
  return ts;
}

function git(repo, ...args) {
  const env = { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' };
  return execFileSync('git', ['--no-replace-objects', '-C', repo, ...args],
    { encoding: 'buffer', maxBuffer: 8 * 1024 * 1024, env });
}

function listing(repo, rev, scope) {
  const objects = new Map();
  for (const record of git(repo, 'ls-tree', '-rz', '--full-tree', rev, '--', scope).toString().split('\0')) {
    if (!record) continue;
    const split = record.indexOf('\t');
    const name = record.slice(split + 1);
    const [mode, kind, hash] = record.slice(0, split).split(' ');
    if (kind === 'blob' && ['100644', '100755'].includes(mode) && production(name)) objects.set(name, { mode, hash });
  }
  return objects;
}

function readUnit(ts, repo, rev, file) {
  const bytes = git(repo, 'show', rev + ':' + file);
  const source = bytes.toString();
  assert(bytes.equals(Buffer.from(source)), 'non UTF-8 source ' + file);
  return discover(ts, file, source);
}

function descriptor(unit, entry, input, compilerVersion) {
  if (!entry) return null;
  const result = {
    file: unit.file, line: entry.line, source: unit.source,
    definition: null, effect: entry.effect, runnable: false, reason: entry.reason,
  };
  if (entry.effect !== 'closed') return result;
  result.localDefinition = entry.units[entry.name];
  result.definition = { dialect, compiler: compilerVersion, compilerHash, engine: process.versions.node, binding: input, units: entry.units };
  result.reads = entry.reads;
  result.calls = entry.calls;
  result.guards = entry.guards;
  if (input.unavailable || !conforms(input, entry.params)) {
    return { ...result, effect: 'unknown', reason: 'input outside declaration domain' };
  }
  try {
    const determined = evaluate(entry.units, entry.name, input);
    return { ...result, ...determined, runnable: true };
  } catch (error) {
    return { ...result, effect: 'unknown', reason: 'bounded evaluator: ' + error.message };
  }
}

function subjects(ts, repo, base, target, files) {
  return files.map(({ file, before, after }) => {
    const previous = before ? readUnit(ts, repo, base, file) : null;
    const next = after ? (before?.hash === after.hash ? previous : readUnit(ts, repo, target, file)) : null;
    const names = [...new Set([...(previous?.candidates ?? []), ...(next?.candidates ?? [])])].sort();
    return {
      file, names, subjects: names.map(name => {
        const left = previous?.candidates.includes(name) ? inspect(ts, previous, name) : null;
        const right = next?.candidates.includes(name) ? (previous === next ? left : inspect(ts, next, name)) : null;
        return { file, name, unit: file + '#' + name, left, right, previous, next };
      }),
    };
  });
}

function controls(ts) {
  const examples = [
    { name: 'branch', source: 'function branch(x: number) { if (x < 0) return 0; return local(x); } function local(x: number) { return x + 1; }',
      target: 'function branch(x: number) { if (x < 0) return 0; return local(x); } function local(x: number) { return x + 2; }',
      values: [-1, 1] },
    { name: 'opaque', source: 'function opaque(x: number) { return x + 1; }',
      target: 'function opaque(x: number) { if (x < 0) return 0; return Date.now(); }', values: [-1] },
  ];
  return examples.flatMap(({ name, source, target, values }) => {
    const file = 'synthetic/' + name + '.ts';
    const previous = discover(ts, file, source);
    const next = discover(ts, file, target);
    const left = inspect(ts, previous, name);
    const right = inspect(ts, next, name);
    return values.map(value => ({ subject: { file, name, unit: file + '#' + name, previous, next, left, right },
      input: { args: [pack(value)] }, kind: 'control' }));
  });
}

function argumentSource(item) {
  const value = unpack(item);
  if (value === undefined) return 'void 0';
  if (Object.is(value, -0)) return '-0';
  if (Number.isNaN(value)) return 'NaN';
  if (value === Infinity) return 'Infinity';
  if (value === -Infinity) return '-Infinity';
  return JSON.stringify(value);
}

function preference(subject) {
  const { left, right } = subject;
  if (left?.effect === 'closed' && right?.effect === 'closed') return 0;
  if (left?.effect === 'closed' || right?.effect === 'closed') return 1;
  return 2;
}

function runnable(ts, runById) {
  return async function run({ side, ids, work }) {
    assert(['base', 'target'].includes(side));
    assert(path.isAbsolute(work));
    assert.deepEqual(readdirSync(work), []);
    assert(Array.isArray(ids) && new Set(ids).size === ids.length);
    for (const id of ids) assert(runById.has(id), 'unknown input case ' + id);
    const compiled = new Map();
    const rows = [];
    const timing = { compileNs: 0, executeNs: 0, originalRuns: 0 };
    for (const id of ids) {
      const { current, subject } = runById.get(id);
      const before = side === 'base';
      const descriptor = before ? current.before : current.after;
      const entry = before ? subject.left : subject.right;
      if (!descriptor?.runnable || descriptor.effect !== 'closed') {
        rows.push({ id, error: descriptor?.reason ?? 'no such function in this revision' });
        continue;
      }
      try {
        const startCompile = process.hrtime.bigint();
        let emitted = compiled.get(current.unit);
        if (!emitted) {
          const emittedFile = ts.transpileModule(entry.fragments.join('\n\n'), {
            compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, moduleDetection: ts.ModuleDetectionKind.Legacy, alwaysStrict: true, removeComments: true },
            reportDiagnostics: true,
          });
          assert.equal(emittedFile.diagnostics.length, 0, 'isolated source transpilation yielded diagnostics');
          emitted = emittedFile.outputText;
          compiled.set(current.unit, emitted);
          writeFileSync(path.join(work, sha256(current.unit) + '.js'), emitted);
        }
        const invocation = '\n' + subject.name + '(' + current.input.args.map(argumentSource).join(',') + ');';
        const script = new vm.Script(emitted + invocation, { filename: descriptor.file });
        timing.compileNs += Number(process.hrtime.bigint() - startCompile);
        const startRun = process.hrtime.bigint();
        timing.originalRuns++;
        let value;
        try {
          value = script.runInNewContext(Object.create(null), {
            codeGeneration: { strings: false, wasm: false }, timeout: 40, microtaskMode: 'afterEvaluate',
          });
        } finally {
          timing.executeNs += Number(process.hrtime.bigint() - startRun);
        }
        rows.push({ id, value: { kind: 'returned', return: pack(value), effects: [] } });
      } catch (error) {
        rows.push({ id, error: 'isolated original: ' + error.name });
      }
    }
    return { rows, timing };
  };
}

export async function prepare({ repo, base, target, scope, work, contract }) {
  assert(path.isAbsolute(repo) && path.isAbsolute(work));
  assert.deepEqual(readdirSync(work), []);
  assert(typeof scope === 'string' && scope.length > 0 && !path.posix.isAbsolute(scope) && !scope.split('/').includes('..'));
  assert.match(base, /^[a-f0-9]{40}$/);
  assert.match(target, /^[a-f0-9]{40}$/);
  assert.equal(contract.id, 'same-return-and-effects/v1');
  assert.deepEqual(contract.observations, ['return', 'effects']);
  assert(Number.isInteger(contract.maxSubjects) && contract.maxSubjects > 0 && contract.maxSubjects <= 40);
  assert(Number.isInteger(contract.maxInputs) && contract.maxInputs > 0 && contract.maxInputs <= 12);
  const ts = compiler(repo);
  const from = listing(repo, base, scope);
  const to = base === target ? from : listing(repo, target, scope);
  const allFiles = [...new Set([...from.keys(), ...to.keys()])].sort();
  const changed = allFiles.filter(file => from.get(file)?.hash !== to.get(file)?.hash || from.get(file)?.mode !== to.get(file)?.mode);
  const chosenFiles = (base === target ? allFiles : changed).map(file => ({ file, before: from.get(file), after: to.get(file) }));
  const found = subjects(ts, repo, base, target, chosenFiles);
  const ordered = found.flatMap(item => item.subjects).sort((a, b) => preference(a) - preference(b) || order(a.unit, b.unit));
  const selected = ordered.slice(0, contract.maxSubjects);
  const inventory = {
    dialect, compiler: ts.version, compilerHash, scope, calibration: base === target, changedFiles: changed,
    productionFiles: { base: from.size, target: to.size }, inspectedFiles: found.map(item => ({ path: item.file, functions: item.names.length })),
    subjects: ordered.map((subject, index) => ({
      unit: subject.unit, selected: index < contract.maxSubjects,
      before: subject.left ? { ...summaryOf(subject.left) } : null,
      after: subject.right ? { ...summaryOf(subject.right) } : null,
    })),
    counts: {
      discovered: ordered.length, selected: selected.length, outsideBudget: ordered.length - selected.length,
      closedOnBoth: ordered.filter(subject => preference(subject) === 0).length,
      absentOnAtLeastOneSide: ordered.filter(({ left, right }) => !left || !right).length,
      unsupportedOnAtLeastOnePresentSide: ordered.filter(({ left, right }) =>
        left && left.effect !== 'closed' || right && right.effect !== 'closed').length,
    },
  };
  const rows = selected.flatMap(subject => {
    const { left, right } = subject;
    const supported = left?.effect === 'closed' ? left : right?.effect === 'closed' ? right : null;
    const hints = supported === left ? left?.hints ?? [] : [];
    return inputs(supported?.params, hints, contract.maxInputs).map(input => ({ subject, input, kind: 'real' }));
  });
  if (contract.controls) rows.push(...controls(ts));
  const cases = [];
  const runById = new Map();
  for (const { subject, input, kind } of rows) {
    const id = 'ts-' + sha256(JSON.stringify([subject.unit, input])).slice(0, 28);
    assert(!runById.has(id), 'duplicate case');
    const current = {
      id, kind, unit: subject.unit, input,
      before: descriptor(subject.previous, subject.left, input, ts.version),
      after: descriptor(subject.next, subject.right, input, ts.version),
    };
    runById.set(id, { current, subject });
    cases.push(current);
  }
  inventory.counts.realCases = cases.filter(row => row.kind === 'real').length;
  inventory.counts.realRunnableBoth = cases.filter(row => row.kind === 'real' && row.before?.runnable && row.after?.runnable).length;
  return { inventory, cases, run: runnable(ts, runById) };
}

function summaryOf(entry) {
  const { line, effect, reason, exported, signature } = entry;
  return { line, effect, reason, exported, signature };
}
