import assert from 'node:assert/strict';
import test from 'node:test';
import { makePlan, verifyPlan } from '../src/assurance/archive.mjs';
import { bounds } from '../src/assurance/bounds.mjs';
import { published, verifyBundle } from '../experiments/assurance/engine.mjs';

const revision = 'a'.repeat(40);
const later = 'b'.repeat(40);
const lit = value => ['lit', value];
const read = name => ['var', name];
const outcome = (score = 0, ready = true, name = 'ready') => ({ facts: { score, ready, name }, events: [] });
const guarded = (id, when, require = lit(true)) => ({ id, when, require, weight: 1 });
const agreement = guarded('agreement', ['and', read('input.enabled'), read('fact.ready')],
  ['eq', ['add', read('fact.score'), lit(1)], lit(1)]);
const contract = (...rules) => ({ format: 'sbs.assurance/1', observe: ['fact.name'], rules });
const cases = [
  ['pass', true], ['violation', true], ['missing', true], ['overflow', true], ['excluded', false],
].map(([id, enabled]) => ({
  id, input: { enabled, counter: Number.MAX_SAFE_INTEGER }, predicted: outcome(0),
  deps: { source: 'matched' },
}));

function declared(rules = contract(agreement)) {
  const versions = [revision, later].map(revision => ({ revision, cases,
    sources: [{ file: 'entry.ts', blob: 'c'.repeat(40), sha256: 'd'.repeat(64) }], ir: { fixture: true } }));
  const plan = makePlan({ track: 'synthetic', budget: 0, contract: rules, contractBytes: 'e'.repeat(64), program: {},
    execution: { binding: null }, versions, timing: { extractionMs: [0, 0], staticMs: 0 } });
  return verifyPlan(plan, plan.seal);
}

test('only granted observations can narrow bounds and measured facts are judged again', () => {
  const plan = declared();
  const observations = [{ revision, rows: [
    { id: 'pass', observed: outcome(0) },
    { id: 'violation', observed: outcome(1), observedJudgments: [{ id: 'agreement', status: 'pass' }] },
    { id: 'overflow', observed: outcome(Number.MAX_SAFE_INTEGER) },
    { id: 'missing', observed: null, predicted: outcome(0) },
  ] }];
  const [first, second] = bounds(plan, observations);
  assert.deepEqual(first.rules[0], {
    id: 'agreement', pass: ['pass'], violation: ['violation'], inapplicable: ['excluded'],
    open: ['missing', 'overflow'], excludedByInput: ['excluded'], lower: 1, upper: 3, status: 'refuted',
  });
  assert.deepEqual(second.rules[0], {
    id: 'agreement', pass: [], violation: [], inapplicable: ['excluded'],
    open: ['pass', 'violation', 'missing', 'overflow'], excludedByInput: ['excluded'], lower: 0, upper: 4, status: 'open',
  });
});

test('replacing the contract only changes judgments, and an empty applicable set is unexercised', () => {
  const plan = declared();
  const rows = [
    { id: 'pass', observed: outcome(0) },
    { id: 'violation', observed: outcome(1) },
    { id: 'excluded', observed: outcome(2) },
  ];
  const evidence = [{ revision, rows }];
  const replacement = contract(
    guarded('measured_only', ['eq', read('input.enabled'), lit(false)], ['eq', read('fact.score'), lit(2)]),
    guarded('vacuous', lit(false)),
    guarded('unmeasured', lit(true)),
  );
  const first = bounds(plan, evidence, { contract: replacement })[0];
  assert.deepEqual(first.rules[0], {
    id: 'measured_only', pass: ['excluded'], violation: [], inapplicable: ['pass', 'violation', 'missing', 'overflow'],
    open: [], excludedByInput: ['missing', 'overflow'], lower: 0, upper: 0, status: 'confirmed-in-table',
  });
  assert.equal(first.rules[1].status, 'unexercised');
  assert.equal(first.rules[1].upper, 0);
  assert.deepEqual(first.rules[2].open, ['missing', 'overflow']);
  assert.equal(first.rules[2].status, 'open');
  assert.equal(bounds(plan, [])[0].rules[0].status, 'open');
  assert.equal(plan.contract.rules[0].id, 'agreement');
  assert.throws(() => bounds(plan, [], { contract: contract(guarded('invalid', read('fact.notDeclared'))) }), /未声明/);
});

test('false input conjuncts respect short circuit and cannot hide undefined evaluation', () => {
  const enabled = read('input.enabled');
  const factMayOverflow = ['ge', ['add', read('fact.score'), lit(1)], lit(0)];
  const inputOverflows = ['ge', ['add', read('input.counter'), lit(1)], lit(0)];
  const plan = declared(contract(
    guarded('boolFact', ['and', read('fact.ready'), enabled]),
    guarded('stringFact', ['and', ['eq', read('fact.name'), lit('ready')], enabled]),
    guarded('unresolvedInteger', ['and', factMayOverflow, enabled]),
    guarded('skipsOverflow', ['and', enabled, factMayOverflow]),
    guarded('evaluatedOverflow', ['and', inputOverflows, enabled]),
    guarded('disjunction', ['or', read('fact.ready'), enabled]),
  ));
  const [first] = bounds(plan, []);
  assert.deepEqual(first.rules.map(rule => [rule.id, rule.excludedByInput]), [
    ['boolFact', ['excluded']], ['stringFact', ['excluded']], ['unresolvedInteger', []],
    ['skipsOverflow', ['excluded']], ['evaluatedOverflow', []], ['disjunction', []],
  ]);
  const observed = bounds(plan, [{ revision, rows: [{ id: 'excluded', observed: outcome(Number.MAX_SAFE_INTEGER) }] }])[0];
  assert(observed.rules.find(rule => rule.id === 'unresolvedInteger').open.includes('excluded'));
});

test('missing strings must represent distinct values even without string literals in the guard', () => {
  const when = ['and',
    ['if', ['eq', read('fact.a'), read('fact.b')], lit(true), ['ge', ['add', read('input.counter'), lit(1)], lit(0)]],
    read('input.enabled')];
  const rules = { ...contract(guarded('distinct_strings', when)), observe: ['fact.a', 'fact.b'] };
  const id = 'reference';
  const versions = [{ revision, sources: [{ file: 'entry.ts', blob: 'c'.repeat(40), sha256: 'd'.repeat(64) }],
    ir: { fixture: true }, cases: [{ id, input: { counter: Number.MAX_SAFE_INTEGER, enabled: false },
      predicted: { facts: { a: 'same', b: 'same' }, events: [] }, deps: { source: 'matched' } }] }];
  const frozen = makePlan({ track: 'synthetic', budget: 0, contract: rules, contractBytes: 'e'.repeat(64),
    program: {}, execution: { binding: null }, versions, timing: { extractionMs: [0], staticMs: 0 } });
  const plan = verifyPlan(frozen, frozen.seal);
  const missing = bounds(plan, [])[0].rules[0];
  assert.deepEqual(missing, { id: 'distinct_strings', pass: [], violation: [], inapplicable: [],
    open: [id], excludedByInput: [], lower: 0, upper: 1, status: 'open' });

  const measured = (a, b) => bounds(plan, [{ revision, rows: [{ id, observed: { facts: { a, b }, events: [] } }] }])[0].rules[0];
  const collapsed = measured('same', 'same');
  assert.deepEqual(collapsed.inapplicable, [id]);
  assert.equal(collapsed.status, 'unexercised');
  assert.deepEqual(measured('different_name', 'different_name'), collapsed);
  assert.deepEqual(measured('left', 'right'), missing);
  assert.deepEqual(measured('renamed_left', 'renamed_right'), missing);
});

test('rejects observations outside the table, repeated identities and ill-typed facts', () => {
  const plan = declared();
  const invalid = [
    [{ revision: 'c'.repeat(40), rows: [] }],
    [{ revision, rows: [] }, { revision, rows: [] }],
    [{ revision, rows: [{ id: 'outside', observed: outcome(0) }] }],
    [{ revision, rows: [{ id: 'pass', observed: null }, { id: 'pass', observed: outcome(0) }] }],
  ];
  for (const stages of invalid) assert.throws(() => bounds(plan, stages), /越出受控表或重复/);
  assert.throws(() => bounds(plan, [{ revision, rows: [{ id: 'pass', observed: { facts: {}, events: [] } }] }]), /字段或类型/);
});

test('sealed ordinary and cold stages keep the same denominator but use their own observations', () => {
  for (const track of ['history', 'writer']) {
    const { plan, run, audit } = verifyBundle(published(track), track);
    const latestPlan = plan.versions.at(-1);
    const latestRun = bounds(plan, run.stages).at(-1);
    const latestCold = bounds(plan, audit.stages).at(-1);
    for (const report of [latestRun, latestCold]) {
      const ids = latestPlan.cases.map(row => row.id).sort();
      for (const rule of report.rules) {
        assert.deepEqual([...rule.pass, ...rule.violation, ...rule.inapplicable, ...rule.open].sort(), ids);
        assert(rule.excludedByInput.every(id => rule.inapplicable.includes(id)));
        assert.equal(rule.lower, rule.violation.length);
        assert.equal(rule.upper, rule.lower + rule.open.length);
      }
    }
    const cold = latestCold.rules.map(rule => rule.open.length);
    const ordinary = latestRun.rules.map(rule => rule.open.length);
    assert(cold.every(count => count === 0));
    assert(ordinary.some(count => count > 0));
  }
});
