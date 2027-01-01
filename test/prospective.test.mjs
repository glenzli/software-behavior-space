import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jsonDigest } from '../src/transfer/challenge.mjs';
import { checkSeal, sealArtifact } from '../src/prospective/plan.mjs';
import { checkPortable, makeAudit, makePlan, makeRun, snapshot, verifyBundle } from '../src/prospective/records.mjs';

const pair = { id: 'fixture', adapter: 'typescript', repo: 'sample', scope: 'src',
  base: 'a'.repeat(40), target: 'b'.repeat(40) };
const contract = { id: 'same-return-and-effects/v1', observations: ['return', 'effects'], maxSubjects: 40,
  maxInputs: 12, controls: true };
const oldHash = '0'.repeat(64);
const newHash = '1'.repeat(64);
const descriptor = (definition, extra = {}) => ({
  file: 'src/changed.ts', line: 1, source: oldHash, definition,
  effect: 'closed', runnable: true, reason: 'fixture', ...extra,
});
const before = (n) => descriptor(`private fixture body ${n}`, { localDefinition: 'code-0' });
const runValue = (value, effects = []) => ({ return: value, effects });
const item = (id, before, after, kind = 'real') => ({ id, kind, unit: id, input: { flag: true }, before, after });
const inventory = { changedFiles: ['src/changed.ts'], unsupported: ['some unsupported node kinds'] };
const prepared = {
  inventory,
  cases: [
    item('stable', before(1), { ...before(1), source: newHash }),
    item('path', { ...before(2), path: { known: 'fixed' } },
      descriptor('new branch', { path: { known: 'fixed' }, localDefinition: 'code-1', source: newHash })),
    item('dependency', { ...before(3), file: 'src/a.ts' },
      descriptor('new dependency', { file: 'src/a.ts', localDefinition: 'code-0', source: oldHash })),
    item('effects', descriptor('file', { effect: 'external' }), descriptor('file', { effect: 'external' })),
    item('unrunnable', before(5), descriptor(null, { effect: 'unknown', runnable: false })),
    item('control', before(6), descriptor('intentionally different'), 'control'),
  ],
};
const view = snapshot(prepared, contract);
const old = ['stable', 'path', 'dependency', 'effects', 'unrunnable', 'control'].map((id) => ({ id, value: runValue(1) }));
const obs = [
  { id: 'stable', value: runValue(1) },
  { id: 'path', value: runValue(1) },
  { id: 'dependency', value: runValue(8) },
  { id: 'effects', value: runValue(1, ['writes-file']) },
  { id: 'control', value: runValue(3) },
];
const extract = { timerNs: 4 };
const fakeIdentity = { marker: 'test-only' };

function setup(budget) {
  const frozen = sealArtifact('freeze', { config: { pairs: [pair], contract, budget }, identity: fakeIdentity });
  const plan = makePlan(frozen, [{ pair, static: view, extraction: extract,
    old: { timerNs: 5, result: { rows: old, timing: { originalCalls: 5, controlCalls: 1 } } } }]);
  return { frozen, plan };
}

function batches(rows, timing = { originalRuns: rows.length }) {
  return [{ id: pair.id, static: jsonDigest(view), extraction: extract,
    target: { timerNs: 6, result: { rows, timing } } }];
}

test('snapshot seals model and path definitions as digests while preserving comparison inputs', () => {
  const encoded = JSON.stringify(view);
  assert(!encoded.includes('private fixture body 1'));
  assert(!encoded.includes('new branch'));
  assert.equal(view.cases[0].input.flag, true);
  assert.throws(() => checkPortable({ location: '/Users/example/private/data' }), /私有路径/);
});

test('real external effects receive priority and small budget does not turn omitted work into a pass', () => {
  const { frozen, plan } = setup(1);
  assert.deepEqual(plan.decisions.pairs[0].carry, ['stable', 'path']);
  assert.deepEqual(plan.decisions.schedule[0].ids, ['effects']);
  const run = makeRun(frozen, plan, batches([obs[3]]));
  assert.equal(run.outcome[0].rows.find(({ id }) => id === 'dependency').verdict, 'unknown');
  const audit = makeAudit(frozen, plan, run, batches(obs));
  const result = verifyBundle({ frozen, plan, run, audit }, plan.seal).result;
  const [{ real, controls, rows, discovery }] = result.pairs;
  assert.equal(real.changed, 2);
  assert.equal(real.safeCarryObserved, 2);
  assert.equal(real.safeCarryOnChangedBody, 1);
  assert.equal(real.fileBaselineMissedChanges, 1);
  assert.equal(real.localBodyOnlyMissedChanges, 1);
  assert.equal(real.changedNotSelected, 1);
  assert.equal(real.deferred, 1);
  assert.equal(controls.deferred, 1);
  assert.equal(result.incomplete, true);
  assert.equal(rows.find(({ id }) => id === 'dependency').unknowns[0], 'budget-deferred');
  assert.equal(discovery.unsupported.length, 1);
});

test('audit revokes a false carry and records selected errors even if audit observes the input', () => {
  const { frozen, plan } = setup(3);
  const run = makeRun(frozen, plan, batches([
    { id: 'effects', error: 'unavailable I/O' }, obs[2], obs[4],
  ], { originalRuns: 2 }));
  const altered = [{ ...obs[0], value: runValue(9) }, ...obs.slice(1)];
  const audit = makeAudit(frozen, plan, run, batches(altered));
  const result = verifyBundle({ frozen, plan, run, audit }).result;
  assert.equal(result.reuseRefuted, true);
  assert.equal(result.incomplete, true);
  const evidence = new Map(result.dependencies.update.map((row) => [row.id, row]));
  assert.equal(evidence.get('stable').verdict, 'revoked');
  assert.equal(evidence.get('effects').verdict, 'pending-reverification');
  assert.equal(result.pairs[0].real.selectedUnavailable, 1);
});

test('missing unselected, injected extra, copied plan, and forged dependency outcomes fail', () => {
  const { frozen, plan } = setup(1);
  assert.throws(() => makeRun(frozen, plan, batches([])), /缺失/);
  assert.throws(() => makeRun(frozen, plan, batches([obs[0]])), /未请求/);
  const run = makeRun(frozen, plan, batches([obs[3]]));
  assert.throws(() => makeAudit(frozen, plan, run, batches(obs.slice(1))), /缺失/);
  const audit = makeAudit(frozen, plan, run, batches(obs));
  const { seal, format, ...otherInput } = audit;
  otherInput.result.dependencies.update[0].verdict = 'revoked';
  const altered = sealArtifact('audit', otherInput);
  assert.throws(() => verifyBundle({ frozen, plan, run, audit: altered }), /审计导出的比较/);
  assert.throws(() => checkSeal({ ...plan, classifierNs: plan.classifierNs + 1 }, 'plan'), /指纹/);
  assert.throws(() => verifyBundle({ frozen, plan, run }, 'e'.repeat(64)), /锚点/);
});

test('whether a native selector used split or shared control counts is reconciled against IDs', () => {
  const { frozen, plan } = setup(3);
  const selected = [obs[3], obs[2], obs[4]];
  assert(makeRun(frozen, plan, batches(selected, { originalCalls: 2, controlCalls: 1 })));
  assert(makeRun(frozen, plan, batches(selected, { originalRuns: 3 })));
  assert.throws(() => makeRun(frozen, plan, batches(selected, { originalCalls: 2, controlCalls: 0 })), /调用数/);
});
