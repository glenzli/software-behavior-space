// Minimal distinguishing continuation for deterministic partial machines.
// The caller decides which state and edge values survive observation.
import { isDeepStrictEqual as eq } from 'node:util';
export function distinguish(left, right, i = left.initial, j = right.initial) {
  const queue = [[i, j, []]],
    seen = new Set();
  let best = null;
  for (const [a, b, w] of queue) {
    if (best && w.length >= best.length) return best;
    const key = a + '/' + b;
    if (seen.has(key)) continue;
    seen.add(key);
    const x = left.rows[a],
      y = right.rows[b];
    if (!eq(x.value, y.value)) return w;
    for (const op of new Set([...Object.keys(x.edges), ...Object.keys(y.edges)])) {
      const p = x.edges[op],
        q = y.edges[op];
      if (!p || !q || !eq(p.out, q.out)) best = [...w, op];
      else queue.push([p.to, q.to, [...w, op]]);
    }
  }
  return best;
}

// All maximal sufficient conjunctions on a *given finite domain* of bits.
// A don't-care outside this domain is not a claim of reachability.
export function conditions(states, answers) {
  if (!states.length || states.length !== answers.length || !answers.every((x) => typeof x === 'boolean'))
    throw Error('unaligned domain');
  const keys = Object.keys(states[0]).filter((k) => states.some((s) => s[k] !== states[0][k]));
  if (keys.length > 10 || states.some((s) => keys.some((k) => typeof s[k] !== 'boolean')))
    throw Error('unsupported predicate domain');
  const good = states.filter((_, i) => answers[i]),
    bad = states.filter((_, i) => !answers[i]),
    terms = [];
  function visit(pos, term, yes, no) {
    if (!yes.length) return;
    if (!no.length) {
      const slots = Object.keys(term);
      // If any single literal can be removed, this is not a prime.
      if (slots.every((k) => bad.some((s) => slots.every((j) => k === j || s[j] === term[j]))))
        terms.push(term);
      return;
    }
    for (let i = pos; i < keys.length; i++) {
      const key = keys[i];
      for (const v of [false, true]) {
        const fits = (s) => s[key] === v;
        visit(i + 1, { ...term, [key]: v }, yes.filter(fits), no.filter(fits));
      }
    }
  }
  visit(0, {}, good, bad);
  if (states.some((s, i) => answers[i] !== terms.some((t) => Object.keys(t).every((k) => s[k] === t[k]))))
    throw Error('insufficient predicates');
  return terms;
}

// What changes if just one call uses the new version? Continue under
// the original transition law on both sides to isolate this call's effect.
export function localEffect(before, after, op) {
  const ids = new Map(before.states.map((s, i) => [JSON.stringify(s), i]));
  const back = after.states.map((s) => ids.get(JSON.stringify(s)));
  if (back.includes(undefined) || new Set(back).size !== ids.size || back.length !== ids.size)
    throw Error('different state domains');
  const suffixes = Array(ids.size);
  for (const [j, i] of back.entries()) {
    const a = before.rows[i].edges[op],
      b = after.rows[j].edges[op];
    if (!a || !b) throw Error('expected shared total action');
    suffixes[i] = !eq(a.out, b.out) ? [] : distinguish(before, before, a.to, back[b.to]);
  }
  const predicate = (fn) => conditions(before.states, suffixes.map(fn));
  const counts = {};
  for (const w of suffixes) {
    const label = w === null ? 'never' : String(w.length);
    counts[label] = (counts[label] ?? 0) + 1;
  }
  const longest = suffixes.reduce(
    (i, s, j) => ((s?.length ?? -1) > (suffixes[i]?.length ?? -1) ? j : i),
    0,
  );
  return {
    counts,
    suffixes,
    immediate: predicate((s) => s?.length === 0),
    eventual: predicate((s) => s !== null),
    longest: { state: before.states[longest], suffix: suffixes[longest] },
  };
}
