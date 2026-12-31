// Post-unblinding timing check only. Each policy occupies each position once
// on one representative of every observed historical trace set.
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { compile } from './native.mjs';
import { materialize } from './targets.mjs';
import { archive, readStudy, cohorts } from './study.mjs';
import { detect } from './detect.mjs';
import { digest } from './ledger.mjs';

const manifest = JSON.parse(readFileSync(join(archive, 'manifest.json')));
const study = readStudy(archive, manifest.audit);
const names = ['sbs', 'triples', 'quads', 'answers', 'cells'];
const records = [];
for (const target of cohorts(study.cases).distinct) {
  const { group, module, i, p } = target;
  const { files, sha } = materialize(target);
  assert.equal(sha, p.source);
  const bin = compile(module, files);
  try {
    bin.run([study.frozen.paths[0]]);
    for (let round = 0; round < names.length; round++) {
      for (const method of names.slice(round).concat(names.slice(0, round))) {
        const ids = group.plans[0][method];
        const start = performance.now();
        const { rows } = bin.run(ids.map((k) => study.frozen.paths[k]));
        const elapsed = performance.now() - start;
        const before = performance.now();
        const failed = rows.filter((row, i) => row.some((n, j) => group.old[ids[i]][j] !== n)).length;
        const simpleMs = elapsed + performance.now() - before;
        const compare = performance.now();
        const result = detect(module, study.frozen.paths, ids, rows, group.rules, group.old);
        const diagnosisMs = elapsed + performance.now() - compare;
        assert.equal(failed, result.rawPaths);
        assert.equal(digest(rows), p.tests[method].digest);
        assert.deepEqual(result, p.tests[method].result);
        records.push({ i, round, method, simpleMs, diagnosisMs, observed: p.tests[method].digest });
      }
    }
  } finally {
    bin.close();
  }
}
console.log(JSON.stringify(records, null, 2));
