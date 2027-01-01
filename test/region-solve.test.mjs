import assert from 'node:assert/strict';
import test from 'node:test';
import { check, replay, solve } from '../src/region/solve.mjs';
import { planProbes } from '../src/region/probes.mjs';

const pass = (action, to) => ({ action, to, kind: 'pass' });
const bad = action => ({ action, kind: 'bad' });
const explicitUnknown = action => ({ action, kind: 'unknown', reason: 'external-capability' });
const read = (horizon, observe = [], costs) => ({ horizon, observe, ...(costs && { costs }) });

function paths() {
  return { identity: 'finite-test', actions: ['go', 'ask'], states: [
    { id: 's', fields: { lane: 'safe' }, edges: [pass('go', 's'), pass('ask', 's')] },
    { id: 'r', fields: { lane: 'before' }, edges: [pass('go', 'b')] },
    { id: 'b', fields: { lane: 'end' }, edges: [bad('go'), explicitUnknown('ask')] },
    { id: 'u', fields: { lane: 'missing' }, edges: [pass('go', 'u')] },
  ] };
}

function twoReads(costs) {
  const states = [];
  for (const x of [false, true]) {
    for (const y of [false, true]) {
      const id = `${Number(x)}${Number(y)}`;
      states.push({ id, fields: { x, y, secondX: x }, edges: [x || y ? pass('step', id) : bad('step')] });
    }
  }
  return [{ identity: 'minimum-reads', states, actions: ['step'] }, read(1, ['x'], costs)];
}

test('shortest bad and unknown witnesses traverse only pass edges before their final action', () => {
  const graph = paths();
  const now = solve(graph, read(1));
  const later = solve(graph, read(2));
  assert(check(graph, read(1), now));
  assert(check(graph, read(2), later));
  assert.deepEqual(now.distances.map(row => [row.id, row.bad, row.unknown, row.verdict]), [
    ['s', null, null, 'safe'], ['r', 2, 1, 'unknown'], ['b', 1, 1, 'bad'], ['u', null, 1, 'unknown'],
  ]);
  assert.equal(later.distances[1].verdict, 'bad');
  assert.equal(later.counts.missing, 2);
  assert.deepEqual(replay(graph, later, 'r', 'bad'), ['go', 'go']);
  assert.deepEqual(replay(graph, later, 'r', 'unknown'), ['ask']);
  assert.equal(replay(graph, later, 'u', 'bad'), null);
  assert.equal(later.blocks[0].verdict, 'mixed');
  assert.deepEqual(later.blocks[0].witnesses, { safe: 's', bad: 'r', unknown: 'u' });
  assert.deepEqual(later.coverage, { safe: 0, bad: 0, mixed: 4, unknown: 0 });
});

test('all minimal global reads and all widest local conditions are different questions', () => {
  const [graph, query] = twoReads({ x: 1, y: 2, secondX: 1 });
  const cert = solve(graph, query);
  assert(check(graph, query, cert));
  assert.deepEqual(cert.projections.minimal.map(row => row.fields), [['secondX', 'y'], ['x', 'y']]);
  assert.equal(cert.projections.minimumCost, 3);
  assert.equal(cert.projections.leastCost.length, 2);
  assert.deepEqual(cert.local.conditions.map(row => row.terms), [[['secondX', true]], [['x', true]], [['y', true]]]);
  assert(cert.local.conditions.every(row => row.covered === 2 && row.deletions[0].id === '00'));
  assert.deepEqual(cert.local.conditions.map(row => row.cost), [1, 1, 2]);
  assert.equal(cert.local.covered, 3);
  assert.deepEqual(cert.coverage, { safe: 2, bad: 0, mixed: 2, unknown: 0 });
  const [sameGraph, updated] = twoReads({ x: 4, y: 2, secondX: 1 });
  assert.deepEqual(solve(sameGraph, updated).projections.leastCost, [{ fields: ['secondX', 'y'], cost: 3 }]);
});

test('a failure to classify the whole graph can leave a useful local safe region', () => {
  const graph = { identity: 'indistinguishable', actions: ['go'], states: [
    { id: 'a', fields: { lane: 'left' }, edges: [] },
    { id: 'b', fields: { lane: 'left' }, edges: [pass('go', 'b')] },
    { id: 'c', fields: { lane: 'right' }, edges: [pass('go', 'c')] },
  ] };
  const query = read(1, ['lane']);
  const cert = solve(graph, query);
  assert(check(graph, query, cert));
  assert.equal(cert.projections.status, 'impossible');
  assert.equal(cert.projections.minimumCost, null);
  assert.deepEqual(cert.projections.collision, { left: { id: 'b', verdict: 'safe' }, right: { id: 'a', verdict: 'unknown' } });
  assert.deepEqual(cert.local, { covered: 1, conditions: [{ terms: [['lane', 'right']], covered: 1, cost: 1,
    deletions: [{ field: 'lane', id: 'a', verdict: 'unknown' }] }] });
  const startsOnly = solve(graph, read(0));
  assert(check(graph, read(0), startsOnly));
  assert.deepEqual(startsOnly.local.conditions, [{ terms: [], covered: 3, cost: 0, deletions: [] }]);
});

test('independent validation rejects unbound and incomplete certificates and wrong deletion witnesses', () => {
  const graph = paths();
  const query = read(2);
  const cert = solve(graph, query);
  assert.throws(() => check(graph, read(1), cert), /问题绑定/);
  assert.throws(() => check({ ...graph, identity: 'other' }, query, cert), /细图绑定/);
  const forged = structuredClone(cert);
  forged.distances[1].bad = 1;
  assert.throws(() => check(graph, query, forged), /最短路递推/);
  const wrongFirst = structuredClone(cert);
  wrongFirst.distances[1].badFirst = 'ask';
  assert.throws(() => replay(graph, wrongFirst, 'r', 'bad'), /不能重放/);
  assert.throws(() => check(graph, query, wrongFirst), /首动作/);
  const [boolGraph, boolQuery] = twoReads();
  const omitted = solve(boolGraph, boolQuery);
  omitted.local.conditions.pop();
  assert.throws(() => check(boolGraph, boolQuery, omitted), /遗漏极小局部条件/);
  const removed = solve(boolGraph, boolQuery);
  removed.projections.minimal.pop();
  assert.throws(() => check(boolGraph, boolQuery, removed), /遗漏极小投影/);
  const deleted = solve(boolGraph, boolQuery);
  deleted.local.conditions[0].deletions[0].id = '11';
  assert.throws(() => check(boolGraph, boolQuery, deleted), /删除见证/);
});

function exhaust(graph, start, horizon) {
  const targets = new Set();
  function walk(id, remaining) {
    if (remaining === 0) return;
    const { edges } = graph.states.find(state => state.id === id);
    for (const action of graph.actions) {
      const edge = edges.find(row => row.action === action);
      if (edge?.kind === 'pass') walk(edge.to, remaining - 1);
      else targets.add(edge?.kind ?? 'unknown');
    }
  }
  walk(start, horizon);
  return targets.has('bad') ? 'bad' : targets.has('unknown') ? 'unknown' : 'safe';
}

test('small graph word enumeration agrees point by point through four steps', () => {
  for (let pattern = 0; pattern < 13; pattern++) {
    const states = ['p', 'q', 'r'].map((id, index, all) => {
      const edges = ['w', 'x'].flatMap((action, offset) => {
        const code = ((pattern + 1) * (index + 2) + offset * 11) % 7;
        if (code === 0) return [];
        if (code === 1) return [bad(action)];
        if (code === 2) return [explicitUnknown(action)];
        return [pass(action, all[(index + code) % all.length])];
      });
      return { id, fields: { position: index, middle: index === 1 }, edges };
    });
    const graph = { identity: 'finite-words-' + pattern, actions: ['w', 'x'], states };
    for (let horizon = 0; horizon <= 4; horizon++) {
      const query = read(horizon, ['middle']);
      const cert = solve(graph, query);
      assert(check(graph, query, cert));
      for (const row of cert.distances) assert.equal(row.verdict, exhaust(graph, row.id, horizon));
    }
  }
});

test('probe pairs keep the deepest shortest bad word and exclude unknown paths', () => {
  const graph = paths();
  const query = read(2);
  const cert = solve(graph, query);
  const plan = planProbes(graph, cert, 4, query);
  assert.deepEqual(plan.probes.map(({ id, word }) => ({ id, word })), [{ id: 's', word: ['go', 'go'] }, { id: 'r', word: ['go', 'go'] }]);
  assert.equal(plan.unresolved.unknown.starts, 3);
  assert(plan.unresolved.unknown.examples.some(gap => gap.at === 'r' && gap.missing && gap.word[0] === 'ask'));
  assert.deepEqual(plan.unresolved.contrasts, { total: 1, untested: 0 });
  assert.equal(planProbes(graph, cert, 1).unresolved.contrasts.untested, 1);
  assert.equal(planProbes(graph, cert, 0).probes.length, 0);
  assert.throws(() => planProbes(graph, cert, 0, read(1)), /问题绑定/);
  const damaged = structuredClone(cert);
  damaged.counts.bad = 0;
  assert.throws(() => planProbes(graph, damaged, 0), /起点计数/);
  assert.throws(() => planProbes(graph, cert, 21), /探针预算/);
});

test('legal one-step probes cover a safe region, and a zero horizon emits no words', () => {
  const graph = { identity: 'one-known', actions: ['go'], states: [{ id: 's', fields: {}, edges: [pass('go', 's')] }] };
  const one = planProbes(graph, solve(graph, read(1)), 2);
  assert.deepEqual(one.probes.map(row => row.word), [['go']]);
  assert.equal(one.unresolved.localConditions.uncovered, 0);
  assert.deepEqual(planProbes(graph, solve(graph, read(0)), 2).probes, []);
});

test('nine-boolean input and the largest requested finite row count are exact', () => {
  const states = Array.from({ length: 512 }, (_, mask) => {
    const id = String(mask);
    const fields = Object.fromEntries(Array.from({ length: 9 }, (_, index) => ['b' + index, Boolean(mask & (1 << index))]));
    const passes = Object.values(fields).filter(Boolean).length % 2 === 0;
    return { id, fields, edges: [passes ? pass('check', id) : bad('check')] };
  });
  const boolean = { identity: 'boolean-parity', actions: ['check'], states };
  const cert = solve(boolean, read(1));
  assert(check(boolean, read(1), cert));
  assert.equal(cert.local.conditions.length, 256);
  assert.equal(cert.local.covered, 256);
  assert.deepEqual(cert.projections.leastCost.map(entry => entry.fields.length), [9]);

  const actions = ['a', 'b', 'c', 'd'];
  const large = { identity: 'finite-count', actions, states: Array.from({ length: 1275 }, (_, i) => {
    const id = String(i);
    return { id, fields: { i, n: Math.floor(i / 50), a: i > 0, b: i > 1, c: i > 2, d: i > 3 },
      edges: actions.map(action => i === 1274 && action === 'a' ? bad(action) : pass(action, String(Math.min(i + 1, 1274)))) };
  }) };
  const result = solve(large, read(100));
  assert(check(large, read(100), result));
  assert.equal(result.distances[0].bad, 1275);
  assert.deepEqual([result.counts.bad, result.counts.safe], [100, 1175]);
});

test('invalid descriptions and over-budget subset searches refuse before making a claim', () => {
  const invalid = paths();
  invalid.states[0].edges[0].to = 'absent';
  assert.throws(() => solve(invalid, read(2)), /登记细态/);
  assert.throws(() => solve(paths(), read(2, ['unregistered'])), /字段未知/);
  assert.throws(() => solve(paths(), read(101)), /检查步数/);
  assert.throws(() => solve(paths(), read(2, [], { lane: -1 })), /读取成本/);
  const fields = Object.fromEntries(Array.from({ length: 12 }, (_, i) => ['field' + i, false]));
  const over = { identity: 'over', actions: ['go'], states: Array.from({ length: 257 }, (_, i) => ({ id: String(i), fields, edges: [] })) };
  assert.throws(() => solve(over, read(1)), /搜索预算/);
});
