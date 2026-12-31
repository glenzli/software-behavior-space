import { join, resolve } from 'node:path';
import { mkdirSync, mkdtempSync } from 'node:fs';
import assert from 'node:assert/strict';
import { environment } from '../blind/native.mjs';
import { revisions, sources, catalog } from './source.mjs';
import { design, here, write, read, put, digest } from './archive.mjs';
import { compile, withProbe } from './native.mjs';
import { online } from './online.mjs';
import { audit } from './audit.mjs';

const runs = join(here, '../../runs');
mkdirSync(runs, { recursive: true });
const dir = process.argv[2] ? resolve(process.argv[2]) : mkdtempSync(join(runs, 'propagation-'));
mkdirSync(dir, { recursive: true });
console.log(dir);
const versions = revisions();
const protocol = { ...design(), versions, environment: environment() };
write(dir, 'protocol', protocol);
const build = compile();
try {
  let previous;
  const receipts = {};
  for (const v of versions) {
    const texts = sources(v);
    const { record, models } = await withProbe(build, texts, true, (request) =>
      online({ request, version: v.n, catalog: catalog(texts), previous }),
    );
    previous = models;
    receipts[v.n] = put(dir, 'run-' + v.n, record);
    console.log(
      'committed online',
      v.n,
      Object.entries(record.runs)
        .map(([arm, r]) => arm + ' ' + r.checks.length)
        .join(', '),
    );
  }
  write(dir, 'online', { protocol: digest(protocol), receipts });
  const ledger = read(dir, 'online');
  assert.deepEqual(design(), { code: protocol.code, workload: protocol.workload });
  const audits = {};
  for (const v of versions) {
    const result = await withProbe(build, sources(v), false, (request) => audit(request, v.n));
    audits[v.n] = put(dir, 'audit-' + v.n, result);
    console.log('audited', v.n, result.ms + 'ms');
  }
  write(dir, 'manifest', { online: digest(ledger), audits });
} finally {
  build.close();
}
