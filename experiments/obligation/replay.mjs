import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { qualify } from '../../src/feedback/typescript/frontend.mjs';
import { prepare } from '../../src/feedback/typescript/native.mjs';

const reviewed = 'c9d93aa7c5fb32ca10fa59034d977f6964ad77ceee0ac772d58ddc5994fa1e50';

async function read() {
  const parts = [];
  let size = 0;
  for await (const bytes of process.stdin) {
    size += bytes.length;
    assert(size <= 160_000, 'replay input is too large');
    parts.push(bytes);
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}

async function replay(input) {
  assert(/^v24\./.test(process.version) && typeof input.bytes === 'string');
  const bytes = Buffer.from(input.bytes, 'base64');
  assert.equal(bytes.toString('base64'), input.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), reviewed, 'exact Storybook book2 required');
  assert(Array.isArray(input.paths) && input.paths.length === 5);
  const ids = new Set();
  for (const path of input.paths) {
    assert(typeof path.id === 'string' && /^[A-Za-z0-9-]{1,40}$/.test(path.id) && !ids.has(path.id));
    ids.add(path.id);
    assert(Array.isArray(path.actions) && path.actions.length > 0 && path.actions.length <= 102);
  }
  const q = qualify(bytes);
  assert.equal(q.sourceReceipt.sourceSHA, reviewed);
  assert.equal(q.sourceReceipt.variant, 'book2');
  assert.equal(q.sourceReceipt.suffixBytes, 0);
  const run = prepare(q);
  const paths = [];
  for (const path of input.paths) {
    // replay creates one session for the full word and drains it on exit.
    paths.push({ id: path.id, rows: await run.replay(path.actions) });
  }
  return { ir: q.ir, qualified: { ...q.sourceReceipt, node: process.version }, paths };
}

try {
  console.log(JSON.stringify(await replay(await read())));
} catch {
  console.log(JSON.stringify({ error: 'STORYBOOK_REPLAY_REFUSED' }));
  process.exitCode = 2;
}
