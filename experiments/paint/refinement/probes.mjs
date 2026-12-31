import { learn, partition, predict } from '../../../src/refinement/learn.mjs';
import { featuresFor, normalRow } from './normal.mjs';

// Predict only the readily simulated UI controls, never saved status, dirty
// status or file contents. A missing dirty@... is a wildcard in a proposed pair.
function propose(path) {
  let cursor = 0,
    top = 0,
    checked = false,
    pending = false;
  const history = path.slice(0, -1);
  const views = history.map((a) => {
    if (a === 'edit') top = ++cursor;
    if (a === 'undo') cursor--;
    if (a === 'redo') cursor++;
    if (a === 'toggle') checked = !checked;
    if (a === 'start' || a === 'ok') pending = a === 'start';
    return { layer: cursor % 2 ? 'B' : 'Base', checked, pending, undo: cursor > 0, redo: cursor < top };
  });
  return { path, state: views.at(-1), features: featuresFor(history, views) };
}

function choose(pool, known, solutions) {
  let best,
    score = -1;
  for (const p of pool) {
    for (const q of known) {
      if (!Object.keys(p.state).every((k) => p.state[k] === q.state[k])) continue;
      const agree = (n) => p.features[n] === undefined || p.features[n] === q.features[n];
      const vote = solutions.filter((names) => names.every(agree)).length / solutions.length;
      if (!vote) continue;
      // Prefer disagreement between explanations. With a single explanation,
      // challenge the largest unmodelled difference per action.
      const different = Object.keys(p.features).filter((n) => !agree(n)).length;
      const gain = (vote * (1 - vote) * 1000 + different / Object.keys(p.features).length) / p.path.length;
      if (gain > score) {
        score = gain;
        best = { query: p, reference: q.path, vote };
      }
    }
  }
  return best ?? { query: pool[0], reference: null, vote: null };
}

const key = (p) => p.join(' ');
// Learn landmark actions from the initial explanation, relocate one occurrence,
// or repeat one existing input. Legality is inherited from the candidate set.
function neighbors(pool, known, landmarks) {
  const nearby = new Map();
  for (const ref of known.values()) {
    const p = ref.path;
    for (let i = 0; i < p.length - 1; i++) {
      const copy = p.slice();
      copy.splice(i, 0, p[i]);
      nearby.set(key(copy), ref.path);
      if (!landmarks.has(p[i])) continue;
      for (let j = 0; j < p.length - 1; j++) {
        const move = p.slice();
        move.splice(i, 1);
        move.splice(j, 0, p[i]);
        nearby.set(key(move), ref.path);
      }
    }
  }
  const query = pool.find((p) => nearby.has(key(p.path)));
  return query ? { query, reference: nearby.get(key(query.path)) } : { query: pool[0] };
}
function fours(path) {
  const out = new Set();
  for (let i = 0; i < path.length; i++)
    for (let j = 0; j < i; j++)
      for (let k = 0; k < j; k++)
        for (let l = 0; l < k; l++) out.add([path[l], path[k], path[j], path[i]].join(' '));
  return out;
}

export function querySchedule(plan, observe, method, budget, trace = true) {
  const known = new Map(),
    seen = new Set();
  function reveal(path) {
    for (let i = 1; i <= path.length; i++)
      if (path[i - 1] === 'ok') {
        const p = path.slice(0, i);
        if (!known.has(key(p))) known.set(key(p), observe(p));
      }
    for (const t of fours(path)) seen.add(t);
  }
  plan.triples.forEach(reveal);
  const candidates = plan.extra.map(propose);
  const names = Object.keys(known.values().next().value.features);
  const queries = [];
  let cost = 0;
  let fit = learn([...known.values()], names);
  const landmarks = new Set(fit.selected.filter((n) => n.includes('@')).map((n) => n.split('@').at(-1)));
  for (;;) {
    const pool = candidates.filter((p) => !known.has(key(p.path)) && p.path.length + cost <= budget);
    if (!pool.length) break;
    let pick = { query: pool[0] };
    if (method === 'local') pick = neighbors(pool, known, landmarks);
    if (method === 'counterexample') pick = choose(pool, [...known.values()], fit.alternatives);
    if (method === 'four') {
      let max = -1;
      for (const p of pool) {
        const gain = [...fours(p.path)].filter((t) => !seen.has(t)).length / p.path.length;
        if (gain > max) {
          pick = { query: p };
          max = gain;
        }
      }
    }
    const { query, reference, vote } = pick;
    const path = query.path;
    const before = fit.selected;
    reveal(path);
    cost += path.length;
    if (trace || method === 'counterexample') fit = learn([...known.values()], names);
    queries.push({
      path,
      reference: reference ?? null,
      vote: vote ?? null,
      cost,
      before,
      selected: fit.selected,
      ties: fit.alternatives.length,
    });
  }
  if (!trace) fit = learn([...known.values()], names);
  return {
    queries: trace ? queries : queries.map((q) => ({ path: q.path })),
    known: [...known.values()],
    cost,
    selected: fit.selected,
    ties: fit.alternatives.length,
  };
}

// A separate, exploratory cost curve on the normal editor. Only the observation
// callback can reveal an outcome. The test fold is read after the queries stop.
export function probeStudy(plan, observations) {
  const get = (p) => normalRow(p, observations);
  const results = {};
  for (const method of ['counterexample', 'shortest', 'four', 'local']) {
    const result = querySchedule(plan, get, method, 512);
    results[method] = { queries: result.queries, checkpoints: {} };
  }
  const test = plan.test.map(get);
  for (const result of Object.values(results)) {
    for (const cap of [32, 64, 128, 256, 384, 512]) {
      const queries = result.queries.filter((q) => q.cost <= cap);
      const keys = new Map(plan.base.map((p) => [key(p), get(p)]));
      for (const q of queries)
        for (let i = 1; i <= q.path.length; i++)
          if (q.path[i - 1] === 'ok') {
            const p = q.path.slice(0, i);
            keys.set(key(p), get(p));
          }
      const rows = [...keys.values()],
        tail = queries.at(-1);
      const selected = tail.selected;
      const { known, wrong, unknown } = predict(rows, test, selected);
      result.checkpoints[cap] = {
        cost: tail.cost,
        queries: queries.length,
        rows: rows.length,
        selected,
        ties: tail.ties,
        conflicts: partition(test, selected).conflicts,
        known,
        wrong,
        unknown,
      };
    }
  }
  return results;
}
