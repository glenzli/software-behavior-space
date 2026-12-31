import { driver, observe, delta } from './driver.mjs';
import { frontier, random } from '../../../src/discovery/search.mjs';
import { hash } from '../load.mjs';
import { siteKey } from './controls.mjs';
export const budget = { depth: 4, width: 64, test: 256, seed: 3076567 };
export function collect(repo, opts = budget) {
  const d = driver(repo),
    rows = [],
    seen = new Map(),
    sources = d.features.sources;
  const first = observe(d.replay([]), d.features);
  let terminals = 0,
    steps = 0,
    resets = 0;
  function read(path) {
    const at = d.replay(path);
    steps += path.length;
    resets++;
    return at;
  }
  function record(path, train, children) {
    const before = read(path);
    const pre = observe(before, d.features),
      effects = {};
    for (const a of before.controls.values()) {
      const { key, id, handler, label } = a;
      if (!seen.has(key)) seen.set(key, new Map());
      if (!seen.get(key).has(label)) seen.get(key).set(label, handler);
      if (a.disabled) continue;
      const at = read(path);
      const after = d.step(at, id);
      steps++;
      terminals++;
      const post = observe(after, d.features);
      const diff = delta(pre, post);
      effects[id] = diff;
      if (children) {
        const next = [...path, id];
        const tokens = ['click:' + id];
        for (const k of diff.fields) tokens.push(k + '=' + post.atoms[k]);
        for (const c of post.enabled) if (!pre.enabled.includes(c)) tokens.push('new:' + c);
        for (const c of post.disabled) if (!pre.disabled.includes(c)) tokens.push('off:' + c);
        const signature = hash(JSON.stringify([post.enabled, post.disabled, post.atoms]));
        children.push({ path: next, signature, tokens });
      }
    }
    rows.push({ path, train, pre, effects });
  }
  let level = [[]];
  for (let n = 0; n <= opts.depth; n++) {
    const children = n < opts.depth ? [] : null;
    for (const path of level) record(path, true, children);
    if (children) level = frontier(children, opts.width);
  }
  const pick = random(opts.seed),
    used = new Set();
  for (let j = 0; used.size < opts.test; j++) {
    if (j > opts.test * 10) throw Error('insufficient distinct queries');
    const path = [];
    let at = read(path);
    for (let k = 0; k < opts.depth + 2 + (j % 5); k++) {
      const options = [...at.controls.values()].filter((a) => !a.disabled);
      const id = options[pick(options.length)].id;
      at = d.step(at, id);
      steps++;
      path.push(id);
    }
    const token = JSON.stringify(path);
    if (!used.has(token)) {
      used.add(token);
      record(path, false, null);
    }
  }
  const sites = [...d.sites.values()].map((s) => ({
    ...s,
    bound: Object.fromEntries(seen.get(siteKey(s)) ?? []),
  }));
  const varying = Object.keys(sources).filter((k) =>
    rows.some(
      (r) =>
        r.pre.atoms[k] !== first.atoms[k] || Object.values(r.effects).some((e) => e.fields.includes(k)),
    ),
  );
  for (const row of rows) row.pre.atoms = Object.fromEntries(varying.map((k) => [k, row.pre.atoms[k]]));
  return {
    source: repo.provenance(),
    budget: opts,
    sites,
    functions: d.functions,
    candidates: Object.keys(sources).length,
    fields: Object.fromEntries(varying.map((k) => [k, sources[k]])),
    cost: { resets, steps, terminals },
    rows,
  };
}
