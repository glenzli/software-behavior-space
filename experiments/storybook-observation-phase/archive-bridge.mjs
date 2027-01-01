// Fixed archived mathematical input only. This does not extract or execute any app source.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { check } from '../../src/closure/certificate.mjs';
import { project } from '../../src/closure/project.mjs';
import { canonicalJSON, jsonDigest } from '../../src/transfer/challenge.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const path = new URL('../closure/receipts/book2.json', import.meta.url);
const originalSHA = 'e23c99d0ef6d2e332fc5de0443f7c15b8fb00e0d9632e321ca338e3ea6a83113';
const bytes = readFileSync(path);
assert.equal(sha(bytes), originalSHA, 'STALE_ARCHIVED_SOURCE_COVER');
const doc = JSON.parse(bytes);
const checked = check(doc.ir, doc);
assert.equal(checked.checked, true);
assert.equal(checked.liveRuntime, 'UNKNOWN');
const guard = { automatic: true, busy: false, hasCurrent: false };
const designs = Object.fromEntries(['controlled', 'opaque-current'].map(mode => {
  const t = doc.tables[mode];
  return [mode, project(doc.ir, t.contract, t.rows, guard)];
}));
const opaque = doc.tables['opaque-invoke'];
assert.throws(() => project(doc.ir, opaque.contract, opaque.rows, guard), /OPEN_RESPONSE_SET/);
assert.equal(sha(readFileSync(path)), originalSHA);
console.log(canonicalJSON({ checked, receiptSHA: originalSHA, irRef: jsonDigest(doc.ir), guard,
  designs, rejectedOpaqueProjection: 'OPEN_RESPONSE_SET', actualRuntime: 'UNKNOWN' }));
