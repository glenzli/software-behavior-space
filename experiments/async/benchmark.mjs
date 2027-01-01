import assert from 'node:assert/strict';
import { digest, read, get, write, evidence } from './archive.mjs';
import { benchmarkCode } from './performance.mjs';
import { history } from './replay.mjs';
import { infer, apply, describe, specification } from './operators.mjs';
import { countWords } from './compose.mjs';
import { representatives, auditOrbits, automorphisms, typesFromTraining, weak } from './symmetry.mjs';
import { suite } from './external.mjs';
import { pathToFileURL } from 'node:url';

function median(samples) {
  return samples.slice().sort((a, b) => a - b)[Math.floor(samples.length / 2)];
}
function measure(count, fn) {
  for (let n = 0; n < 3; n++) fn();
  let sum = 0,
    ms = [];
  for (let j = 0; j < 5; j++) {
    const begin = performance.now();
    for (let i = 0; i < count; i++) sum += fn();
    ms.push((performance.now() - begin) / count);
  }
  assert.ok(sum);
  return { repeats: count, ms };
}
export function benchmark(dir, records = dir, timing = null) {
  const native = read(records, 'native-cost');
  assert.equal(native.code, benchmarkCode());
  const expected = specification(),
    results = [];
  const snapshots = new Map(Array.from(history(dir), ({ v, actual }) => [v.n, { v, actual }]));
  for (const log of native.versions) {
    const { v, actual } = snapshots.get(log.n);
    assert.equal(v.sha, log.sha);
    const machine = infer(actual.mapped);
    assert.equal(log.model, digest(describe(machine)));
    const training = median(log.learning);
    const types = typesFromTraining(get(records, 'cost-' + v.n + '-3', log.times[2].trace));
    const summary = {
      n: v.n,
      training,
      types,
      edges: machine.table.size,
      cond: machine.conditional,
      conflicts: machine.overlap,
      groups: [],
      depths: [],
    };
    for (const trial of log.times) {
      const { depth } = trial;
      const items = suite(depth),
        lines = get(records, 'cost-' + v.n + '-' + depth, trial.trace);
      assert.equal(digest(items), trial.workload);
      const predictions = apply(machine, items);
      const result = apply(expected, items);
      const diffs = lines.filter((line, i) => line.toUpperCase() !== predictions[i]).length;
      const violated = lines.filter((line, i) => line.toUpperCase() !== result[i]).length;
      const count = countWords(expected, machine, depth);
      assert.equal(Number(count.total), items.length);
      assert.equal(diffs, 0, 'learned table disagreed with held-out code');
      assert.equal(Number(count.fail), violated, 'product count');
      const micro =
        timing?.find((r) => r.n === v.n)?.depths[depth - 1]?.micro ??
        measure(Math.ceil(50000 / items.length), () => {
          const out = apply(machine, items);
          return out.length + out[0].length;
        });
      const nativeMs = median(trial.ms),
        tableMs = median(micro.ms);
      const row = {
        depth,
        size: items.length,
        violated,
        diffs,
        count,
        nativeMs,
        micro,
        tableMs,
        breakEven: nativeMs > tableMs ? Math.ceil((training * items.length) / (nativeMs - tableMs)) : null,
      };
      summary.depths.push(row);
      if (depth === 5) {
        const map = new Map(items.map(({ script, schedule }, i) => [schedule + script, lines[i]]));
        for (const [j, classes] of [weak, types].entries()) {
          const reps = representatives(depth, classes);
          const sample = log.reduced[j];
          assert.equal(digest(reps), sample.workload);
          assert.equal(digest(reps.map((r) => map.get(r.schedule + r.script))), sample.results);
          const group = automorphisms(machine, classes);
          const goal = automorphisms(expected, classes);
          assert.deepEqual(goal, group);
          const check = auditOrbits(items, lines, depth, classes);
          const mismatched = apply(machine, reps)
            .map((s, k) => (s !== apply(expected, [reps[k]])[0] ? reps[k].weight : 0))
            .reduce((n, k) => n + k, 0);
          assert.equal(mismatched, violated);
          summary.groups.push({ order: group.length, ...check, nativeMs: median(sample.ms), mismatched });
        }
      }
    }
    summary.symbolic = countWords(expected, machine, 20);
    results.push(summary);
  }
  return results;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--check')) {
    const saved = read(evidence, 'benchmark');
    assert.deepEqual(benchmark(evidence, evidence, saved), saved);
    console.log('Verified native traces, learned actions, symmetry classes and product counts.');
  } else write(evidence, 'benchmark', benchmark(evidence));
}
