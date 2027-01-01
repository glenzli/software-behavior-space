import { design } from './contract.mjs';
import { prove } from '../../src/contracts/relations.mjs';
import { checkProof } from '../../src/contracts/check-proof.mjs';

// Translate guarded product requirements and public observations to local
// binary relations. Guards and the initial state are fixed background facts.
export function formula(policy, script, samples = []) {
  if (typeof script !== 'string' || !Array.isArray(samples) || samples.length > script.length + 1)
    throw Error('expected one observation per step including the initial state, or partial observations');
  const { spec } = design(policy);
  const { states, initial } = spec;
  const layers = [null, ...script].map((op, i) => {
    if (i && !spec.actions.includes(op)) throw Error('unknown action ' + op);
    const guard = i ? (from) => spec.enabled(from, op) : (from, to) => from === to;
    const clauses = [];
    if (i)
      for (const rule of spec.rules) {
        if (!states.some((s) => rule.when(s, op))) continue;
        clauses.push({
          id: i + '.' + rule.id,
          accept: (from, to) => !rule.when(from, op) || rule.accept(from, op, to),
        });
      }
    const sample = samples[i] ?? {};
    if (typeof sample !== 'object' || Array.isArray(sample)) throw Error('malformed observation');
    for (const [key, value] of Object.entries(sample)) {
      if (!['busy', 'results', 'query'].includes(key)) throw Error('unknown observation ' + key);
      if (value === null) continue;
      if (typeof value !== (key === 'query' ? 'string' : 'boolean'))
        throw Error('malformed observation ' + key);
      clauses.push({
        id: i + '.observed.' + key,
        accept: (_, to) => {
          const expected = spec.view(to);
          return !Object.hasOwn(expected, key) || value === expected[key];
        },
      });
    }
    return { op, guard, clauses };
  });
  return { states, initial, layers };
}
export function explain(policy, script, samples = []) {
  const designCheck = design(policy);
  const background = formula(policy, script);
  const instance = formula(policy, script, samples);
  const base = prove(background),
    observed = prove(instance);
  if (!checkProof(background, base) || !checkProof(instance, observed)) throw Error('invalid finite proof');
  const diagnosis = !designCheck.ok
    ? 'design-' + designCheck.issues[0].kind
    : base.kind === 'unsat'
      ? 'illegal'
      : observed.kind === 'unsat'
        ? 'incompatible'
        : 'compatible';
  return { policy, script, diagnosis, base, observed };
}
