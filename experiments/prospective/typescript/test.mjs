import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { prepare } from './adapter.mjs';
import { discover, inspect } from './frontend.mjs';
import { evaluate, pack } from './evaluate.mjs';
import { inputs } from './inputs.mjs';

const project = fileURLToPath(new URL('../../../', import.meta.url));
const lab = path.resolve(project, '..');
const repo = path.join(lab, 'storybook-co-editor');
const require = createRequire(import.meta.url);
const ts = require(require.resolve('typescript', { paths: [repo, path.join(repo, 'app')] }));
const workRoot = path.join(project, 'runs', 'prospective', 'typescript');
mkdirSync(workRoot, { recursive: true });
const contract = { id: 'same-return-and-effects/v1', observations: ['return', 'effects'],
  maxSubjects: 40, maxInputs: 12, controls: true };

function cut(source, name = 'entry') {
  return inspect(ts, discover(ts, 'synthetic.ts', source), name);
}

test('rejects lexical shadowing by a namespace, bound global, and named function expression', () => {
  for (const source of [
    'namespace Math { export const round = 0; } function entry(x: number) { return Math.round(x); }',
    'const { Math } = { Math: { round: 0 } }; function entry(x: number) { return Math.round(x); }',
    'const entry = function shadowed(x: number) { return shadowed(x); };',
    'const value = 1; function entry(x: number) { if (x > value) return value; const value = 2; return value; }',
    'function entry(x: string) { return x.constructor; }',
    'function entry(x: number) { if(x>0) return 1; return Date.now(); }',
  ]) assert.notEqual(cut(source).effect, 'closed', source);
});

test('tracks the selected branch, default input, short circuit, and transitive reads', () => {
  const before = cut('const q=1; function entry(x=0 as number): number { if (x < 0) return 5; return x && q; }');
  assert.notEqual(before.effect, 'closed', 'untyped/default inference is outside the grammar');
  const left = cut('const q = 1; function entry(x: number = 0) { if (x < 0) return 5; return x && q; }');
  const right = cut('const q = 2; function entry(x: number = 0) { if (x < 0) return 5; return x && q; }');
  assert.notDeepEqual(left.units, right.units);
  for (const input of [-1, 0, undefined]) {
    const args = { args: [pack(input)] };
    assert.deepEqual(evaluate(left.units, 'entry', args).path, evaluate(right.units, 'entry', args).path);
  }
  const args = { args: [pack(1)] };
  assert.notDeepEqual(evaluate(left.units, 'entry', args).path, evaluate(right.units, 'entry', args).path);
  assert(!inputs(left.params, left.hints, 12).every(row => row.args[0].kind !== 'undefined'));
  const joint = inputs([{ domain: [['number']] }, { domain: [['string']] }], [5, 'case'], 12);
  assert(joint.some(row => row.args[0].value === 4 && row.args[1].value === ''));
});

test('the two Storybook baselines and the synthetic controls agree with original execution', async () => {
  const revisions = [
    ['857bd73165f70f0b90a3e9e1aaa1fbbd87646298', 10, 48],
    ['4fe815a23178940adcfdc9b62a56fcf6a785aff3', 145, 132],
  ];
  for (const [revision, count, runnableBoth] of revisions) {
    const work = mkdtempSync(path.join(workRoot, 'baseline-test-'));
    const { inventory, cases, run } = await prepare({ repo, base: revision, target: revision, scope: 'app/src', work, contract });
    assert.equal(inventory.counts.discovered, count);
    assert.equal(inventory.counts.realRunnableBoth, runnableBoth);
    for (const side of ['base', 'target']) {
      const field = side === 'base' ? 'before' : 'after';
      const chosen = cases.filter(row => row.kind === 'control' || (side === 'base' && row[field]?.runnable));
      const runDir = path.join(work, side);
      mkdirSync(runDir);
      const actual = await run({ side, work: runDir, ids: chosen.map(row => row.id) });
      assert.equal(actual.timing.originalRuns, chosen.filter(row => row[field]?.runnable).length);
      assert.deepEqual(actual.rows.map(row => row.id), chosen.map(row => row.id));
      for (const [index, row] of actual.rows.entries()) {
        if (chosen[index][field].runnable) assert.deepEqual(row.value, chosen[index][field].predicted);
        else assert.match(row.error, /unmodeled call/);
      }
    }
    const [same, different, opaque] = cases.filter(row => row.kind === 'control');
    assert.deepEqual(same.before.path, same.after.path);
    assert.notDeepEqual(different.before.path, different.after.path);
    assert.equal(opaque.after.runnable, false);
  }
});
