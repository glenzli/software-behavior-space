import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { archive, processArchive, raw, refs, config } from './study.mjs';
import { hash } from '../load.mjs';
const args = process.argv.slice(2);
const dir = resolve(args.find((arg) => !arg.startsWith('--')) ?? archive);
const findings = processArchive(dir);
console.log('Recomputed', Object.keys(findings).length, 'Paint snapshots');
if (args.includes('--live') || args.includes('--historical')) {
  const { capture } = await import('./bundle.mjs');
  for (const ref of refs) {
    if (ref === 'worktree' && !args.includes('--live')) continue;
    const previous = raw(dir, ref),
      fresh = capture(ref, config);
    assert.deepEqual(fresh.source, previous.source);
    assert.deepEqual(fresh.compiler, previous.compiler);
    assert.equal(fresh.bundle, previous.bundle);
    assert.equal(fresh.chromium, previous.chromium);
    assert.equal(fresh.playwright, previous.playwright);
    assert.deepEqual(fresh.hints, previous.hints);
    assert.equal(hash(JSON.stringify(fresh.data)), hash(JSON.stringify(previous.data)));
    console.log('Replayed', ref);
  }
}
