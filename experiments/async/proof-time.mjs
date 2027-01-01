import { formula } from './logic.mjs';
import { compile, prove, image } from '../../src/contracts/relations.mjs';
import { checkProof } from '../../src/contracts/check-proof.mjs';
import { read, evidence, write } from './archive.mjs';
import { compareMachines, verifyInvariant } from './invariant.mjs';
import { infer, specification } from './operators.mjs';
import { history } from './replay.mjs';
import assert from 'node:assert/strict';
import { environment } from '../blind/native.mjs';
function measure(repeats, fn) {
  for (let k = 0; k < 25; k++) fn(k % 2 === 0);
  const runs = [];
  let checksum = 0;
  for (let i = 0; i < 7; i++) {
    const time = performance.now();
    for (let k = 0; k < repeats; k++) checksum += Number(fn(k % 2 === 0));
    runs.push(((performance.now() - time) * 1000) / repeats);
  }
  assert.ok(checksum > 0);
  return { repeats, us: runs, median: [...runs].sort((a, b) => a - b)[3] };
}
// Give the scan both terminal rows precomputed. It pays no re-compilation.
function scanPair(p, id) {
  const rows = p.layers.map(({ guard, clauses }) =>
    [false, true].map((on) =>
      p.states.map((from) =>
        p.states.reduce(
          (mask, to, j) =>
            guard(from, to) && clauses.every((c) => (!on && c.id === id) || c.accept(from, to))
              ? mask | (1 << j)
              : mask,
          0,
        ),
      ),
    ),
  );
  const root = 1 << p.states.indexOf(p.initial);
  return (on) => {
    let set = root;
    for (let i = 0; i < rows.length; i++) set = image(set, rows[i][Number(on)]);
    return set === 0;
  };
}
const sample = read(evidence, 'public-sample').find((t) => t.script === 'AB!' && t.schedule === 'held');
const p = formula('latest', sample.script, sample.samples);
const core = measure(1200, () => checkProof(p, prove(p)));
const machine = infer(Array.from(history(evidence, { until: 493 })).at(-1).actual.mapped);
const spec = specification();
const invariant = measure(300, () => verifyInvariant(spec, machine, compareMachines(spec, machine)));
const rows = [];
for (const size of [4, 64, 1024, 4096]) {
  const script = 'A!'.repeat((size - 4) / 2) + 'AB!';
  const samples = [];
  samples[script.length] = { query: 'A' };
  const condition = formula('latest', script, samples);
  const id = script.length + '.observed.query';
  const start = performance.now();
  const solver = compile(condition);
  const buildMs = performance.now() - start;
  const joins = solver.set(id, false);
  const scan = scanPair(condition, id);
  const tree = (on) => {
    solver.set(id, on);
    return !solver.possible();
  };
  for (const enabled of [true, false]) assert.ok(scan(enabled) === enabled && tree(enabled) === enabled);
  const rounds = Math.max(600, Math.min(30000, Math.ceil(2000000 / size)));
  rows.push({ size, joins, buildMs, scan: measure(rounds, scan), tree: measure(rounds, tree) });
}
const record = { environment: environment(), core, invariant, rows };
write(process.argv[2] ?? evidence, 'proof-time', record);
console.table(rows.map((r) => [r.size, r.joins, r.buildMs, r.scan.median, r.tree.median]));
console.log('us per proof + check', core.median, invariant.median);
