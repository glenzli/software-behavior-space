import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { measure } from '../experiments/prospective/measure.mjs';

const base = new URL('../experiments/prospective/', import.meta.url);
const supplement = fileURLToPath(new URL('supplement/', base));
const anchor = 'd8e360ef9a9a496cc984c4837f0bb44070b029a497eed82ff167039a925c0017';

test('measurement independently reproduces archive denominators, timings, and explicit audit boundary', async () => {
  const { warm, ...saved } = JSON.parse(await readFile(new URL('measurements.json', base), 'utf8'));
  const result = await measure();
  assert.deepEqual(result, saved);
  assert.deepEqual(await measure({ directory: supplement, seal: anchor }),
    { format: result.format, boundaries: result.boundaries, study: result.supplement });
  assert.equal(result.main.domains.real.comparable, 235);
  assert.equal(result.main.domains.real.strategies.issuedPlan.carry, 231);
  assert.equal(result.main.domains.controls.changesDespiteSameReturn, 1);
  assert.equal(result.main.time.selection.calls + result.main.domains.real.strategies.issuedPlan.carry
    + result.main.domains.controls.strategies.issuedPlan.carry, result.main.time.audit.calls);
  assert.equal(result.supplement.domains.real.deferred, 18);
  assert.equal(result.supplement.domains.real.comparable, 0);
  assert.equal(warm.samplesNs.length, 21);
  const measured = warm.samplesNs.toSorted((a, b) => a - b);
  assert.deepEqual(warm.quartilesNs, { q1: measured[5], median: measured[10], q3: measured[15] });
  await assert.rejects(measure({ directory: supplement, seal: 'b'.repeat(64) }), /锚点/);
  const directory = await mkdtemp(join(tmpdir(), 'sbs-prospective-measure-'));
  try {
    await Promise.all(['freeze', 'plan', 'run'].map((phase) =>
      copyFile(join(supplement, phase + '.json'), join(directory, phase + '.json'))));
    await assert.rejects(measure({ directory, seal: anchor }), /缺少 audit/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }

  const guard = JSON.parse(await readFile(new URL('guard-proof.json', base), 'utf8'));
  const source = await readFile(new URL(guard.file, base), 'utf8');
  assert.equal(createHash('sha256').update(source).digest('hex'), guard.sha256);
  assert.deepEqual([...source.matchAll(/^#print axioms ([\w.]+)$/gm)].map((row) => row[1]), Object.keys(guard.claims));
});
