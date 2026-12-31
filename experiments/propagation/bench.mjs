import { join, resolve } from 'node:path';
import { mkdtempSync } from 'node:fs';
import { here, design, write } from './archive.mjs';
import { revisions, sources, catalog } from './source.mjs';
import { compile, withProbe } from './native.mjs';
import { extraCode, continuous, reduced } from './reuse.mjs';
import { environment } from '../blind/native.mjs';

const dir = process.argv[2]
  ? resolve(process.argv[2])
  : mkdtempSync(join(here, '../../runs/propagation-reuse-'));
const build = compile();
const versions = revisions(),
  trials = [];
console.log(dir);
try {
  for (let trial = 0; trial < 3; trial++) {
    const rows = [];
    const refs = ['slice', 'full', 'continuous'];
    const order = refs.slice(trial).concat(refs.slice(0, trial));
    let prior = {};
    for (const { n, sha } of versions) {
      const text = sources({ sha }),
        index = catalog(text),
        row = { n };
      for (const policy of order) {
        if (!rows.length && policy === 'slice') continue;
        await withProbe(build, text, policy !== 'continuous', async (request) => {
          const initial = await request([]);
          if (policy === 'continuous') {
            row[policy] = await continuous(request);
          } else {
            const { model, record } = await reduced(policy, prior[policy], index, initial, n, request);
            row[policy] = record;
            prior[policy] = model;
          }
        });
      }
      if (!rows.length) prior.slice = prior.full;
      rows.push(row);
    }
    trials.push(rows);
    console.log('completed', trial + 1);
  }
  write(dir, 'reuse', { ...design(), extra: extraCode(), environment: environment(), trials });
} finally {
  build.close();
}
