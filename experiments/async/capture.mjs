import { join, resolve } from 'node:path';
import { mkdirSync, mkdtempSync } from 'node:fs';
import assert from 'node:assert/strict';
import { environment } from '../blind/native.mjs';
import { here, design, write, read, put, digest, get } from './archive.mjs';
import { build } from './native.mjs';
import { revisions, sources, catalog } from './source.mjs';
import { record, readTape } from './tape.mjs';
import { online, audit } from './online.mjs';
import { costs } from './update.mjs';

const runs = join(here, '../../runs');
mkdirSync(runs, { recursive: true });
const dir = process.argv[2] ? resolve(process.argv[2]) : mkdtempSync(join(runs, 'async-'));
mkdirSync(dir, { recursive: true });
console.log(dir);
const versions = revisions();
const frozen = { ...design(), environment: environment(), versions };
write(dir, 'protocol', frozen);
const receipts = {},
  audits = {};
let previous;
for (const v of versions) {
  const worker = build(sources(v));
  try {
    const channel = record(worker);
    const next = online(worker.meta, previous, channel.run);
    receipts[v.n] = put(dir, 'run-' + v.n, { meta: worker.meta, tape: channel.tape });
    console.log('online', v.n, next.model.selected, next.model.rule, costs(next.graph));
    previous = next;
  } finally {
    worker.close();
  }
}
write(dir, 'online', { protocol: digest(frozen), receipts });
assert.deepEqual(design().code, frozen.code);
previous = null;
for (const v of versions) {
  const text = sources(v);
  const receipt = get(dir, 'run-' + v.n, receipts[v.n]);
  assert.deepEqual(catalog(text), receipt.meta);
  const replay = readTape(receipt.tape);
  previous = online(receipt.meta, previous, replay.run);
  replay.done();
  const worker = build(text);
  let original;
  try {
    original = build(text, false);
    const channel = record(worker),
      plain = record(original);
    audit(channel.run, plain.run, previous.graph);
    audits[v.n] = put(dir, 'audit-' + v.n, { values: channel.tape, plain: plain.tape });
    console.log('audited', v.n);
  } finally {
    worker.close();
    original?.close();
  }
}
write(dir, 'manifest', { online: digest(read(dir, 'online')), audits });
