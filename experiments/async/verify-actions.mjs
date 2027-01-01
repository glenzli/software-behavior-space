import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { evidence, read, here } from './archive.mjs';
import { benchmark } from './benchmark.mjs';
import { bundle, file } from './explorer/build.mjs';

const saved = read(evidence, 'benchmark');
assert.deepEqual(benchmark(evidence, evidence, saved), saved);
assert.equal(readFileSync(file, 'utf8'), bundle(), 'stale visual evidence');
console.log(
  'Verified operator tables, timing records, five-step native traces, both symmetry classes and viewer.',
);
if (process.argv[2] === '--live') {
  const log = execFileSync(process.execPath, [join(here, 'measure.mjs')], {
    encoding: 'utf8',
    timeout: 480000,
  });
  const dir = log.split('\n')[0];
  console.log(log);
  const fresh = benchmark(evidence, dir);
  for (const r of fresh) {
    const old = saved.find((x) => x.n === r.n);
    assert.deepEqual(r.symbolic, old.symbolic);
    console.log('Measured', r.n, 'native / abstract ms', r.depths.at(-1).nativeMs, r.depths.at(-1).tableMs);
  }
  const traces = (base) =>
    read(base, 'native-cost').versions.map((r) => [
      r.model,
      ...r.times.map((t) => t.trace),
      ...r.reduced.map((t) => t.results),
    ]);
  assert.deepEqual(traces(dir), traces(evidence));
}
