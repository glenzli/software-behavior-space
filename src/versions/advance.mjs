import { same, fitEdges, diagnose, walk } from './space.mjs';

// The only access to the target is read(ids). Every call is a paid batch.
// Keep current observations separate from inherited transition values.
export function advance(c, paths, old, seed, read, { frontierLimit = 0, reviewLimit = 0 } = {}) {
  const touched = new Map(),
    next = new Map(old.edges),
    changed = new Map(),
    affected = new Set(),
    verify = new Set();
  const paid = new Set(),
    batches = [];
  let start,
    added = 0,
    altered = 0;
  function observe(kind, ids) {
    if (!ids.length || ids.some((i) => paid.has(i)) || new Set(ids).size !== ids.length)
      throw Error('duplicate or empty batch');
    const batch = c.read(paths, ids, read(ids));
    if (start && !same(start, batch.start)) throw Error('reset drift');
    start = batch.start;
    ids.forEach((k) => paid.add(k));
    let fresh = 0,
      mismatch = 0;
    for (const [key, e] of batch.edges) {
      const seen = touched.get(key);
      if (seen) {
        if (!same(e.values, seen.values)) throw Error('conflicting target observations');
        continue;
      }
      touched.set(key, e);
      const before = old.edges.get(key);
      if (before && same(e.values, before.values)) continue;
      if (before) {
        verify.add(e.q);
        altered++;
        mismatch++;
      } else {
        added++;
        fresh++;
      }
      changed.set(key, e);
      next.set(key, e);
      affected.add(e.q);
    }
    batches.push({ kind, ids, fresh, mismatch });
  }
  observe('seed', seed);
  const moved = !same(start, old.start);
  const needsWalk = !!(moved || changed.size || old.pending);
  let projection,
    remaining = frontierLimit,
    review = reviewLimit,
    firstFrontier = 0;
  if (needsWalk)
    for (;;) {
      projection = walk(c, paths, { start, edges: next });
      if (batches.length === 1) firstFrontier = projection.frontier.size;
      const choose = (keys, limit) => {
        const ids = new Set();
        if (limit > 0)
          for (const k of keys)
            if (!paid.has(k)) {
              ids.add(k);
              if (ids.size === limit) break;
            }
        return [...ids];
      };
      const unknown = choose(projection.frontier.values(), remaining);
      if (unknown.length) {
        remaining -= unknown.length;
        observe('frontier', unknown);
        continue;
      }
      const inherited = [];
      if (review > 0 && verify.size)
        for (const [key, k] of projection.reached) {
          if (!touched.has(key) && verify.has(next.get(key).q)) inherited.push(k);
        }
      const checks = choose(inherited, review);
      if (!checks.length) break;
      review -= checks.length;
      observe('recheck', checks);
    }
  const alarms = diagnose(c, old.rules, changed);
  let retired = 0;
  if (projection && !projection.pending) {
    for (const [key, e] of next)
      if (!projection.reached.has(key)) {
        affected.add(e.q);
        next.delete(key);
        retired++;
      }
  }
  // Record changes even when a projected rule still happens to predict the
  // right value. Previously unseen combinations can preserve all local rules.
  const rules = affected.size ? fitEdges(c, next, old.rules, affected) : old.rules;
  const remember = [
    ...new Set(
      [...Object.values(alarms.invalid), ...Object.values(alarms.unknown)]
        .map((w) => w.k)
        .concat(old.remember),
    ),
  ].slice(0, 16);
  const pending = projection?.pending ?? 0;
  const space = { start, edges: next, rules, pending, remember };
  const report = {
    batches,
    ...alarms,
    added,
    altered,
    retired,
    moved,
    firstFrontier,
    pending,
    unvisited: projection?.frontier.size ?? 0,
    refit: [...affected].sort(),
    paid: paid.size,
    observed: touched.size,
    edgeCount: next.size,
  };
  return { space, report };
}
