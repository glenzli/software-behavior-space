import test from 'node:test';
import assert from 'node:assert/strict';
import { checkProof } from '../src/contracts/check-proof.mjs';
import { compile, prove } from '../src/contracts/relations.mjs';
import { distinguish, inspect } from '../src/contracts/finite.mjs';
import { pattern } from '../src/contracts/symmetry.mjs';
import { design, check, assess } from '../experiments/async/contract.mjs';
import { suite } from '../experiments/async/external.mjs';
import { apply, specification } from '../experiments/async/operators.mjs';
import { explain, formula } from '../experiments/async/logic.mjs';
import { compareMachines, verifyInvariant } from '../experiments/async/invariant.mjs';
import { countWords } from '../experiments/async/compose.mjs';
import { automorphisms, representatives, weak } from '../experiments/async/symmetry.mjs';
import { evidence, read } from '../experiments/async/archive.mjs';

const records = read(evidence, 'public-sample');
const [held, returned] = records;

test('Reachability separates a conflicting design, a missing decision, and two coherent choices', () => {
  const a = design(),
    b = design('first');
  assert.ok(a.ok && b.ok);
  assert.equal(a.states.length, 10);
  assert.equal(a.transitions.length, 55);
  assert.deepEqual(distinguish(a, b).word, ['A', 'B', '!']);
  for (const [policy, kind] of [
    ['both', 'conflict'],
    ['missing', 'gap'],
  ]) {
    const c = design(policy);
    assert.equal(c.issues.length, 12);
    assert.equal(c.issues[0].kind, kind);
    assert.deepEqual(c.issues[0].path, ['A', 'B']);
    assert.equal(check(c, held).verdict, 'invalid-design');
    assert.equal(explain(policy, 'AB').diagnosis, 'design-' + kind);
  }
  const dead = inspect({ ...a.spec, enabled: () => false });
  assert.deepEqual([...new Set(dead.issues.map((i) => i.kind))], ['deadlock', 'unreachable', 'vacuous']);
  const weakRule = inspect({ ...a.spec, rules: [{ id: 'none', when: () => true, accept: () => true }] });
  assert.equal(weakRule.issues[0].kind, 'ambiguous');
});

test('Open, unrecorded, illegal and out-of-scope observations never certify compliance', () => {
  const spec = design();
  assert.equal(check(spec, returned).verdict, 'pass');
  assert.equal(check(spec, held).first, 3);
  assert.equal(check(spec, { script: '!', samples: [] }).verdict, 'illegal');
  assert.equal(check(spec, { script: 'A', samples: held.samples.slice(0, 2) }).verdict, 'unknown');
  const partial = structuredClone(held);
  partial.samples.at(-1).query = null;
  assert.equal(check(spec, partial).verdict, 'unknown');
  assert.equal(explain('latest', partial.script, partial.samples).diagnosis, 'compatible');
  assert.equal(assess(spec, [returned], [returned]).verdict, 'unknown');
  assert.equal(explain('latest', '!').diagnosis, 'illegal');
  assert.throws(() => formula('latest', 'A', [{ busy: 'false' }]), /malformed observation/);
  assert.throws(() => formula('latest', 'A', [{ label: '' }]), /unknown observation/);
});

test('Reinserting the owner makes a permitted trace impossible and gives independently checkable deletions', () => {
  const reduced = held.samples.map(({ busy, results }) => ({ busy, results }));
  const f = formula('latest', 'AB!', reduced);
  const positive = prove(f);
  assert.deepEqual(positive.witness, ['idle', 'wait.A', 'wait.B', 'show.B']);
  assert.equal(checkProof(f, positive), true);
  positive.witness[2] = 'wait.A';
  assert.equal(checkProof(f, positive), false);
  const full = formula('latest', 'AB!', held.samples);
  const c = prove(full);
  assert.equal(checkProof(full, c), true);
  assert.deepEqual(c.core, ['2.submit', '2.replace', '3.complete', '3.observed.query']);
  for (const breakIt of [
    (x) => x.core.pop(),
    (x) => x.deletions[0].witness.fill('idle'),
    (x) => x.reachable.at(-1).push('show.A'),
    (x) => x.deletions.pop(),
  ]) {
    const copy = structuredClone(c);
    breakIt(copy);
    assert.equal(checkProof(full, copy), false);
  }
});

test('Incremental composition agrees with a scan, including shared assumptions and uneven trees', () => {
  for (const n of [1, 2, 3, 7, 16, 29]) {
    const f = {
      states: [0, 1],
      initial: 0,
      layers: Array.from({ length: n }, (_, i) => ({
        guard: () => true,
        clauses: [
          { id: 'toggle', accept: (a, b) => a !== b },
          { id: 'z' + i, accept: (a, b) => b === 0 },
        ],
      })),
    };
    const solver = compile(f);
    assert.equal(solver.possible(), false);
    const work = solver.set('toggle', false);
    assert.equal(solver.possible(), true);
    assert.equal(solver.set('toggle', true), work);
    assert.equal(solver.possible(), false);
    for (const id of [...solver.ids, ...solver.ids.toReversed()]) {
      for (const active of [false, true, false]) {
        solver.set(id, active);
        assert.equal(solver.possible(), solver.scan());
        assert.equal(solver.possible(), !!solver.witness());
        assert.equal(solver.set(id, active), 0);
      }
    }
  }
  const f = formula('latest', 'A!'.repeat(32) + 'AB!', [...Array(67), { query: 'A' }]);
  const solver = compile(f);
  assert.equal(solver.set('67.observed.query', false), 7);
  assert.ok(solver.possible());
  assert.throws(() => solver.set('invalid', true));
  assert.throws(() => compile({ ...f, states: Array.from({ length: 31 }, (_, i) => i), initial: 0 }));
});

test('Finite simulation requires the initial pairs, equal outputs and successor closure', () => {
  const a = specification(),
    b = specification();
  const c = compareMachines(a, b);
  assert.equal(c.kind, 'invariant');
  assert.equal(c.tests, 110);
  assert.ok(verifyInvariant(a, b, c));
  assert.equal(verifyInvariant(a, b, { ...c, pairs: c.pairs.slice(1) }), false);
  assert.equal(verifyInvariant(a, b, { ...c, pairs: c.pairs.slice(0, -1) }), false);
  b.table.get('wait.A/!').out = 'B';
  assert.equal(verifyInvariant(a, b, c), false);
  const failure = compareMachines(a, b);
  assert.equal(failure.script, 'A!');
  assert.ok(verifyInvariant(a, b, failure));
  assert.equal(verifyInvariant(a, b, { ...failure, script: '!' }), false);
  b.table.delete('idle/A');
  assert.equal(compareMachines(a, b).kind, 'unknown');
});

test('Product counts keep earlier errors when a later publication agrees', () => {
  const a = specification(),
    b = specification('first');
  for (const depth of [1, 2, 3, 4, 5]) {
    const cases = suite(depth);
    const expected = apply(a, cases),
      actual = apply(b, cases);
    const result = countWords(a, b, depth);
    assert.equal(result.total, String(cases.length));
    assert.equal(result.fail, String(actual.filter((x, i) => x !== expected[i]).length));
  }
  const item = [{ script: 'AB!A!', schedule: 'held' }];
  assert.notEqual(apply(a, item)[0], apply(b, item)[0]);
  assert.equal(apply(a, item)[0].at(-1), apply(b, item)[0].at(-1));
});

test('Renaming preserves aliasing and multiplicities only under the selected observations', () => {
  const m = specification(),
    rich = [['A', 'B', 'C'], ['D']];
  assert.equal(pattern('CBCBD!', weak).value, 'ABABC!');
  assert.equal(pattern('CBCBD!', rich).value, 'ABABD!');
  assert.notEqual(pattern('AA!', weak).value, pattern('AB!', weak).value);
  for (const [classes, total, size] of [
    [weak, 24, 910],
    [rich, 6, 2728],
  ]) {
    assert.equal(automorphisms(m, classes).length, total);
    const items = representatives(5, classes);
    assert.equal(items.length, size);
    assert.equal(
      items.reduce((n, x) => n + x.weight, 0),
      suite(5).length,
    );
  }
  m.table.get('wait.D/!').out = '.';
  assert.equal(automorphisms(m).length, 6);
});
