// Learn a deterministic predictive state from experiments reset at the same
// root. A probe is a suffix on a *separate* execution. Prediction never
// looks up a future observation or queries the system.
export function learnContinuations(records, enabled) {
  const observations = new Map();
  for (const { word, observations: frames } of records) {
    if (frames.length !== word.length + 1) throw Error('misaligned observations');
    for (let i = 0; i <= word.length; i++) {
      const prefix = word.slice(0, i),
        value = JSON.stringify(frames[i]);
      if (observations.has(prefix) && observations.get(prefix) !== value)
        throw Error('ambiguous history ' + prefix);
      observations.set(prefix, value);
    }
  }
  if (!observations.size) throw Error('missing observations');
  const probes = [],
    steps = [];
  const prefixes = [...observations.keys()].sort((a, b) => a.length - b.length);
  for (;;) {
    const rows = [],
      index = new Map(),
      states = new Map();
    const suffixes = ['', ...probes];
    for (const p of prefixes) {
      const values = [];
      for (const suffix of suffixes) {
        let cursor = p;
        for (const a of suffix) {
          if (!enabled(cursor).includes(a)) {
            cursor = null;
            break;
          }
          cursor += a;
        }
        if (cursor !== null && !observations.has(cursor))
          return { kind: 'unknown', request: cursor, steps };
        values.push(cursor === null ? null : observations.get(cursor));
      }
      const key = JSON.stringify([enabled(p), values]);
      if (!index.has(key)) {
        index.set(key, rows.length);
        rows.push({ access: p, output: JSON.parse(values[0]), edges: {}, values });
      }
      states.set(p, index.get(key));
    }
    const conflicts = new Map(),
      example = new Map();
    for (const p of prefixes) {
      if (!p) continue;
      const from = states.get(p.slice(0, -1)),
        op = p.at(-1),
        to = states.get(p);
      const row = rows[from];
      if (!enabled(row.access).includes(op)) throw Error('illegal sample ' + p);
      const prior = row.edges[op];
      const edge = from + '/' + op;
      if (prior === undefined) {
        row.edges[op] = to;
        example.set(edge, p);
      } else if (prior !== to) {
        const i = rows[to].values.findIndex((v, k) => rows[prior].values[k] !== v);
        if (i < 0) throw Error('successor guards need a new observation');
        if (!conflicts.has(edge))
          conflicts.set(edge, {
            first: example.get(edge).slice(0, -1),
            second: p.slice(0, -1),
            probe: op + suffixes[i],
          });
      }
    }
    if (!conflicts.size) {
      const missing = rows.flatMap((r) =>
        enabled(r.access)
          .filter((a) => !Object.hasOwn(r.edges, a))
          .map((a) => r.access + a),
      );
      return {
        kind: 'table',
        initial: states.get(''),
        rows: rows.map(({ access, output, edges }) => ({ access, output, edges })),
        missing,
        probes,
        steps,
      };
    }
    const split = [...conflicts.values()].sort((a, b) => a.probe.length - b.probe.length)[0];
    steps.push({ states: rows.length, conflicts: conflicts.size, ...split });
    if (probes.includes(split.probe)) throw Error('indistinguishable targets');
    probes.push(split.probe);
  }
}

export function predict(machine, word) {
  if (machine.kind !== 'table') return null;
  let row = machine.rows[machine.initial];
  const observed = [row.output];
  for (const op of word) {
    row = machine.rows[row.edges[op]];
    if (!row) return null;
    observed.push(row.output);
  }
  return observed;
}
