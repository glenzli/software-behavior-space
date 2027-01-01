import assert from 'node:assert/strict';
import { erase, prepareRefresh } from '../../src/behavior/erasure.mjs';
import { storeAction, trace } from './actions.mjs';
import { storeGraph } from './store-model.mjs';
import { storeKeys } from './domains.mjs';
import { hash } from './native.mjs';
import { distinguish, localEffect } from '../../src/behavior/difference.mjs';

export const schema = {
  fields: {
    '@pending_photo_open_': 'option',
    '@pending_version_save_name_': 'option',
    '@pending_version_load_commit_id_': 'option',
    '@autosave_snapshot_revision_': 'scalar',
    '@autosave_requested_': 'bit',
    '@close_after_autosave_': 'bit',
    '@close_photo_after_autosave_': 'bit',
  },
  actions: Object.fromEntries(
    [...storeKeys].filter((k) => !'osl'.includes(k)).map((k) => [k, storeAction(k)[0]]),
  ),
  observe: 'hasDeferredCompletionAction',
};
export function findSplit(ir) {
  const refusal = erase(ir, schema);
  assert.equal(refusal.kind, 'unknown');
  const { method, literal } = refusal.problem;
  const ops = Object.keys(schema.actions).filter((k) => schema.actions[k] === method);
  assert.equal(ops.length, 1);
  assert.match(literal, /^(0|[1-9][0-9]*)$/);
  return { refusal, split: { op: ops[0], literal } };
}

export function checkUpdate(old, changed) {
  const advance = prepareRefresh(old, schema);
  const { result, first, work, split, changed: invalidated } = advance(changed);
  assert.equal(result.kind, 'computed');
  assert.deepEqual(first.result, erase(changed, schema));
  assert.deepEqual(result, erase(changed, schema, split));
  const total = result.graph.rows.length * (Object.keys(schema.actions).length + 1);
  assert.equal(total, work.reused + work.evaluated);
  return { invalidated, split, attempt: first.work, work, total };
}
function report({ kind, graph, quotient: q }) {
  assert.equal(kind, 'computed');
  return {
    kind,
    shapes: graph.rows.length,
    classes: q.rows.length,
    edges: graph.rows.reduce((n, r) => n + Object.keys(r.edges).length, 0),
    fingerprint: hash(JSON.stringify(q.rows)),
  };
}
export function crosscheck(ir, base) {
  const graph = storeGraph(ir);
  const ids = new Map(base.graph.states.map((s, id) => [JSON.stringify(s), id]));
  const projection = graph.states.map((s) =>
    ids.get(
      JSON.stringify(
        Object.fromEntries(
          Object.entries(schema.fields).map(([k, t]) => [k, t === 'bit' ? s[k] : s[k] !== null]),
        ),
      ),
    ),
  );
  assert.equal(new Set(projection).size, ids.size);
  assert.equal(projection[graph.initial], base.graph.initial);
  for (const [i, r] of graph.rows.entries()) {
    const reduced = base.graph.rows[projection[i]];
    assert.equal(reduced.value, r.value.deferred);
    for (const k of storeKeys) {
      const a = r.edges[k],
        b = reduced.edges['osl'.includes(k) ? k.toUpperCase() : k];
      if (!a) assert.equal(b, undefined);
      else assert.equal(projection[a.to], b.to);
    }
  }
  return graph.rows.length * storeKeys.length;
}

export function challenges(ir, changed) {
  const { split } = findSplit(changed);
  const base = erase(ir, schema, split).graph,
    altered = erase(changed, schema, split).graph;
  const { suffixes } = localEffect(base, altered, split.op + '=');
  const queue = [base.initial],
    paths = new Map([[base.initial, '']]);
  for (const i of queue)
    for (const [op, edge] of Object.entries(base.rows[i].edges)) {
      if (op.length !== 1 || paths.has(edge.to)) continue;
      paths.set(edge.to, paths.get(i) + op);
      queue.push(edge.to);
    }
  assert.equal(paths.size, base.rows.length);
  return suffixes.map((trail, i) => {
    const suffix = (trail ?? []).join('');
    // Only one changed call. All other actions have the original semantics.
    assert.ok(!suffix.includes('='));
    return { word: paths.get(i) + 'Z' + suffix, distance: trail?.length ?? null };
  });
}

export function parameterStudy(ir, records, trial) {
  const base = erase(ir, schema);
  assert.equal(base.kind, 'computed');
  const { refusal, split } = findSplit(trial.ir);
  const repaired = erase(trial.ir, schema, split);
  assert.equal(repaired.kind, 'computed');
  const before = erase(ir, schema, split);
  assert.equal(before.kind, 'computed');
  const old = records.map(([, line]) => line);
  assert.equal(trial.baseline, hash(JSON.stringify(old)));
  assert.equal(records.length, trial.count);
  for (const [w, line] of records) assert.equal(trace(trial.ir, 'store', w), line);
  assert.equal(trial.revision, split.literal);
  for (const [k, { word, revision, original, changed }] of Object.entries(trial.probes)) {
    assert.equal(trace(ir, 'store', word, undefined, revision), original, k);
    assert.equal(trace(trial.ir, 'store', word, undefined, revision), changed, k);
  }
  const { hit, miss, reset } = trial.probes;
  assert.equal(hit.revision, split.literal);
  assert.equal(hit.word, 'Z');
  assert.equal(miss.word, 'Z');
  assert.notEqual(miss.revision, split.literal);
  assert.equal(reset.word, '0');
  assert.equal(miss.original, miss.changed);
  assert.equal(reset.original, reset.changed);
  assert.notEqual(hit.original, hit.changed);
  const next = (g, k) => g.graph.rows[g.graph.rows[g.graph.initial].edges[k].to].value;
  assert.equal(next(repaired, split.op + '='), true);
  assert.equal(next(repaired, split.op), false);
  assert.equal(next(before, split.op + '='), false);
  const shortest = distinguish(before.graph, repaired.graph);
  assert.deepEqual(shortest, [split.op + '=']);
  const effect = localEffect(before.graph, repaired.graph, shortest[0]);
  const rest = localEffect(before.graph, repaired.graph, split.op);
  assert.deepEqual(rest.eventual, []);
  const words = challenges(ir, trial.ir);
  assert.equal(words.length, trial.witnesses.length);
  for (const [i, { word, distance }] of words.entries()) {
    const { original, changed } = trial.witnesses[i];
    assert.equal(word, trial.witnesses[i].word);
    assert.equal(original, trace(ir, 'store', word, undefined, split.literal));
    assert.equal(changed, trace(trial.ir, 'store', word, undefined, split.literal));
    const flags = (s) =>
      s
        .split(';')
        .slice(0, -1)
        .map((frame) => frame.split(':')[1].at(-1));
    const x = flags(original),
      y = flags(changed);
    assert.equal(
      x.findIndex((v, j) => v !== y[j]),
      distance === null ? -1 : word.indexOf('Z') + distance,
    );
  }
  return {
    base: report(base),
    checked: crosscheck(ir, base),
    unchanged: records.length,
    refusal,
    split,
    shortest,
    effect,
    repaired: report(repaired),
    control: report(before),
    probes: trial.probes,
    nativeWords: words.length,
    example: trial.witnesses[words.findIndex((x) => x.distance === effect.longest.suffix.length)],
  };
}
