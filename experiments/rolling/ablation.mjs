import { shuffle } from '../../src/observation/selection.mjs';
import { digest } from '../blind/ledger.mjs';
import { initialize } from './run.mjs';
import { finish } from './replay.mjs';
import { assess, changes, truth, witnesses } from './judge.mjs';

// Post hoc equal-size replacement of the fixed contrast paths alone.
// Same rotating exploration, remembered examples and unlimited recheck.
// Model state, including the examples remembered, is independent per arm.
export function replaceSeeds({ frozen, entries }, n = 16) {
  const totals = Array.from({ length: n }, (_, i) => ({
    seed: 21991 + 8819 * i,
    paths: 0,
    hits: 0,
    extra: 0,
    wrong: 0,
    incomplete: 0,
    failed: 0,
  }));
  const { paths } = frozen;
  for (const [module, g] of Object.entries(frozen.groups)) {
    const init = initialize(module, paths, g.old);
    const catalog = new Map(),
      grades = new Map();
    let oldHash = digest(g.old),
      before = truth(module, paths, g.old, init.c);
    catalog.set(oldHash, before);
    const arms = totals.map((r) => {
      const sbs = shuffle(
        paths.map((_, i) => i),
        r.seed + (module === 'filter' ? 7 : 0),
      ).slice(0, g.plan.sbs.length);
      return { r, agent: { ...init }, input: { paths, groups: { [module]: { plan: { sbs } } } } };
    });
    for (const { t, check, data } of entries.filter((x) => x.module === module)) {
      const id = check.traces;
      if (!catalog.has(id)) catalog.set(id, truth(module, paths, data, init.c));
      const after = catalog.get(id),
        delta = changes(init.c, before, after);
      for (const { r, agent, input } of arms) {
        const report = finish(input, module, t, 'sbs', agent, (ids) => ids.map((k) => data[k]));
        const mark = witnesses(agent.c, before, after, report);
        const key = [id, agent.hash].join('/');
        if (!grades.has(key)) grades.set(key, assess(init.c, agent.space, paths, after, delta));
        const grade = grades.get(key);
        r.paths += report.paid;
        r.hits += mark.valid.length;
        r.extra += mark.stale.length;
        r.wrong += grade.wrongPaths;
        r.incomplete += grade.unknownPaths;
        r.failed += grade.failedRules;
      }
      before = after;
    }
  }
  return totals;
}
