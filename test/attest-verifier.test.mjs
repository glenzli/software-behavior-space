import assert from 'node:assert/strict';
import test from 'node:test';
import { createVerifier } from '../src/attest/index.mjs';
import { check } from '../src/region/check.mjs';
import { solve } from '../src/region/solve.mjs';
import { jsonDigest } from '../src/transfer/challenge.mjs';

const query = horizon => ({ horizon, observe: ['flag'] });
const scopeNames = ['source', 'requirement', 'observations', 'assumptions', 'domain'];
const scope = (change = {}) => ({ ...Object.fromEntries(scopeNames.map((name, index) => [name, String(index).repeat(64)])), ...change });
const pass = (action, to) => ({ kind: 'pass', action, to });
const exit = (action, kind) => ({ kind, action });
const state = (id, edges, flag = true) => ({ id, edges, fields: { flag } });
const fixture = (states, actions = ['go']) => ({ identity: 'attest-unit', states, actions });

function verifyWithCold(verify, graph, spec, anchors = scope(), certificate = solve(graph, spec)) {
  assert(check(graph, spec, certificate));
  const result = verify(graph, spec, certificate, anchors);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
  return result;
}

test('first authority comes from an independent full check; subsequent identical facts rebind current scope', () => {
  const graph = fixture([state('a', [pass('go', 'b')]), state('b', [exit('go', 'bad')], false)]);
  const verify = createVerifier();
  const first = verifyWithCold(verify, graph, query(1));
  assert.equal(first.mode, 'full');
  assert.equal(first.reason, 'initial');
  assert.deepEqual(first.binding.changed, scopeNames);
  assert.deepEqual(first.projection, { reused: false, masksChecked: 2 });
  assert.deepEqual(first.distances.bad, { checked: 2, reused: 0, rebound: 0 });
  graph.identity = 'new-source-same-finite-model';
  const sameFacts = verifyWithCold(verify, graph, query(1), scope({ source: 'a'.repeat(64), assumptions: 'b'.repeat(64) }));
  assert.equal(sameFacts.mode, 'incremental');
  assert.deepEqual(sameFacts.binding, { changed: ['source', 'assumptions'], graphChanged: true, queryChanged: false });
  assert.deepEqual(sameFacts.projection, { reused: true, masksChecked: 0 });
  assert.deepEqual(sameFacts.distances.bad, { checked: 0, reused: 2, rebound: 0 });
  assert.deepEqual(sameFacts.distances.unknown, { checked: 0, reused: 2, rebound: 0 });
});

test('unchanged distances and first actions still attach their proof to the new target', () => {
  const graph = fixture([state('a', [pass('go', 'left')]), state('left', [exit('go', 'bad')]), state('right', [exit('go', 'bad')])]);
  const verify = createVerifier();
  const spec = query(0);
  const initial = solve(graph, spec);
  verifyWithCold(verify, graph, spec, scope(), initial);
  graph.states[0].edges[0].to = 'right';
  const rebound = verifyWithCold(verify, graph, spec);
  assert.deepEqual(rebound.distances.bad, { checked: 1, reused: 2, rebound: 1 });
  assert.deepEqual(rebound.distances.unknown, { checked: 1, reused: 2, rebound: 1 });

  graph.states[1].edges[0] = pass('go', 'left');
  const oldTarget = verifyWithCold(verify, graph, spec);
  assert.deepEqual(oldTarget.distances.bad, { checked: 1, reused: 2, rebound: 0 });

  graph.states[2].edges[0] = pass('go', 'right');
  const valid = solve(graph, spec);
  const forged = structuredClone(valid);
  forged.distances[0].bad = initial.distances[0].bad;
  forged.distances[0].badFirst = initial.distances[0].badFirst;
  assert.throws(() => check(graph, spec, forged), /最短路递推/);
  assert.throws(() => verify(graph, spec, forged, scope()), /递推不成立 a\/bad/);
  const recovered = verifyWithCold(verify, graph, spec, scope(), valid);
  assert.equal(recovered.reason, 'recovery');
  assert.equal(recovered.mode, 'full');
});

test('a cycle cannot keep finite labels after its last bad exit is withdrawn', () => {
  const graph = fixture([
    state('a', [pass('go', 'b'), pass('branch', 'a')]),
    state('b', [pass('go', 'a'), exit('branch', 'bad')]),
  ], ['go', 'branch']);
  const spec = query(0);
  const verify = createVerifier();
  const initial = solve(graph, spec);
  verifyWithCold(verify, graph, spec, scope(), initial);
  graph.states[1].edges[1] = pass('branch', 'b');
  const valid = solve(graph, spec);
  const forged = { ...valid, distances: initial.distances };
  assert.throws(() => check(graph, spec, forged), /最短路递推/);
  assert.throws(() => verify(graph, spec, forged, scope()), /最短距离递推/);
  assert.equal(verifyWithCold(verify, graph, spec, scope(), valid).reason, 'recovery');
  graph.states[1].edges[1] = exit('branch', 'unknown');
  const opaque = verifyWithCold(verify, graph, spec);
  assert.equal(opaque.projection.reused, true);
  assert.equal(opaque.distances.unknown.checked, 2);
});

test('projection reuse requires all evidence, even when a malformed payload has the same JSON digest', () => {
  const graph = fixture([state('a', [pass('go', 'a')]), state('also', [pass('go', 'also')]), state('b', [exit('go', 'bad')], false)]);
  const spec = query(1);
  const verify = createVerifier();
  const base = solve(graph, spec);
  verifyWithCold(verify, graph, spec, scope(), base);
  const validAlternate = structuredClone(base);
  validAlternate.blocks.find(block => block.values.flag).witnesses.safe = 'also';
  const checked = verifyWithCold(verify, graph, spec, scope(), validAlternate);
  assert.equal(checked.reason, 'projection-proof');
  assert.deepEqual(checked.projection, { reused: false, masksChecked: 2 });
  assert.equal(verifyWithCold(verify, graph, spec, scope(), validAlternate).projection.reused, true);

  const altered = structuredClone(validAlternate);
  altered.blocks.find(block => !block.values.flag).safe = -0;
  assert.equal(jsonDigest(altered), jsonDigest(validAlternate));
  assert.throws(() => check(graph, spec, altered), /观察块分类计数/);
  assert.throws(() => verify(graph, spec, altered, scope()), /观察块分类计数/);

  verifyWithCold(verify, graph, spec, scope(), base);
  const incomplete = structuredClone(base);
  incomplete.local.conditions.pop();
  assert.throws(() => check(graph, spec, incomplete), /遗漏极小局部条件/);
  assert.throws(() => verify(graph, spec, incomplete, scope()), /遗漏极小局部条件/);
});

test('projection rechecks its full premises and ignores a horizon change with unchanged three-value results', () => {
  const graph = fixture([state('a', [pass('go', 'a')]), state('b', [exit('go', 'bad')], false)]);
  const verify = createVerifier();
  verifyWithCold(verify, graph, query(0));
  const firstStep = verifyWithCold(verify, graph, query(1));
  assert.equal(firstStep.reason, 'projection-input');
  const later = verifyWithCold(verify, graph, query(2));
  assert.equal(later.mode, 'incremental');
  assert.equal(later.binding.queryChanged, true);
  assert.equal(later.projection.masksChecked, 0);
  const prices = { ...query(2), costs: { flag: 3 } };
  assert.equal(verifyWithCold(verify, graph, prices).reason, 'projection-input');
  const raw = { ...prices, observe: [] };
  assert.equal(verifyWithCold(verify, graph, raw).reason, 'projection-input');
  graph.states[0].fields.flag = false;
  assert.equal(verifyWithCold(verify, graph, raw).reason, 'projection-input');
  graph.states.push(state('new', [pass('go', 'new')], false));
  assert.equal(verifyWithCold(verify, graph, raw).reason, 'projection-input');
  graph.states.splice(1, 1);
  assert.equal(verifyWithCold(verify, graph, raw).reason, 'projection-input');
});

test('local checking allows a different minimizing first action and checks unknown edges independently', () => {
  const graph = fixture([state('a', [exit('go', 'bad'), exit('later', 'bad'), exit('maybe', 'unknown')])], ['go', 'later', 'maybe']);
  const spec = query(1);
  const verify = createVerifier();
  const original = solve(graph, spec);
  verifyWithCold(verify, graph, spec, scope(), original);
  const alternate = structuredClone(original);
  alternate.distances[0].badFirst = 'later';
  const accepted = verifyWithCold(verify, graph, spec, scope(), alternate);
  assert.deepEqual(accepted.distances.bad, { checked: 1, reused: 0, rebound: 0 });
  assert.deepEqual(accepted.distances.unknown, { checked: 0, reused: 1, rebound: 0 });

  const wrongFirst = structuredClone(alternate);
  wrongFirst.distances[0].unknownFirst = 'go';
  assert.throws(() => check(graph, spec, wrongFirst), /见证首动作/);
  assert.throws(() => verify(graph, spec, wrongFirst, scope()), /首动作不能实现/);
  verifyWithCold(verify, graph, spec, scope(), alternate);
  graph.states[0].edges[2] = pass('maybe', 'a');
  const current = solve(graph, spec);
  const stale = structuredClone(current);
  stale.distances[0].unknown = 1;
  stale.distances[0].unknownFirst = 'maybe';
  assert.equal(stale.distances[0].verdict, 'bad');
  assert.throws(() => check(graph, spec, stale), /最短路递推/);
  assert.throws(() => verify(graph, spec, stale, scope()), /递推不成立 a\/unknown/);
});

test('caller mutation, stale bindings, and malformed scope do not survive into later attestations', () => {
  const graph = fixture([state('a', [pass('go', 'a')])]);
  const spec = query(1);
  const anchors = scope();
  const verify = createVerifier();
  const evidence = solve(graph, spec);
  const first = verifyWithCold(verify, graph, spec, anchors, evidence);
  first.binding.changed.splice(0);
  evidence.blocks[0].witnesses.safe = 'foreign';
  evidence.distances[0].id = 'foreign';
  anchors.source = 'q'.repeat(64);
  const independent = verifyWithCold(verify, graph, spec);
  assert.equal(independent.mode, 'incremental');
  assert.deepEqual(independent.binding.changed, []);
  const valid = solve(graph, spec);
  assert.throws(() => verify(graph, spec, valid, anchors), /外部证据锚无效 source/);
  assert.equal(verifyWithCold(verify, graph, spec).reason, 'recovery');
  graph.identity = 'different-finite-model-anchor';
  assert.throws(() => verify(graph, spec, valid, scope()), /细图绑定不同/);
  assert.equal(verifyWithCold(verify, graph, spec).reason, 'recovery');
  assert.throws(() => verify(graph, query(2), solve(graph, spec), scope()), /问题绑定不同/);
  assert.equal(verifyWithCold(verify, graph, spec).reason, 'recovery');
});

test('seeded graph edits and label mutations agree with the independent full checker', () => {
  let incremental = 0;
  let rejected = 0;
  for (let seed = 1; seed <= 12; seed++) {
    let random = seed;
    const next = limit => {
      random = (random * 48271) % 2147483647;
      return random % limit;
    };
    const graph = fixture(Array.from({ length: 5 }, (_, i) => state(String(i), [], Boolean(i % 2))), ['go', 'maybe']);
    const verify = createVerifier();
    for (let step = 0; step < 24; step++) {
      for (let edit = 0; edit < 1 + step % 3; edit++) {
        const row = graph.states[next(graph.states.length)];
        const action = graph.actions[next(graph.actions.length)];
        row.edges = row.edges.filter(edge => edge.action !== action);
        const kind = next(4);
        if (kind === 0) row.edges.push(pass(action, graph.states[next(graph.states.length)].id));
        else if (kind === 1) row.edges.push(exit(action, 'unknown'));
        else if (kind === 2) row.edges.push(exit(action, 'bad'));
      }
      if (step % 7 === 0) graph.states.reverse();
      if (step % 5 === 0) graph.actions.reverse();
      const spec = query(step % 6 === 0 ? next(3) : 0);
      const data = solve(graph, spec);
      const outcome = verifyWithCold(verify, graph, spec, scope(), data);
      incremental += Number(outcome.mode === 'incremental');
      if (step % 5 !== 1 || spec.horizon !== 0) continue;
      const wrong = structuredClone(data);
      const row = wrong.distances[next(wrong.distances.length)];
      const terminal = next(2) ? 'bad' : 'unknown';
      row[terminal] = row[terminal] === null ? 1 : null;
      row[terminal + 'First'] = row[terminal] === null ? null : graph.actions[0];
      assert.throws(() => check(graph, spec, wrong), /最短路递推/);
      assert.throws(() => verify(graph, spec, wrong, scope()), /最短距离递推/);
      rejected++;
    }
  }
  assert(incremental > 120);
  assert(rejected > 28);
});
