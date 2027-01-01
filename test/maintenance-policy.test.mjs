import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coarsestPolicyPartition, matchPolicy } from '../src/maintenance/policy.mjs';

const history = (id, allow, observation = { coarse: 'same' }) => ({ id, allow, observation, evidence: ['native-' + id] });
const query = (lower, upper = null) => ({
  format: 'sbs.policy/1', scope: 'test', lower, upper, upperBasis: ['cover-proof'],
});

test('the full overlap is computed across the fiber, not only between pairs', () => {
  const triangle = [history('a', ['1', '2']), history('b', ['2', '3']), history('c', ['1', '3'])];
  for (let i = 0; i < triangle.length; i++) {
    const pair = triangle.filter((_, j) => i !== j);
    assert.equal(matchPolicy(query(pair, pair)).verdict, 'policy-feasible');
  }
  const result = matchPolicy(query(triangle));
  assert.equal(result.verdict, 'policy-impossible');
  assert.equal(result.counterexamples[0].witness.length, 3);
});

test('open or empty history cannot support feasibility, and an impossible upper history can remain unknown', () => {
  const lower = [history('a', ['sweep'])];
  const unsafe = history('b', ['hold']);
  assert.equal(matchPolicy(query(lower)).verdict, 'unknown');
  assert.equal(matchPolicy(query(lower, [...lower, unsafe])).verdict, 'unknown');
  assert.equal(matchPolicy(query([], [])).verdict, 'no-available-history');
  assert.equal(matchPolicy(query([], lower)).verdict, 'unknown');
  assert.equal(matchPolicy(query(lower, [{ ...lower[0], allow: ['hold'] }])).verdict, 'refused');
  assert.equal(matchPolicy({ ...query(lower, lower), upperBasis: [] }).verdict, 'refused');
});

test('a refined observation splits the policy conflict on the finite sample', () => {
  const coarse = [history('a', ['allow']), history('b', ['refuse'])];
  assert.equal(matchPolicy(query(coarse, coarse)).verdict, 'policy-impossible');
  const fine = coarse.map((item, i) => ({ ...item, observation: { ...item.observation, valid: i === 0 } }));
  const result = matchPolicy(query(fine, fine));
  assert.equal(result.verdict, 'policy-feasible');
  assert.deepEqual(result.strategy.map(({ action }) => action), ['allow', 'refuse']);
});

test('nontransitive pairwise compatibility can prevent a coarsest feasible partition', () => {
  const chain = [history('a', ['A']), history('b', ['A', 'B']), history('c', ['B'])];
  const result = coarsestPolicyPartition(chain);
  assert.equal(result.verdict, 'no-coarsest-feasible-partition');
  assert.deepEqual(result.components[0].histories, ['a', 'b', 'c']);
  assert.deepEqual(result.components[0].conflict.map(({ id }) => id), ['a', 'c']);
  const finite = coarsestPolicyPartition([history('1', ['A']), history('2', ['A', 'B']), history('3', ['C'])]);
  assert.equal(finite.verdict, 'coarsest-feasible-partition');
  assert.deepEqual(finite.components.map(({ common }) => common), [['A'], ['C']]);
});
