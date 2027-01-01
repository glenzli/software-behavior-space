import assert from 'node:assert/strict';
import test from 'node:test';
import { verify } from '../../src/commitment/check.mjs';

const block = (members, certain, possible = certain) => ({ members, certain, possible: [...possible] });

function parity() {
  const problem = {
    sensors: ['parity', 'left bit', 'right bit'], actions: ['even', 'odd'],
    rows: [
      { id: '00', read: [false, false, false], verdict: ['YES', 'NO'] },
      { id: '01', read: [true, false, true], verdict: ['NO', 'YES'] },
      { id: '10', read: [true, true, false], verdict: ['NO', 'YES'] },
      { id: '11', read: [false, true, true], verdict: ['YES', 'NO'] },
    ],
  };
  const singles = () => [block([0], [0]), block([1], [1]), block([2], [1]), block([3], [0])];
  const certificate = { profiles: [
    { mask: 0, status: 'UNSAT', blocks: [block([0, 1, 2, 3], [])] },
    { mask: 1, status: 'SAT', blocks: [block([0, 3], [0]), block([1, 2], [1])] },
    { mask: 2, status: 'UNSAT', blocks: [block([0, 1], []), block([2, 3], [])] },
    { mask: 3, status: 'SAT', blocks: singles() },
    { mask: 4, status: 'UNSAT', blocks: [block([0, 2], []), block([1, 3], [])] },
    { mask: 5, status: 'SAT', blocks: singles() },
    { mask: 6, status: 'SAT', blocks: singles() },
    { mask: 7, status: 'SAT', blocks: singles() },
  ], minimal: [1, 6] };
  return { problem, certificate };
}

test('inclusion-minimal feasible masks can have different cardinalities', () => {
  const { problem, certificate } = parity();
  assert.equal(verify(problem, certificate), true);
  for (const minimal of [[1], [1, 3, 6], [6, 1], [true, 6], [1, 6, 6]]) {
    assert.throws(() => verify(problem, { ...certificate, minimal }), /inclusion-minimal/);
  }
});

test('three possible-action sets can intersect pairwise without a common action', () => {
  const problem = { sensors: [], actions: ['a', 'b', 'c'], rows: [
    { id: 'ab', read: [], verdict: ['YES', 'YES', 'NO'] },
    { id: 'bc', read: [], verdict: ['NO', 'YES', 'YES'] },
    { id: 'ac', read: [], verdict: ['YES', 'NO', 'YES'] },
  ] };
  for (let left = 0; left < problem.rows.length; left++) {
    for (const right of problem.rows.slice(left + 1)) {
      assert(problem.rows[left].verdict.some((value, action) => value === 'YES' && right.verdict[action] === 'YES'));
    }
  }
  const certificate = { profiles: [{ mask: 0, status: 'UNSAT', blocks: [block([0, 1, 2], [])] }], minimal: [] };
  assert.equal(verify(problem, certificate), true);
  const forged = structuredClone(certificate);
  forged.profiles[0].blocks[0].possible = [0];
  forged.profiles[0].status = 'UNKNOWN';
  assert.throws(() => verify(problem, forged), /blocks differ/);
});

test('unknown verdicts support possibility without certainty', () => {
  const problem = { sensors: ['side'], actions: ['a', 'b', 'c'], rows: [
    { id: 'first', read: [false], verdict: ['YES', 'NO', 'UNKNOWN'] },
    { id: 'second', read: [true], verdict: ['UNKNOWN', 'YES', 'UNKNOWN'] },
  ] };
  const certificate = { profiles: [
    { mask: 0, status: 'UNKNOWN', blocks: [block([0, 1], [], [0, 2])] },
    { mask: 1, status: 'SAT', blocks: [block([0], [0], [0, 2]), block([1], [1], [0, 1, 2])] },
  ], minimal: [1] };
  assert.equal(verify(problem, certificate), true);
  const wrong = structuredClone(certificate);
  wrong.profiles[0].status = 'UNSAT';
  assert.throws(() => verify(problem, wrong), /status differs/);
  wrong.profiles[0].status = 'UNKNOWN';
  wrong.profiles[0].blocks[0].certain.push(0);
  assert.throws(() => verify(problem, wrong), /blocks differ/);
});

test('rejects missing, reordered, duplicated, and non-exact proof data', () => {
  const { problem, certificate } = parity();
  assert.throws(() => verify(problem, { ...certificate, profiles: certificate.profiles.slice(1) }), /coverage differs/);
  for (const [change, error] of [
    [proof => { proof.profiles[0].mask = false; }, /mask order/],
    [proof => { proof.profiles[1].blocks.reverse(); }, /blocks differ/],
    [proof => { proof.profiles[1].blocks[0].members.reverse(); }, /blocks differ/],
    [proof => { proof.profiles[1].blocks[0].members.push(3); }, /blocks differ/],
    [proof => { proof.profiles[1].blocks[0].possible = [false]; }, /blocks differ/],
    [proof => { proof.profiles[1].blocks[0].extra = true; }, /blocks differ/],
    [proof => { proof.profiles[1].extra = true; }, /profile fields/],
  ]) {
    const altered = structuredClone(certificate);
    change(altered);
    assert.throws(() => verify(problem, altered), error);
  }
});

test('rejects malformed or ambiguous input before checking the proof', () => {
  const { problem, certificate } = parity();
  for (const [change, error] of [
    [input => { input.sensors[1] = input.sensors[0]; }, /repeated sensor/],
    [input => { input.actions[1] = input.actions[0]; }, /repeated action/],
    [input => { input.rows[1].id = input.rows[0].id; }, /repeated row ID/],
    [input => { input.rows[0].read[0] = 0; }, /must be boolean/],
    [input => { input.rows[0].verdict[0] = true; }, /unsupported action verdict/],
    [input => { input.rows[0].verdict.pop(); }, /verdict count/],
    [input => { input.extra = true; }, /problem fields/],
  ]) {
    const altered = structuredClone(problem);
    change(altered);
    assert.throws(() => verify(altered, certificate), error);
  }
});
