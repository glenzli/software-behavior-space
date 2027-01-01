import assert from 'node:assert/strict';
import { isDeepStrictEqual as same } from 'node:util';
import { nodes, words, levels } from './cases.mjs';
import { blocked, keyFor } from './challenge.mjs';

export const raw = (f) => JSON.stringify([f.cp, f.task]);
const deps = {
  A: 'search',
  B: 'search',
  C: 'search',
  D: 'search',
  X: 'clearSessionResults',
  L: 'setRelevanceFilter',
  T: 'retranslateUi',
};
export function dependencies(op, before) {
  if (op === 'P' && before.task.returned) return ['finishSearch', 'search'];
  if (op === 'F' && before.task.running) return ['search'];
  return deps[op] ? [deps[op]] : [];
}

export function anchor(parent, frames, guard) {
  let start = parent;
  while (start !== 0 && blocked(frames[start], guard)) start = nodes[start].parent;
  return start;
}

function reason(id, old, meta, frames, views) {
  if (!old) return 'build';
  const { op, parent } = nodes[id];
  const before = frames[parent],
    prior = old.frames[parent];
  const methods = dependencies(op, prior);
  if (methods.some((k) => old.meta.methods[k] !== meta.methods[k])) return 'source';
  if (raw(before) !== raw(prior) || !same(before.ui, prior.ui)) return 'input';
  const after = old.frames[id];
  if (Object.keys(after.cp).some((k) => !Object.hasOwn(meta.schema.fields, k))) return 'schema';
  if (old.meta.projection !== meta.projection && !views.has(raw(after))) return 'projection';
  return null;
}

// Every paid job starts at a *current-version* safe ancestor. Never transfer
// tasks, never relabel the whole prefix as tested after restoring one state.
export function update(meta, model, old, run) {
  const initial = run([{ ops: '' }])[0][0];
  const frames = [initial],
    proof = [{ kind: 'initial' }],
    views = new Map([[raw(initial), initial.ui]]);
  const memo = new Map(),
    paid = [];
  for (const level of levels) {
    const open = new Map(),
      pending = [];
    for (const id of level) {
      const { op, parent } = nodes[id],
        pre = frames[parent];
      const key = JSON.stringify([pre.cp, keyFor(pre, model.selected), blocked(pre, model.rule), op]);
      if (memo.has(key)) {
        const rep = memo.get(key);
        frames[id] = frames[rep];
        proof[id] = { kind: 'shared', rep };
        continue;
      }
      const kind = reason(id, old, meta, frames, views);
      if (!kind) {
        const prior = old.frames[id];
        frames[id] = { ...prior, ui: views.get(raw(prior)) ?? prior.ui };
        proof[id] = { kind: 'inherited' };
        memo.set(key, id);
        continue;
      }
      const start = anchor(parent, frames, model.rule);
      const job = { ops: words[id].slice(words[start].length), base: frames[start].cp };
      if (!open.has(key)) open.set(key, []);
      open.get(key).push({ id, kind, start, job });
    }
    for (const [key, group] of open) {
      group.sort((a, b) => a.job.ops.length - b.job.ops.length);
      const [rep, ...copies] = group;
      pending.push({ ...rep, key, copies });
    }
    const outputs = run(pending.map((p) => p.job));
    assert.equal(outputs.length, pending.length);
    for (const [k, { id, start, job, kind, key, copies }] of pending.entries()) {
      const result = outputs[k];
      assert.equal(result.length, job.ops.length + 1);
      const input = result[0];
      assert.equal(raw(input), raw(frames[start]), 'lost a live task on restore ' + words[start]);
      assert.deepEqual(input.ui, frames[start].ui, 'visible state not restorable');
      let parent = nodes[id].parent;
      for (let j = result.length - 2; j > 0; j--) {
        assert.deepEqual(result[j], frames[parent], 'replayed prefix diverged ' + words[parent]);
        parent = nodes[parent].parent;
      }
      assert.equal(parent, start);
      const observed = result.at(-1),
        state = raw(observed);
      if (views.has(state)) assert.deepEqual(views.get(state), observed.ui, 'non-deterministic projection');
      views.set(state, observed.ui);
      frames[id] = observed;
      proof[id] = { kind, start };
      paid.push(id);
      memo.set(key, id);
      for (const copy of copies) {
        frames[copy.id] = observed;
        proof[copy.id] = { kind: 'shared', rep: id };
      }
    }
  }
  return { frames, proof, paid, meta };
}

export function costs(graph) {
  const counts = {
    queries: 0,
    actions: 0,
    fromRoot: 0,
    immediate: 0,
    earlier: 0,
    reset: 0,
    inherited: 0,
    shared: 0,
    source: 0,
    input: 0,
    schema: 0,
    projection: 0,
    build: 0,
  };
  for (let id = 1; id < nodes.length; id++) {
    const { kind, start } = graph.proof[id];
    counts[kind]++;
    if (start === undefined) continue;
    counts.queries++;
    counts.fromRoot += words[id].length;
    counts.actions += words[id].length - words[start].length;
    if (!start) counts.reset++;
    else if (nodes[id].parent === start) counts.immediate++;
    else counts.earlier++;
  }
  return counts;
}
