import assert from 'node:assert/strict';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { solve, check } from '../../src/region/solve.mjs';
import { validate } from './audit.mjs';
import { helper, entry } from './manifest.mjs';
import { resolve } from './plan.mjs';
import { verifySeal } from './seal.mjs';

// The only modeled action is a pure read. Its observation is acceptance of the
// requirement on this input, not the Boolean returned by the implementation.
export function inspect(data, anchor, online) {
  verifySeal(data, anchor);
  validate(data, anchor, online, 'online');
  const regions = {};
  for (const name of data.spec.targets) {
    const trial = online.trials[name];
    const output = resolve(data.estimates[name].decision, data.old.run.observations, trial.run.observations);
    assert.deepEqual(output, trial.output);
    assert(output.eligible, '复采与模型冲突，不能签发区域结论');
    const prefix = data.cuts[name].ir.declarations.find(d => d.id === helper + '#PLACEHOLDER_PREFIX');
    assert(prefix?.kind === 'const' && typeof prefix.value === 'string', '来源前缀不可读');
    const states = data.spec.rows.map(({ id, args: [source, role, printOnly], category }, i) => {
      const answer = output.rows[i];
      const kind = answer.via === 'unknown' ? 'unknown' : answer.satisfies ? 'pass' : 'bad';
      const edge = kind === 'pass' ? { action: entry, kind, to: id } : { action: entry, kind };
      return { id, edges: [edge], fields: { category, role, printOnly, prefix: source.startsWith(prefix.value) } };
    });
    const graph = { identity: jsonDigest({ anchor, binding: trial.binding, witness: trial.run.observations }),
      actions: [entry], states };
    const coarse = ['category', 'role', 'printOnly'];
    function project(observe) {
      const query = { horizon: 1, observe };
      const cert = solve(graph, query);
      check(graph, query, cert);
      return { digest: jsonDigest(cert), coverage: cert.coverage,
        collision: cert.blocks.find(block => block.verdict === 'mixed')?.collision ?? null,
        leastCost: cert.projections.leastCost, minimal: cert.projections.minimal.map(p => p.fields) };
    }
    const first = project(coarse);
    const refined = project([...coarse, 'prefix']);
    assert.deepEqual(first.minimal, refined.minimal);
    regions[name] = { coarse: { coverage: first.coverage, collision: first.collision, digest: first.digest }, refined };
  }
  return regions;
}
