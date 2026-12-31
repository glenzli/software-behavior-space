import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import { hash } from '../load.mjs';

export const here = fileURLToPath(new URL('.', import.meta.url));
export const root = resolve(here, '../../..');
export const archive = resolve(here, 'evidence');
export function codeHashes() {
  const files = [
    'experiments/paint/load.mjs',
    'experiments/paint/versions/revisions.mjs',
    'src/refinement/learn.mjs',
    'src/refinement/table.mjs',
    'scripts/verify-discovery.mjs',
  ];
  for (const folder of [here, resolve(root, 'src/discovery')])
    for (const name of readdirSync(folder))
      if (name.endsWith('.mjs')) files.push(relative(root, resolve(folder, name)));
  return Object.fromEntries(files.sort().map((p) => [p, hash(readFileSync(resolve(root, p)))]));
}
export const readData = (dir, name) => JSON.parse(gunzipSync(readFileSync(resolve(dir, name))));
export const readJSON = (dir, name) => JSON.parse(readFileSync(resolve(dir, name), 'utf8'));
export function write(dir, name, value) {
  const bytes = name.endsWith('.gz')
    ? gzipSync(JSON.stringify(value))
    : Buffer.from(JSON.stringify(value, null, 2) + '\n');
  writeFileSync(resolve(dir, name), bytes, { flag: 'wx' });
  return hash(bytes);
}
export function small({ findings, changes }) {
  return {
    versions: findings.map(
      ({
        ref,
        train,
        audit,
        cost,
        candidates,
        changing,
        inventory,
        access,
        writes,
        entry,
        acceptance,
        history,
      }) => ({
        ref,
        train,
        audit,
        cost,
        candidates,
        changing,
        ...inventory.summary,
        reference: inventory.audit,
        access: access.scores,
        write: writes.scores,
        unresolved: access.unresolved,
        entry: Object.fromEntries(
          Object.entries(entry).map(([k, r]) => [
            k,
            { train: r.train, audit: r.audit, features: r.fit.table?.features },
          ]),
        ),
        matrix: acceptance.panel,
        row: acceptance.row,
        meta: acceptance.meta,
        history,
      }),
    ),
    changes: changes.map(({ reused, ...r }) => r),
  };
}
