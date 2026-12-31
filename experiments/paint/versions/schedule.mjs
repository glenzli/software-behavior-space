import { explore } from '../../../src/graph.mjs';
export const key = (p) => p.join(' ');
export const word = (k) => k.split(' ');
export const query = (a) => ['start', 'ok', 'fail', 'flush', 'race', 'afterUndo'].includes(a);
export function site(path) {
  const a = path.at(-1);
  if (a === 'undo' && path.at(-2) === 'ok') return 'afterUndo';
  return query(a) ? a : null;
}

export function model({ busy, plans, style }) {
  const next = (s, p = {}) => ({ state: { ...s, edited: false, ...p }, output: null });
  const end = (s) => next(s, { pending: false });
  const terminal = (s) => next(s, { terminal: true });
  return {
    initial: { past: 0, future: 0, edited: false, pending: false, styled: false, terminal: false },
    enabled(s) {
      if (s.terminal) return [];
      const choices = [];
      if (!s.pending || !busy) {
        choices.push('edit');
        if (s.past) choices.push('undo');
        if (s.future) choices.push('redo');
        if (plans) choices.push('toggle');
        if (style && !s.styled) choices.push('style');
      }
      if (s.pending) choices.push('ok', 'fail');
      else {
        choices.push('start');
        if (s.edited) choices.push('flush', 'race');
      }
      return choices;
    },
    rules: {
      edit: (s) => next(s, { past: s.past + 1, future: 0, edited: true }),
      undo: (s) => next(s, { past: s.past - 1, future: s.future + 1 }),
      redo: (s) => next(s, { past: s.past + 1, future: s.future - 1 }),
      toggle: (s) => next(s),
      style: (s) => next(s, { styled: true }),
      start: (s) => next(s, { pending: true }),
      ok: end,
      fail: end,
      flush: terminal,
      race: terminal,
    },
  };
}

export function schedule(caps, depth = 7) {
  const graph = explore(model(caps), depth);
  const queries = [];
  function visit(n, p) {
    if (site(p)) queries.push(p);
    if (p.length === depth) return;
    for (const [a, e] of n.edges) visit(e.to, [...p, a]);
  }
  visit(graph.root, []);
  return { graph, queries: queries.sort((a, b) => a.length - b.length) };
}

export function maximal(paths) {
  const sorted = paths.slice().sort((a, b) => b.length - a.length),
    seen = new Set(),
    out = [];
  for (const p of sorted) {
    if (seen.has(key(p))) continue;
    out.push(p);
    for (let i = 1; i <= p.length; i++) seen.add(key(p.slice(0, i)));
  }
  return out.reverse();
}
