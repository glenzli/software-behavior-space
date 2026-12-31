import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { revisions } from './revisions.mjs';
import { loadData, collectorIdentity, saveSnapshot } from './storage.mjs';

const root = fileURLToPath(new URL('../../../runs/', import.meta.url));
mkdirSync(root, { recursive: true });
const dir = mkdtempSync(resolve(root, 'versions-'));
const runner = fileURLToPath(new URL('collect.mjs', import.meta.url));
const invoke = (rev, mode) =>
  execFileSync(
    process.execPath,
    ['--experimental-transform-types', '--disable-warning=ExperimentalWarning', runner, dir, rev, mode],
    { stdio: 'inherit' },
  );
const source = collectorIdentity();
console.log(dir);
for (const id of revisions) invoke(id, 'collect');
const inputs = revisions.flatMap((id) =>
  loadData(dir, id.slice(0, 7)).files.map((f) => ({ from: id.slice(0, 7), ...f })),
);
writeFileSync(resolve(dir, 'artifacts.json'), JSON.stringify(inputs), { flag: 'wx' });
for (const id of revisions) invoke(id, 'read');
saveSnapshot(dir, source);
