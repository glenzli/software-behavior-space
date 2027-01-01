import { inspect, checkTrace } from '../../src/contracts/finite.mjs';

export const policies = ['latest', 'first', 'both', 'missing'];
const queries = [...'ABCD'];
const waiting = (s) => s.startsWith('wait.');
const request = (a) => queries.includes(a);
const repeated = (s, a) => waiting(s) && request(a) && s.slice(-1) !== a;
const owed = (s) => waiting(s) || s === 'clearing';
const afterWindow = (s) => (s === 'clearing' ? 'idle' : 'show.' + s.slice(-1));
const clause = (id, when, target) => ({ id, when, accept: (s, a, to) => target(s, a) === to });

// Product choices live here. No native code, private task evidence, version
// identifier or learned transition can supply a missing requirement.
export function design(policy = 'latest') {
  if (!policies.includes(policy)) throw Error('expected latest, first, both or missing');
  const states = ['idle', 'clearing', ...queries.flatMap((q) => ['wait.' + q, 'show.' + q])];
  const rules = [
    clause(
      'submit',
      (s, a) => request(a) && !repeated(s, a),
      (_, a) => 'wait.' + a,
    ),
    clause(
      'clear',
      (_, a) => a === 'X',
      () => 'clearing',
    ),
    clause('complete', (_, a) => a === '!', afterWindow),
  ];
  if (['latest', 'both'].includes(policy)) rules.push(clause('replace', repeated, (_, a) => 'wait.' + a));
  if (['first', 'both'].includes(policy)) rules.push(clause('keep', repeated, (s) => s));
  return inspect({
    states,
    actions: [...queries, 'X', '!'],
    initial: 'idle',
    rules,
    required: states,
    owed,
    enabled: (s, a) => a !== '!' || owed(s),
    invariant: (s, a, to) => (a === '!' ? !owed(to) && to === afterWindow(s) : owed(to)),
    view: (s) =>
      s.startsWith('show.')
        ? { busy: false, results: true, query: s.slice(-1) }
        : s === 'idle'
          ? { busy: false, results: false, query: '' }
          : { results: false, query: '' },
  });
}

export function check(design, record) {
  const { script, samples } = record;
  if (typeof script !== 'string' || !Array.isArray(samples)) throw Error('expected script and samples');
  return checkTrace(design, [...script], samples);
}
export function assess(spec, traces, required = []) {
  const counts = { pass: 0, fail: 0, unknown: 0, illegal: 0 };
  if (!spec.ok) return { verdict: 'invalid-design', issues: spec.issues };
  const exercised = new Set(),
    seen = new Set();
  let shortest = null;
  for (const trace of traces) {
    const result = check(spec, trace);
    counts[result.verdict]++;
    if (result.verdict === 'fail' && (!shortest || result.first < shortest.first))
      shortest = { script: trace.script, schedule: trace.schedule, first: result.first };
    if (result.verdict === 'pass') {
      seen.add(JSON.stringify([trace.schedule, trace.script]));
      for (const step of result.steps.slice(1)) exercised.add(JSON.stringify([step.from, step.action]));
    }
  }
  const missing = required.filter((r) => !seen.has(JSON.stringify([r.schedule, r.script]))).length;
  const covered = exercised.size,
    total = spec.transitions.length;
  const verdict = counts.fail
    ? 'fail'
    : counts.illegal
      ? 'illegal'
      : counts.unknown || !required.length || missing || covered < total
        ? 'unknown'
        : 'pass';
  return { verdict, counts, shortest, covered, total, missing };
}
