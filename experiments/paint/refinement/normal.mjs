import assert from 'node:assert/strict';
import { explore } from '../../../src/graph.mjs';
import { orderedCover } from '../../../src/sequences.mjs';
import { allPaths } from '../../../src/quotient.mjs';
import { bookmarks, counted, counters } from '../../../src/refinement/features.mjs';
import { conflict, learn, partition, predict } from '../../../src/refinement/learn.mjs';
import { actions } from '../model-report.mjs';

const alphabet = ['edit', 'toggle', 'undo', 'redo', 'start', 'ok'];
const roles = { push: 'edit', back: 'undo', forward: 'redo' };
const fields = ['layer', 'checked', 'dirty', 'undo', 'redo', 'pending'];
const vocabulary = counters(alphabet, 3);
const key = (path) => path.join(' ');

export function schedule(depth = 8) {
  const next = (s, p = {}) => ({ state: { ...s, ...p }, output: null });
  const graph = explore(
    {
      initial: { past: 0, future: 0, busy: false },
      enabled: (s) => [
        'edit',
        'toggle',
        ...(s.past ? ['undo'] : []),
        ...(s.future ? ['redo'] : []),
        s.busy ? 'ok' : 'start',
      ],
      rules: {
        edit: (s) => next(s, { past: s.past + 1, future: 0 }),
        toggle: (s) => next(s),
        undo: (s) => next(s, { past: s.past - 1, future: s.future + 1 }),
        redo: (s) => next(s, { past: s.past + 1, future: s.future - 1 }),
        start: (s) => next(s, { busy: true }),
        ok: (s) => next(s, { busy: false }),
      },
    },
    depth,
  );
  const triples = orderedCover(graph, 3);
  const completions = (paths) => {
    const m = new Map();
    for (const path of paths)
      for (let i = 1; i <= path.length; i++)
        if (path[i - 1] === 'ok') {
          const p = path.slice(0, i);
          m.set(key(p), p);
        }
    return m;
  };
  const seen = completions(triples.added);
  const tree = allPaths(graph);
  const pool = new Map(tree.map((p) => [key(p.slice(0, 6)), p.slice(0, 6)]));
  for (const p of triples.added) if (p.length > 6) pool.set(key(p), p);
  const rest = [...completions(tree).values()]
    .filter((p) => !seen.has(key(p)))
    .sort((a, b) => a.length - b.length);
  return {
    pool: [...pool.values()],
    feasible: triples.feasible,
    triples: triples.added,
    base: [...seen.values()],
    extra: rest.filter((p) => p.length <= 6),
    test: rest.filter((p) => p.length > 6),
  };
}

export async function observeSchedule(plan, replay) {
  const observations = {};
  for (const path of [...plan.triples, ...plan.extra, ...plan.test]) {
    const trace = await replay(path);
    assert.equal(trace.length, path.length);
    for (const [i, row] of trace.entries()) {
      const k = key(path.slice(0, i + 1));
      if (observations[k]) assert.deepEqual(observations[k], row, k);
      else observations[k] = row;
    }
  }
  return observations;
}

export function featuresFor(history, views, offsets = []) {
  return {
    ...bookmarks(history, views, alphabet, roles, fields, offsets),
    ...counted(history, vocabulary),
  };
}

export function normalRow(path, observations, offsets = []) {
  assert.equal(path.at(-1), 'ok');
  const history = path.slice(0, -1);
  const views = history.map((_, i) => observations[key(history.slice(0, i + 1))].view);
  const features = featuresFor(history, views, offsets);
  const { file, view } = observations[key(path)];
  return { path, state: views.at(-1), features, value: { ...file, dirty: view.dirty } };
}

const describe = (paths) => ({ paths: paths.length, actions: actions(paths) });
function compare(train, test, names) {
  const pair = conflict(test, names);
  return {
    names,
    training: partition(train, names),
    test: partition(test, names),
    prediction: predict(train, test, names),
    example: pair?.map(({ path, state, value }) => ({ path, state, value })) ?? null,
  };
}

export function analyzeNormal(plan, observations) {
  const make = (p) => normalRow(p, observations);
  const base = plan.base.map(make),
    train = [...base, ...plan.extra.map(make)];
  const names = Object.keys(train[0].features);
  const first = learn(base, names);
  const learned = learn(train, names);
  const byOutput = Object.fromEntries(
    ['layer', 'checked', 'dirty'].map((field) => [
      field,
      learn(
        train.map((r) => ({ ...r, value: r.value[field] })),
        names,
      ),
    ]),
  );
  const cases = {
    visible: [],
    counts: vocabulary.map((x) => x.name),
    snapshots: names.filter((n) => n.includes('@') && !n.startsWith('same-revision')),
    noRevision: names.filter((n) => !n.startsWith('same-revision')),
    learned: learned.selected,
  };
  // No label of the test fold has entered the feature selection.
  const test = plan.test.map(make);
  return {
    cost: {
      triples: describe(plan.triples),
      feasible: plan.feasible,
      base: base.length,
      extra: describe(plan.extra),
      test: describe(plan.test),
    },
    candidates: names.length,
    first,
    learned,
    byOutput,
    triplesOnly: compare(base, test, first.selected),
    comparisons: Object.fromEntries(Object.entries(cases).map(([k, v]) => [k, compare(train, test, v)])),
  };
}
