import { isDeepStrictEqual as same } from 'node:util';
import { nodes, routes, policies } from './online.mjs';

// A second, stable observation contract. Payload/schema-only changes need
// not move any of these visible identities or mode flags.
export function business(state) {
  const value = (key, otherwise = null) => (Object.hasOwn(state, key) ? JSON.parse(state[key]) : otherwise);
  const photo = (x) => x?.photoId ?? null;
  const ids = (xs) => xs.map(photo);
  return {
    primary: value('s.selectedPhotoId'),
    selected: ids(Object.values(value('s.selectedPhotoTargets'))),
    compare: value('c.compareMode'),
    left: photo(value('c.leftComparisonSnapshot')),
    right: photo(value('c.rightComparisonSnapshot')),
    group: ids(value('c.groupSnapshots', [])),
    overview: value('c.showingGroup', false),
    candidates: ids(value('d.candidates')),
    duel: [photo(value('d.currentLeft')), photo(value('d.currentRight'))],
    active: value('d.arenaActive'),
    complete: value('d.arenaComplete'),
    count: value('d.comparisonCount'),
    tiers: value('d.tiers').map(ids),
  };
}
export function differing(a, b) {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !same(a[k], b[k]));
}
function mismatch(a, b) {
  return a.reply !== b.reply || !same(a.events, b.events);
}

// Grade one old effect on the *correct* current parent, independently of
// the rolling models. Only fields still present can be overwritten.
export function validity(prior, current, id) {
  const parent = nodes[id].parent;
  const old = prior.truth.edges[id],
    next = current.truth.edges[id];
  const before = current.truth.states[parent],
    actual = current.truth.states[id];
  const predicted = {};
  for (const field in before)
    predicted[field] = Object.hasOwn(old.patch, field) ? old.patch[field] : before[field];
  const wrong = differing(predicted, actual);
  const result = mismatch(old, next);
  const visible = wrong.length > 0 && !same(business(predicted), business(actual));
  const absent = (old.reply === '@absent') !== (next.reply === '@absent');
  return {
    wrong,
    result,
    visible,
    absent,
    invalid: result || !!wrong.length,
    strict: result || !same(old.patch, next.patch),
  };
}

export function errors(model, truth, id) {
  const state = model.states[id],
    actual = truth.states[id];
  const result = mismatch(model.edges[id], truth.edges[id]);
  const wrong = !same(state, actual);
  const visible = wrong && !same(business(state), business(actual));
  return { wrong: wrong || result, visible };
}
export function evaluate(prior, current) {
  const tests = prior ? nodes.map((_, id) => (id ? validity(prior, current, id) : null)) : [];
  const totals = {};
  for (const p of prior ? policies : ['full']) {
    const model = current.models[p];
    const bad = new Set(),
      visible = new Set();
    const row = {
      paid: 0,
      ms: current.runs[p].ms,
      hit: 0,
      code: 0,
      input: 0,
      codeHit: 0,
      inputHit: 0,
      miss: 0,
      bad: 0,
      visible: 0,
      traces: 0,
      patches: 0,
      paths: 0,
      ends: 0,
      businessPaths: 0,
    };
    for (let id = 1; id < nodes.length; id++) {
      const cause = model.reasons[id]?.cause;
      const observed = errors(model, current.truth, id);
      if (observed.wrong) bad.add(id);
      if (observed.visible) visible.add(id);
      if (!same(model.edges[id].calls, current.models.full.edges[id].calls)) row.traces++;
      if (!same(model.edges[id].patch, current.truth.edges[id].patch)) row.patches++;
      if (cause) {
        row.paid++;
        if (cause === 'code' || cause === 'input') row[cause]++;
        if (tests[id]?.invalid) {
          row.hit++;
          if (cause === 'code' || cause === 'input') row[cause + 'Hit']++;
        }
      } else if (tests[id]?.invalid) row.miss++;
    }
    row.bad = bad.size;
    row.visible = visible.size;
    row.paths = routes.filter((route) => route.some((id) => bad.has(id))).length;
    row.ends = routes.filter((route) => bad.has(route.at(-1))).length;
    row.businessPaths = routes.filter((route) => route.some((id) => visible.has(id))).length;
    totals[p] = row;
  }
  const invalid = tests.filter((t) => t?.invalid);
  const changes = prior
    ? Object.keys(current.models.full.catalog.files).filter(
        (key) => prior.models.full.catalog.files[key] !== current.models.full.catalog.files[key],
      )
    : [];
  return {
    n: current.n,
    sha: current.sha,
    changes,
    auditMs: current.auditMs,
    invalid: invalid.length,
    visible: invalid.filter((t) => t.visible).length,
    absent: invalid.filter((t) => t.absent).length,
    eventsOrReply: invalid.filter((t) => t.result).length,
    strict: tests.filter((t) => t?.strict).length,
    totals,
  };
}

export function aggregate(rows) {
  const sum = (objects) =>
    Object.fromEntries(
      Object.keys(objects[0])
        .filter((k) => typeof objects[0][k] === 'number' && k !== 'n')
        .map((k) => [k, objects.reduce((total, o) => total + o[k], 0)]),
    );
  return {
    ...sum(rows),
    totals: Object.fromEntries(policies.map((p) => [p, sum(rows.map((row) => row.totals[p]))])),
  };
}
