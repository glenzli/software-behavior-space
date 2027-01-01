import { contracts, expand } from './external.mjs';
import { project } from './bridge.mjs';
import { design } from './contract.mjs';

export function code(ui, op) {
  if ((op === '!' && ui.busy) || !!ui.query !== ui.results) return '?';
  return ui.query || '.';
}
export function extract(routes) {
  const samples = [];
  for (const [i, c] of contracts.entries()) {
    const route = routes[i],
      steps = expand(c).steps;
    let offset = 0,
      from = project(route[0]);
    for (const [j, op] of [...c.script].entries()) {
      offset += steps[j].length;
      const frame = route[offset];
      // The external driver owes a service window even if clear completed immediately.
      const value = project(frame);
      const to = value === 'idle' && op !== '!' ? 'clearing' : value;
      samples.push({ mode: c.schedule, op, from, to, out: code(frame.ui, op) });
      from = to;
    }
  }
  return samples;
}
function compile(samples, conditional) {
  const table = new Map(),
    conflicts = new Set();
  for (const { mode, op, from, to, out } of samples) {
    const key = (conditional ? mode + '/' : '') + from + '/' + op;
    const previous = table.get(key);
    if (previous && (previous.to !== to || previous.out !== out)) conflicts.add(key);
    else table.set(key, { to, out });
  }
  return { table, conflicts: [...conflicts], conditional };
}
export function infer(routes) {
  const rows = extract(routes);
  const simple = compile(rows, false);
  const chosen = simple.conflicts.length ? compile(rows, true) : simple;
  if (chosen.conflicts.length) throw Error('omitted state or guard: ' + chosen.conflicts[0]);
  return { ...chosen, overlap: simple.conflicts };
}
export function specification(policy = 'latest') {
  const model = design(policy);
  if (!model.ok) throw Error('inconsistent contract');
  return compile(
    model.transitions.map(({ from, action, to }) => ({
      from,
      op: action,
      to,
      out: model.spec.view(to).query || '.',
    })),
    false,
  );
}
export function apply(machine, items) {
  const results = [];
  for (const { schedule, script } of items) {
    const scope = machine.conditional ? schedule + '/' : '';
    let state = 'idle',
      outputs = '';
    for (const op of script) {
      const next = machine.table.get(scope + state + '/' + op);
      if (!next) throw Error('unobserved transition ' + state + '/' + op);
      state = next.to;
      outputs += next.out;
    }
    results.push(outputs);
  }
  return results;
}
export function describe(machine) {
  return {
    conditional: machine.conditional,
    edges: machine.table.size,
    conflicts: machine.overlap ?? [],
    entries: [...machine.table],
  };
}
