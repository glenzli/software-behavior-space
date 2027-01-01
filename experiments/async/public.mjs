import { design, check, assess } from './contract.mjs';
import { contracts } from './external.mjs';

// This module deliberately has no dependency on the Qt adapter or oracle.
// One can ask an external driver for these exact observations.
export function examine(traces, policy = 'latest') {
  const spec = design(policy);
  const acceptance = assess(spec, traces, contracts);
  if (!spec.ok) return { acceptance };
  const cases = new Map();
  const passing = [];
  for (const t of traces) {
    const key = t.script + '/' + t.schedule;
    if (cases.has(key)) throw Error('duplicate script and schedule');
    const result = check(spec, t);
    cases.set(key, { t, result });
    if (result.verdict === 'pass') passing.push(t);
  }
  const hidden = [];
  for (const t of passing) {
    for (let i = 1; i < t.script.length - 1; i++) {
      const short = t.script.slice(0, i) + '!';
      const earlier = cases.get(short + '/' + t.schedule);
      if (earlier?.result.verdict === 'fail' && earlier.result.first === short.length) {
        hidden.push({ script: t.script, schedule: t.schedule, probe: short });
        break;
      }
    }
  }
  const timing = [];
  for (const { t } of cases.values()) {
    if (t.schedule !== 'held') continue;
    const other = cases.get(t.script + '/returned');
    const a = t.samples.at(-1),
      b = other?.t.samples.at(-1);
    if (typeof a?.query === 'string' && typeof b?.query === 'string' && a.query !== b.query)
      timing.push({ script: t.script, held: a.query, returned: b.query });
  }
  return { acceptance, hidden, timing };
}
