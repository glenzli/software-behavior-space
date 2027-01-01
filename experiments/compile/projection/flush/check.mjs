import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { executeIR } from '../../../../src/compile/ir.mjs';
import { solveContract } from '../../../../src/compile/obligations.mjs';
import { analyzeProjection } from '../analyze.mjs';

const literal = value => ['lit', value];
const variable = name => ['var', name];
const source = readFileSync(new URL('source.py', import.meta.url), 'utf8');
const frontend = fileURLToPath(new URL('frontend.py', import.meta.url));
const saved = new URL('evidence.json', import.meta.url);
const points = [false, true].flatMap(draft => [false, true].flatMap(dirty => [false, true].map(parity => ({ draft, dirty, parity }))));

function extract(text, inputs = []) {
  return JSON.parse(execFileSync('python3', ['-I', '-S', '-B', frontend], {
    input: JSON.stringify({ source: text, inputs }), encoding: 'utf8', timeout: 5000, maxBuffer: 100000,
    env: { PATH: process.env.PATH ?? '/usr/bin:/bin', LANG: 'C.UTF-8' },
  }));
}

const actual = extract(source, points);
const expectedEvent = ['if', variable('pre.dirty'), ['if', variable('pre.draft'), literal('OK1'), literal('OK0')], literal('OK∅')];
const contract = { format: 'sbs.compile-contract/1', state: actual.ir.state, params: [], result: 'string', requires: literal(true),
  ensures: [{ id: 'response_and_log', expr: ['eq', variable('result'), expectedEvent] },
    { id: 'keep_draft', expr: ['eq', variable('pre.draft'), variable('post.draft')] },
    { id: 'clear_dirty', expr: ['eq', variable('post.dirty'), literal(false)] },
    { id: 'toggle_parity', expr: ['eq', variable('post.parity'), ['not', variable('pre.parity')]] }],
  observe: { coarse: { draft: variable('pre.draft') }, fine: { answer: variable('result') } } };
const verdict = solveContract(contract, actual.ir, { cells: 8, native: 0 });
assert.equal(verdict.verdict, 'holds-in-model');
for (const row of actual.rows) {
  const token = row.result + (row.journal.length ? String(Number(row.journal[0])) : '∅');
  assert.deepEqual(executeIR(actual.ir, row.initial), { kind: 'ok', result: token, effects: [], state: row.state });
}
const controls = [
  { id: 'omit-append', source: source.replace('journal.append(draft)', 'pass') },
  { id: 'wrong-guard', source: source.replace('if dirty:', 'if draft:') },
].map(({ id, source }) => {
  const { ir } = extract(source);
  const control = solveContract(contract, ir, { cells: 8, native: 0 });
  assert.equal(control.verdict, 'model-counterexample');
  return { id, verdict: control.verdict, counterexample: control.witness.counterexample };
});

function stableProjection(ir) {
  const { timing, ...report } = analyzeProjection({ actions: [{ id: 'flush', closed: true, ir }], observe: ['draft'] });
  return report;
}
const ignoreLog = stableProjection({ ...actual.ir, expr: literal('OK') });
const withLog = stableProjection(actual.ir);
assert.deepEqual([ignoreLog.classes, withLog.classes], [2, 4]);
assert.deepEqual(withLog.dropped, ['parity']);
const { initial, steps } = withLog.distinguish.witness;
assert.equal(steps.length, 1);
const recorded = Object.fromEntries(Object.entries(initial).map(([side, state]) => {
  const row = actual.rows.find(entry => Object.entries(state).every(([key, value]) => entry.initial[key] === value)
    && !entry.initial.parity);
  assert(row);
  return [side, row];
}));
assert.deepEqual([recorded.left.result, recorded.right.result], ['OK', 'OK']);
assert.notDeepEqual(recorded.left.journal, recorded.right.journal);
const result = { kind: 'synthetic-fresh-local-journal', sourceSha256: createHash('sha256').update(source).digest('hex'),
  ...actual, verdict: verdict.verdict, ignoreLog, withLog, witness: recorded, controls };
const args = process.argv.slice(2);
assert(args.length === 0 || (args.length === 1 && args[0] === '--check'));
if (args.length) assert.deepEqual(JSON.parse(readFileSync(saved, 'utf8')), result);
else writeFileSync(saved, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ rawPythonInputs: actual.rows.length, classes: [ignoreLog.classes, withLog.classes],
  fieldsWithLog: withLog.retained, controls: controls.length }));
