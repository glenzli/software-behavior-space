import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { read, evidence, here } from './archive.mjs';
import { history, summary } from './replay.mjs';
import { designs, evaluateDesign, materialize } from './bridge.mjs';
import { design, check } from './contract.mjs';
import { proofs } from './proofs.mjs';

const flag = process.argv[2];
if (flag && !['--live', '--source'].includes(flag)) throw Error('expected --live or --source');
const saved = read(evidence, 'summary');
function verify(dir) {
  const result = summary(dir, { source: !!flag });
  assert.deepEqual(result, saved);
  const expected = designs();
  expected.versions = {};
  for (const tick of history(dir)) {
    const { v, actual } = tick;
    const row = result.rows.find((r) => r.n === v.n);
    assert.equal(row.errors.all, 0);
    assert.equal(row.rebuildErrors.all, 0);
    assert.equal(row.held.byPolicy.learned.unsafe, 0);
    expected.versions[v.n] = evaluateDesign(actual);
    if (v.n === 353) {
      const fixtures = materialize(actual).filter((t) => ['AB!', 'AX!', 'A!B!'].includes(t.script));
      assert.deepEqual(fixtures, read(evidence, 'public-sample'));
      assert.ok(fixtures.some((t) => check(design(), t).verdict === 'fail'));
    }
  }
  assert.deepEqual(expected, read(evidence, 'contracts'));
  console.log(
    'Verified',
    result.rows.length,
    'snapshots,',
    result.held * result.rows.length,
    'checkpoint challenges and both external contracts.',
  );
}
verify(evidence);
assert.deepEqual(proofs(evidence), read(evidence, 'proofs'));
console.log('Checked satisfiability, irreducible cores, witnesses and finite invariants.');
if (flag === '--live') {
  const runs = join(here, '../../runs');
  mkdirSync(runs, { recursive: true });
  const dir = mkdtempSync(join(runs, 'async-live-'));
  execFileSync(process.execPath, [join(here, 'capture.mjs'), dir], { stdio: 'inherit' });
  verify(dir);
  assert.deepEqual(read(dir, 'online').receipts, read(evidence, 'online').receipts);
  assert.deepEqual(read(dir, 'manifest').audits, read(evidence, 'manifest').audits);
  console.log('Fresh native requests and observations match the recorded evidence.');
}
