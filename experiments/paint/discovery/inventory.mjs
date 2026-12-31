import { family } from './queries.mjs';
import { hash } from '../load.mjs';

// Manual counting boundary for scoring only, never read by the collector.
// One opening JSX tag, not one option or one event. Include unsupported components.
const reference = {
  Inspector: [
    85, 98, 101, 107, 110, 116, 120, 121, 123, 124, 135, 136, 137, 138, 139, 147, 155, 161, 163, 165, 166,
    170, 171, 174,
  ],
  LayerTree: [36, 39, 48, 57, 61],
  App: [1034, 1036, 1039, 1041],
};
const delegated = { Inspector: [81, 82, 96, 129] };

function grade(sites) {
  const status = {};
  for (const [kind, boundary] of Object.entries({ reference, delegated }))
    for (const [owner, lines] of Object.entries(boundary))
      for (const line of lines) {
        const site = sites.find((s) => s.file === 'src/ui/' + owner + '.tsx' && s.line === line);
        status[owner + ':' + line] = {
          kind,
          found: !!site,
          bound: !!site?.labels.length,
          fired: !!site?.fired,
          effect: !!site?.effect,
        };
      }
  return status;
}

export function inventory(v) {
  const actions = {},
    sites = [];
  for (const s of v.sites) {
    const labels = Object.keys(s.bound);
    let fired = 0,
      effect = 0;
    for (const label of labels) {
      const name = s.bound[label],
        fn = v.functions[name];
      const shape = hash(JSON.stringify([s.tag, s.handlers, s.ancestors, s.disabled, name, fn?.hash]));
      const a = {
        file: s.file,
        line: s.line,
        guard: s.disabled,
        when: s.ancestors,
        handler: name,
        implementation: fn ?? null,
        shape,
        observed: 0,
        changes: 0,
        writes: 0,
        fields: [],
        first: null,
        firstChange: null,
      };
      const fields = new Set();
      for (const row of v.rows)
        for (const [id, e] of Object.entries(row.effects))
          if (family(id) === label) {
            const path = [...row.path, id];
            fired++;
            a.observed++;
            a.first ??= path;
            if (e.layers) a.writes++;
            if (e.layers || e.selected || e.controls || e.fields.length) {
              effect++;
              a.changes++;
              a.firstChange ??= path;
            }
            for (const key of e.fields) fields.add(key);
          }
      a.fields = [...fields].sort();
      if (actions[label]) throw Error('ambiguous family ' + label);
      actions[label] = a;
    }
    sites.push({ file: s.file, line: s.line, labels, skip: s.skip, fired, effect });
  }
  const summary = {
    sites: sites.length,
    bound: sites.filter((s) => s.labels.length).length,
    fired: sites.filter((s) => s.fired).length,
    effect: sites.filter((s) => s.effect).length,
    labels: Object.keys(actions).length,
    gaps: sites.filter((s) => !s.fired).map((s) => s.file + ':' + s.line + ' ' + (s.skip ?? 'unreached')),
  };
  const audit = v.source.ref.startsWith('a506f02') ? grade(sites) : null;
  return { summary, audit, actions };
}
