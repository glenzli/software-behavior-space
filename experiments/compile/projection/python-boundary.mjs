import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { captureBoundary } from '../python/adapter.mjs';
import { publishedPlan, readArchives } from './archives.mjs';
import { boundedControl, controlSeal } from './controls.mjs';

const workspace = fileURLToPath(new URL('../../../', import.meta.url));
const evidence = new URL('./python-boundary.json', import.meta.url);
const args = process.argv.slice(2);
const check = args[0] === '--check';
if (check) args.shift();
assert(args.length === 0 || (args.length === 2 && args[0] === '--seal'), '用法 python-boundary.mjs [--check] [--seal <plan sha>]');
const { plan, run } = readArchives(args[1] ?? publishedPlan);
const { spec, item: chosen, at: { revision, extraction } } = boundedControl(plan, 'python');
assert(extraction.ok && chosen.file === 'tools/raw-highlight-oracle/research_dng.py' && chosen.entry === '_orientation');
const [parameter] = extraction.ir.params;
const { rejection } = extraction.analysis;
assert.deepEqual(parameter.values, [0, 3, 5, 6]);
assert.equal(rejection.kind, 'ValueError');
const cases = spec.records.map(record => record.input);
const expected = { kind: 'python-exception-control', controlPlan: controlSeal, plan: plan.seal, run: run.seal, revision,
  source: extraction.sources, entry: chosen.entry, admitted: parameter.values,
  cases: cases.map(input => ({ input, observation: { kind: 'raised', type: 'ValueError',
    message: rejection.messagePrefix + input[parameter.name] } })) };
assert.deepEqual(expected.cases, spec.records);

if (check) {
  assert.deepEqual(JSON.parse(readFileSync(evidence, 'utf8')), expected, '方向异常录制与封存的源域不同');
} else {
  const parent = join(workspace, 'runs/compile/python');
  mkdirSync(parent, { recursive: true });
  const work = mkdtempSync(join(parent, 'boundary-'));
  const repo = join(process.env.SBS_REPO_ROOT ?? resolve(workspace, '..'), chosen.repo);
  const observed = await captureBoundary({ repo, revision, file: chosen.file, entry: chosen.entry, work, inputs: cases });
  const actual = { ...expected, cases: cases.map((input, index) => ({ input, observation: observed[index] })) };
  assert.deepEqual(actual, expected, '隔离原件的异常不同');
  writeFileSync(evidence, JSON.stringify(actual, null, 2) + '\n', { flag: 'wx' });
}
console.log(JSON.stringify({ status: check ? 'verified' : 'observed', cases: cases.length, valueErrors: cases.length }));
