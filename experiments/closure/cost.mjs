// One serial accounting pass. Excludes this Node process startup and static imports.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { original } from '../../src/closure/source.mjs';
import { extract } from '../../src/closure/frontend.mjs';
import { modes } from '../../src/closure/domain.mjs';
import { partition } from '../../src/closure/partition.mjs';
import { certify, check } from '../../src/closure/certificate.mjs';
import { occurrence, support } from '../../src/closure/compare.mjs';
import { project } from '../../src/closure/project.mjs';
import { prepare } from './native.mjs';

const reference = JSON.parse(readFileSync(new URL('evidence.json', import.meta.url))).book2;
const ms = {};
let start = performance.now();
function mark(stage) {
  const end = performance.now();
  ms[stage] = Number((end - start).toFixed(2));
  start = end;
}
const raw = original('book2');
mark('readGit');
const ir = extract(raw);
mark('frontend');
const tables = Object.fromEntries(modes.map(mode => [mode, partition(ir, mode)]));
mark('partition');
const doc = certify(ir, tables);
assert.equal(doc.seal, reference.seal);
mark('issueIncludingCheck');
assert(check(ir, doc).checked);
mark('recheckSameIR');
for (const mode of modes) {
  assert.deepEqual(support(doc.tables[mode]), reference.support[mode]);
  for (const event of ['invoke', 'current', 'delete']) {
    assert.deepEqual(occurrence(doc.tables[mode], event), reference.occurrence[mode][event]);
  }
}
const table = doc.tables.controlled;
const design = project(ir, table.contract, table.rows);
mark('supportEventsAndProjection');
const requests = ['release', 'preserve'].flatMap(name =>
  ['--request', 'experiments/closure/requests/' + name + '.json']);
const evaluated = execFileSync('python3', ['-I', '-S', '-B', 'scripts/evaluate.py', '--design', '-', ...requests],
  { cwd: new URL('../../', import.meta.url), input: JSON.stringify(design), timeout: 12000 });
assert.equal(JSON.parse(evaluated).seal, reference.rules[0].seal);
mark('pythonDesignAndProof');
const run = prepare(raw);
mark('fixturePreparation');
const points = reference.records.slice(0, reference.representatives);
assert.equal(points.length, tables.controlled.length);
for (const { input, actual } of points) assert.deepEqual(await run(input), actual);
mark('isolatedRepresentatives');
console.log(JSON.stringify({ source: doc.seal, node: process.version, calls: points.length, ms }));
