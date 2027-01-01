import assert from 'node:assert/strict';

// Ordered, non-repeating obligations. Suffix actions are mathematical repair
// proposals only. Each suffix must do exactly the missing operations.
export function suffixProblem(stages, rows) {
  assert(stages.length > 0 && stages.length < 8);
  const actions = [...stages.map(s => 'from-' + s), 'accept'];
  return { sensors: ['retried', ...stages], actions, rows: rows.map(row => {
    const completed = stages.map(s => row[s]);
    const verdict = actions.map((_, cut) => completed.every((done, i) => done === (i < cut)) ? 'YES' : 'NO');
    return { id: row.injection, read: [row.trace.length > 1, ...completed], verdict };
  }) };
}

// A concrete obstruction for a specified observation. Greedily delete rows
// while no action remains possible. The obstruction can involve >2 histories.
export function explain(problem, certificate, visible) {
  const { sensors, rows, actions } = problem;
  const mask = sensors.reduce((m, sensor, i) => visible.includes(sensor) ? m | (1 << i) : m, 0);
  const { status, blocks } = certificate.profiles[mask];
  const block = blocks.find(b => !b.possible.length);
  let obstruction = null;
  if (block) {
    let group = block.members;
    for (const item of [...group].reverse()) {
      const smaller = group.filter(id => id !== item);
      if (actions.every((_, a) => smaller.some(id => rows[id].verdict[a] === 'NO'))) group = smaller;
    }
    obstruction = group.map(id => rows[id].id);
  }
  const pending = blocks.find(b => !b.certain.length && b.possible.length);
  if (status === 'UNKNOWN') return { status, obstruction, unresolved: {
    histories: pending.members.map(i => rows[i].id), candidates: pending.possible.map(i => actions[i]),
  } };
  return { status, obstruction };
}

export function summarize({ problem, certificate }) {
  const { sensors, actions, rows } = problem;
  const names = mask => sensors.filter((_, i) => mask & (1 << i));
  const strategies = certificate.minimal.map(mask => ({
    observe: names(mask),
    decisions: certificate.profiles[mask].blocks.map(b => ({
      when: rows[b.members[0]].read.filter((_, i) => mask & (1 << i)),
      choices: b.certain.map(i => actions[i]),
    })),
  }));
  return { histories: rows.length, full: explain(problem, certificate, sensors),
    masks: certificate.profiles.length, strategies };
}
