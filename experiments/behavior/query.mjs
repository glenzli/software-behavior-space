import assert from 'node:assert/strict';
import { power } from '../../src/behavior/powers.mjs';
import { conditions } from '../../src/behavior/difference.mjs';
import { erase } from '../../src/behavior/erasure.mjs';
import { schema } from './partition.mjs';

export const vocabulary = {
  '@pending_photo_open_': '待打开照片',
  '@pending_version_save_name_': '待保存版本',
  '@pending_version_load_commit_id_': '待加载版本',
  '@close_after_autosave_': '待关闭应用',
  '@close_photo_after_autosave_': '待关闭照片',
  '@autosave_requested_': '请求自动保存',
};
export function formula(terms) {
  return (
    terms
      .map(
        (term) =>
          Object.entries(term)
            .map(([k, v]) => (v ? '' : '¬') + vocabulary[k])
            .join(' ∧ ') || '任意起点',
      )
      .join('  ∨  ') || '无'
  );
}

// Choice set, not a word. Each step chooses one enabled member.
export function query(program, n = '3', choices = Object.keys(schema.actions).join('')) {
  if (
    !/^\d{1,30}$/.test(n) ||
    !choices.length ||
    Array.from(choices).some((k) => !Object.hasOwn(schema.actions, k))
  )
    throw Error(
      'expected a length of 1..30 decimal digits and a nonempty subset of ' +
        Object.keys(schema.actions).join(''),
    );
  const reduced = erase(program, schema);
  if (reduced.kind === 'unknown') return reduced;
  const { graph, quotient: q } = reduced;
  function solve(g) {
    const rows = g.rows.map((r) => ({
      ...r,
      edges: Object.fromEntries(Object.entries(r.edges).filter(([k]) => choices.includes(k))),
    }));
    return power({ rows }, n);
  }
  const full = solve(graph),
    compact = solve(q);
  const allowed = compact.predecessors((r) => r.value);
  const summarize = {};
  for (const k of ['may', 'must', 'unreachable']) {
    const answer = q.map.map((block) => allowed[k].includes(block));
    const terms = conditions(graph.states, answer);
    // Mutual exclusion (e.g. save vs load) may make a prime redundant.
    for (let j = terms.length - 1; j >= 0; j--) {
      if (
        graph.states.every(
          (state, i) =>
            !answer[i] ||
            terms.some((term, t) => t !== j && Object.entries(term).every(([key, v]) => state[key] === v)),
        )
      )
        terms.splice(j, 1);
    }
    summarize[k] = { count: answer.filter(Boolean).length, terms };
  }
  for (const i of graph.rows.keys())
    assert.deepEqual(new Set(full.from(i).map((j) => q.map[j])), new Set(compact.from(q.map[i])));
  return {
    kind: 'computed',
    n,
    choices,
    products: compact.products,
    shapes: graph.rows.length,
    classes: q.rows.length,
    fromEmpty: [...new Set(compact.from(q.initial).map((i) => q.rows[i].value))].sort(),
    ...summarize,
  };
}
