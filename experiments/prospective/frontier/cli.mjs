import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { canonicalJSON, jsonDigest } from '../../../src/transfer/challenge.mjs';
import { checkSeal } from '../../../src/prospective/plan.mjs';
import { checkPortable } from '../../../src/prospective/records.mjs';
import { discover, inspect } from '../typescript/frontend.mjs';
import { pack, unpack } from '../typescript/evaluate.mjs';
import { deriveFrontier, normalize, verifyInsertion } from './guards.mjs';
import { synthetic } from './controls.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const here = new URL('./', import.meta.url);
let planFile = new URL('plan.json', here);
let evidenceFile = new URL('evidence.json', here);
const working = join(root, 'runs', 'prospective', 'frontier');
const require = createRequire(import.meta.url);
const compilerHash = '569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39';
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const same = (a, b) => canonicalJSON(a) === canonicalJSON(b);
const paths = (names) => names.map(name => [name, hash(readFileSync(new URL(name, here)))]);
const trackedScripts = ['cli.mjs', 'guards.mjs', 'controls.mjs', '../typescript/frontend.mjs',
  '../typescript/evaluate.mjs', '../../../src/transfer/challenge.mjs', '../../../src/prospective/plan.mjs',
  '../../../src/prospective/records.mjs'];
const syntheticIDs = new Set(synthetic.map(({ id }) => id));

function makeSeal(data) {
  return { ...data, seal: jsonDigest(data) };
}

function verifySeal(value, expected, format) {
  const { seal, ...data } = value;
  assert.equal(data.format, format);
  assert.equal(seal, jsonDigest(data), '封存内容有变化');
  if (expected !== undefined) assert.equal(seal, expected, '与独立发布的 seal 不同');
  return value;
}

function write(file, artifact) {
  checkPortable(artifact);
  writeFileSync(file, JSON.stringify(artifact, null, 2) + '\n', { flag: 'wx' });
}

function sourceLocation(unit, name, statementIndex) {
  const body = unit.bindings.get(name)?.node?.body;
  const statement = body?.statements?.[statementIndex];
  assert(statement, '冻结 IR 与顶层语句的位置无法对应');
  return unit.ast.getLineAndCharacterOfPosition(statement.getStart(unit.ast)).line + 1;
}

function git(repo, args) {
  const env = { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1',
    GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };
  return execFileSync('git', ['--no-replace-objects', '-C', repo, ...args],
    { encoding: 'buffer', env, timeout: 10_000, maxBuffer: 8 * 1024 * 1024 });
}

function compiler(repo) {
  const location = process.env.SBS_PROSPECTIVE_TYPESCRIPT
    ?? require.resolve('typescript', { paths: [repo, join(repo, 'app'), fileURLToPath(here)] });
  assert(isAbsolute(location), '要求显式可核验的本地 TypeScript');
  assert.equal(hash(readFileSync(location)), compilerHash, '未找到挑战使用的冻结 TypeScript');
  const ts = require(location);
  assert.equal(ts.version, '6.0.3');
  return ts;
}

const disabled = new Set(['test','tests','__tests__','__mocks__','mock','mocks','fixtures','fixture','e2e',
  'benchmark','benchmarks','stories']);
const production = (name) => name.endsWith('.ts') && !/\.(?:test|spec|d|stories|bench|fixture)\.ts$/.test(name)
  && !name.split('/').some((segment) => disabled.has(segment.toLowerCase()));

function listing(repo, revision, scope) {
  const output = git(repo, ['ls-tree', '-rz', '--full-tree', revision, '--', scope]).toString();
  const result = new Map();
  for (const entry of output.split('\0').filter(Boolean)) {
    const split = entry.indexOf('\t');
    const [mode, kind, id] = entry.slice(0, split).split(' ');
    const file = entry.slice(split + 1);
    if (kind === 'blob' && ['100644', '100755'].includes(mode) && production(file)) result.set(file, { mode, id });
  }
  return result;
}

function subjectFrom(ts, beforeUnit, afterUnit, name, oldSeeds, id, kind) {
  const before = inspect(ts, beforeUnit, name);
  const after = inspect(ts, afterUnit, name);
  if (before.effect !== 'closed' || after.effect !== 'closed') {
    return { record: { id, kind, verdict: 'refused-open-or-unrecognized', before: before.reason, after: after.reason } };
  }
  const result = deriveFrontier({ before, after }, name, oldSeeds);
  if (result.refused) return { record: { id, kind, verdict: result.refused } };
  const planned = result.frontier.map((probe) => ({
    ...probe,
    locus: sourceLocation(probe.guard.side === 'base' ? beforeUnit : afterUnit, name, probe.guard.index),
  }));
  if (result.outside) planned.push(result.outside);
  const loc = ({ side, index }) => sourceLocation(
    side === 'base' ? beforeUnit : afterUnit, name, index,
  );
  const record = {
    id, kind, name, file: beforeUnit.file,
    before: { line: before.line, source: beforeUnit.source, definition: jsonDigest(before.units) },
    after: { line: after.line, source: afterUnit.source, definition: jsonDigest(after.units) },
    oldSeeds, family: result.family, beforeGuards: result.beforeGuards, afterGuards: result.afterGuards,
    guards: result.guards.map((guard) => ({ ...guard, line: loc(guard) })),
    refusedGuards: result.refusedGuards, certificate: result.certificate,
    probes: planned,
    verdict: result.frontier.length ? 'new-frontier-inputs' : 'no-certified-new-input',
  };
  return { record, runtime: { before, after } };
}

function verifyControls(subject, expectation) {
  const probes = subject.probes.filter(({ role }) => role === 'matching-frontier');
  assert.equal(probes.length, expectation.matched, expectation.id);
  assert.equal(subject.certificate?.form ?? null, expectation.certificate, expectation.id);
  if (expectation.expectedRefusal) assert(subject.guards.some(({ verdict }) => verdict === expectation.expectedRefusal));
  if (expectation.changed) assert(probes.every(({ predicted }) => predicted.changed));
  if (Object.hasOwn(expectation, 'expectedInput')) assert.equal(unpack(probes[0].input.args[0]), expectation.expectedInput);
}

function getSeeds(oldPlan, expected) {
  checkSeal(oldPlan, 'plan', expected);
  const selected = oldPlan.pairs.filter(({ pair }) => pair.adapter === 'typescript');
  assert.equal(selected.length, 1, '需要已封存的 TypeScript 单对计划');
  const [{ pair, static: prepared }] = selected;
  const seeds = {};
  for (const item of prepared.cases) {
    if (item.kind !== 'real') continue;
    (seeds[item.unit] ??= []).push(item.input);
  }
  return { seal: oldPlan.seal, pair, seeds };
}

function repository(pair) {
  return resolve(process.env.SBS_REPO_ROOT ?? dirname(root), pair.repo);
}

function source(ts, repo, revision, file) {
  const bytes = git(repo, ['show', revision + ':' + file]);
  const text = bytes.toString();
  assert(bytes.equals(Buffer.from(text)), '源码必须是 UTF-8');
  return discover(ts, file, text);
}

function ordered(subjects, budget) {
  const schedule = [];
  const ranked = subjects.flatMap((subject) => (subject.probes ?? []).map((probe, index) =>
    ({ subject: subject.id, kind: subject.kind, index, role: probe.role })));
  ranked.sort((a, b) => Number(a.role !== 'matching-frontier') - Number(b.role !== 'matching-frontier'));
  const excluded = [];
  let real = 0;
  for (const row of ranked) {
    if (row.kind === 'real' && real >= budget) excluded.push(row);
    else {
      if (row.kind === 'real') real++;
      schedule.push(row);
    }
  }
  return { schedule, excluded };
}

function prepare(previous, budget) {
  const { pair, seeds } = previous;
  assert(/^[A-Za-z0-9_-]+$/.test(pair.repo), '需要仓名，不在归档保存用户路径');
  assert(Number.isSafeInteger(budget) && budget >= 1 && budget <= 12, '真实补测预算为 1 至 12 个两版配对输入');
  const repo = repository(pair);
  const ts = compiler(repo);
  const old = listing(repo, pair.base, pair.scope);
  const later = listing(repo, pair.target, pair.scope);
  const changed = [...new Set([...old.keys(), ...later.keys()])].sort()
    .filter((file) => !same(old.get(file) ?? null, later.get(file) ?? null));
  const paired = changed.filter(file => old.has(file) && later.has(file));
  const files = [];
  const subjects = [];
  const runtime = new Map();
  for (const file of paired) {
    const left = source(ts, repo, pair.base, file);
    const right = source(ts, repo, pair.target, file);
    const shared = left.candidates.filter(name => right.candidates.includes(name)).sort();
    files.push({ path: file, before: left.candidates.length, after: right.candidates.length, shared: shared.length,
      beforeSha: left.source, afterSha: right.source });
    for (const name of shared) {
      const id = file + '#' + name;
      const built = subjectFrom(ts, left, right, name, seeds[id] ?? [], id, 'real');
      subjects.push(built.record);
      if (built.runtime) runtime.set(id, built.runtime);
    }
  }
  for (const row of synthetic) {
    const file = 'synthetic/' + row.id + '.ts';
    const left = discover(ts, file, row.base);
    const right = discover(ts, file, row.target);
    const built = subjectFrom(ts, left, right, row.name, row.seeds.map((seed) => ({ args: [pack(seed)] })), row.id, 'control');
    verifyControls(built.record, row);
    subjects.push(built.record);
    runtime.set(row.id, built.runtime);
  }
  const payload = {
    format: 'sbs.prospective.frontier-plan/1', origin: previous,
    boundary: '目标源码已读后的补测。守卫仅限显式同族原始输入、严格等号、支配的不可变别名、trim 和同类型 || 字面缺省。',
    compiler: { hash: compilerHash, version: ts.version, node: process.versions.node },
    scripts: paths(trackedScripts), budget, inventory: { changed, paired: files, unpaired: changed.filter(file => !paired.includes(file)) },
    subjects, ...ordered(subjects, budget),
  };
  return { plan: makeSeal(payload), ts, runtime };
}

function validatePlan(plan, expected) {
  verifySeal(plan, expected, 'sbs.prospective.frontier-plan/1');
  checkPortable(plan);
  assert.deepEqual(plan.scripts, paths(trackedScripts));
  const ids = new Set();
  for (const subject of plan.subjects) {
    assert(!ids.has(subject.id), '候选重复');
    ids.add(subject.id);
    if (subject.kind === 'control') assert(syntheticIDs.has(subject.id));
    if (subject.certificate) verifyInsertion(subject.certificate);
    for (const probe of subject.probes ?? []) {
      const sameResult = same(probe.predicted.before, probe.predicted.after);
      assert.equal(probe.predicted.changed, !sameResult);
      assert.equal(probe.input.args.length, 1);
      assert(!subject.oldSeeds.some((seed) => same(seed, probe.input)), '补测输入在旧种子中');
      if (probe.role === 'matching-frontier') {
        const guard = subject.guards.find(({ side, index }) => side === probe.guard.side && index === probe.guard.index);
        assert.equal(guard.verdict, 'uncovered-match');
        assert.equal(normalize(unpack(probe.input.args[0]), guard.normalizedBy), unpack(guard.literal));
      } else {
        assert.equal(probe.role, 'nonmatching-control');
        assert(subject.certificate && !probe.predicted.changed);
        assert(subject.certificate.guards.every(({ literal, normalizedBy }) =>
          normalize(unpack(probe.input.args[0]), normalizedBy) !== unpack(literal)));
      }
    }
  }
  const { schedule, excluded } = ordered(plan.subjects, plan.budget);
  assert.deepEqual(plan.schedule, schedule);
  assert.deepEqual(plan.excluded, excluded);
  return plan;
}

function literalSource(value) {
  const input = unpack(value);
  if (input === undefined) return 'void 0';
  if (Object.is(input, -0)) return '-0';
  if (Number.isNaN(input)) return 'NaN';
  if (input === Infinity) return 'Infinity';
  if (input === -Infinity) return '-Infinity';
  return JSON.stringify(input);
}

function execute(blueprint, work) {
  const plan = blueprint.plan;
  const subjects = new Map(plan.subjects.map((subject) => [subject.id, subject]));
  const compilations = new Map();
  let preparationNs = 0;
  let invocationNs = 0;
  const rows = plan.schedule.map(({ subject: id, index, kind, role }) => {
    const subject = subjects.get(id);
    const probe = subject.probes[index];
    const native = (side) => {
      try {
        const preparing = process.hrtime.bigint();
        const key = id + ':' + side;
        if (!compilations.has(key)) {
          const closure = blueprint.runtime.get(id)[side];
          const output = blueprint.ts.transpileModule(closure.fragments.join('\n\n'), {
            compilerOptions: { target: blueprint.ts.ScriptTarget.ES2022, module: blueprint.ts.ModuleKind.CommonJS,
              moduleDetection: blueprint.ts.ModuleDetectionKind.Legacy, alwaysStrict: true, removeComments: true },
            reportDiagnostics: true,
          });
          assert.equal(output.diagnostics.length, 0);
          compilations.set(key, output.outputText);
          writeFileSync(join(work, hash(key) + '.js'), output.outputText, { flag: 'wx' });
        }
        const script = new vm.Script(compilations.get(key) + '\n' + subject.name + '(' + literalSource(probe.input.args[0]) + ');',
          { filename: subject.file });
        preparationNs += Number(process.hrtime.bigint() - preparing);
        const executing = process.hrtime.bigint();
        let result;
        try {
          result = script.runInNewContext(Object.create(null), { codeGeneration: { strings: false, wasm: false },
            timeout: 50, microtaskMode: 'afterEvaluate' });
        } finally {
          invocationNs += Number(process.hrtime.bigint() - executing);
        }
        return { kind: 'returned', return: pack(result), effects: [] };
      } catch (error) {
        return { kind: 'unavailable', reason: error.name };
      }
    };
    return { id, index, kind, role, before: native('before'), after: native('after') };
  });
  return { rows, preparationNs, invocationNs, compilations: compilations.size };
}

function summary(plan, evidence) {
  const bySubject = new Map(plan.subjects.map((subject) => [subject.id, subject]));
  assert.equal(evidence.rows.length, plan.schedule.length);
  const groups = { real: { paired: 0, changed: 0, predictionsMatched: 0, unavailable: 0 },
    control: { paired: 0, changed: 0, predictionsMatched: 0, unavailable: 0 } };
  for (const [index, row] of evidence.rows.entries()) {
    const scheduled = plan.schedule[index];
    assert.deepEqual({ subject: row.id, kind: row.kind, index: row.index, role: row.role }, scheduled);
    const outcome = groups[row.kind];
    const probe = bySubject.get(row.id).probes[row.index];
    const comparable = row.before.kind === 'returned' && row.after.kind === 'returned';
    if (!comparable) {
      outcome.unavailable++;
      continue;
    }
    outcome.paired++;
    if (!same(row.before, row.after)) outcome.changed++;
    if (same(row.before, probe.predicted.before) && same(row.after, probe.predicted.after)) outcome.predictionsMatched++;
  }
  return groups;
}

function verifyEvidence(plan, evidence) {
  verifySeal(evidence, undefined, 'sbs.prospective.frontier-evidence/1');
  assert.equal(evidence.plan, plan.seal);
  checkPortable(evidence);
  assert.deepEqual(summary(plan, evidence), evidence.summary);
  return evidence.summary;
}

const args = process.argv.slice(2);
const [operation, ...rest] = args;
try {
  const output = rest.indexOf('--out');
  if (output !== -1) {
    assert(rest[output + 1] && !rest[output + 1].startsWith('--'), '缺少隔离复采目录');
    const directory = realpathSync(rest[output + 1]);
    assert.equal(dirname(directory), realpathSync(working), '复采目录须已创建在 SBS runs/prospective/frontier 的直接下级');
    planFile = join(directory, 'plan.json');
    evidenceFile = join(directory, 'evidence.json');
    rest.splice(output, 2);
  }
  if (operation === '--check' && rest.length === 0) {
    const plan = validatePlan(json(planFile));
    const evidence = json(evidenceFile);
    console.log(JSON.stringify({ status: 'verified', plan: plan.seal, evidence: evidence.seal,
      summary: verifyEvidence(plan, evidence) }, null, 2));
  } else if (operation === 'plan' && rest.length >= 3 && rest[1] === '--seal') {
    assert.match(rest[2], /^[a-f0-9]{64}$/);
    const budget = rest.length === 3 ? 6 : Number(rest[4]);
    assert(rest.length === 3 || (rest.length === 5 && rest[3] === '--budget'));
    const previous = getSeeds(json(resolve(rest[0])), rest[2]);
    const plan = validatePlan(prepare(previous, budget).plan);
    write(planFile, plan);
    const found = plan.subjects.filter((item) => item.probes?.length && item.kind === 'real')
      .map(({ id, probes, certificate }) =>
        ({ id, certificate: certificate?.form ?? null, probes: probes.map(({ role, input, predicted, locus }) =>
          ({ role, input, predicted: predicted.changed, locus })) }));
    console.log(JSON.stringify({ file: relative(root, typeof planFile === 'string' ? planFile : fileURLToPath(planFile)),
      seal: plan.seal, changedFiles: plan.inventory.changed.length,
      sameNameSubjects: plan.subjects.filter(({ kind }) => kind === 'real').length,
      scheduled: plan.schedule.length, real: found }, null, 2));
  } else if (operation === 'run' && rest.length === 2 && rest[0] === '--seal') {
    assert.match(rest[1], /^[a-f0-9]{64}$/);
    const plan = validatePlan(json(planFile), rest[1]);
    const blueprint = prepare(plan.origin, plan.budget);
    assert.deepEqual(blueprint.plan, plan, '重新抽取的固定源码与候选计划不一致');
    mkdirSync(working, { recursive: true });
    const work = mkdtempSync(join(working, 'native-'));
    const native = execute(blueprint, work);
    const record = { format: 'sbs.prospective.frontier-evidence/1', plan: plan.seal, ...native };
    const evidence = makeSeal({ ...record, summary: summary(plan, record) });
    write(evidenceFile, evidence);
    console.log(JSON.stringify({ status: 'executed', plan: plan.seal, evidence: evidence.seal,
      work: relative(root, work), summary: evidence.summary }, null, 2));
  } else {
    throw Error('用法 --check | plan <sealed-old-plan.json> --seal <old-seal> [--budget N] | run --seal <frontier-seal>，各入口可另传 --out <隔离目录>');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
