// Run in a fresh process per version. Replay every purchased path, including
// paths duplicated across methods. The measured action counts thus match the
// logged suites; selecting the tests is independent of the verification run.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { loadPaint, paintRoot, hash } from '../load.mjs';
import { controlledIO } from '../port.mjs';
import { inspectRevision } from './revisions.mjs';
import { runTrace, capabilities } from './replay.mjs';
import { word, site, key } from './schedule.mjs';
import { loadData, read } from './storage.mjs';
import { cost } from './policies.mjs';
import { projection } from './port.mjs';

const [dir, rev] = process.argv.slice(2);
const id = rev.slice(0, 7);
const record = loadData(dir, id);
const info = inspectRevision(rev);
assert.deepEqual(record.meta, info);
const api = await loadPaint(paintRoot, rev, info.serial);
assert.deepEqual(api.evidence, record.evidence);
const suites = loadData(dir, 'suites')[id];
const methods = {};
await controlledIO(async (select) => {
  for (const [name, paths] of Object.entries(suites)) {
    assert.deepEqual(await capabilities(api, select), record.caps);
    let queries = 0;
    for (const token of paths) {
      const path = word(token);
      const { log } = await runTrace(api, select, path);
      for (let i = 1; i <= path.length; i++) {
        const prefix = path.slice(0, i),
          k = key(prefix);
        assert.equal(!!site(prefix), Object.hasOwn(log, k), k);
        if (log[k]) {
          assert.deepEqual(log[k], record.log[k], k);
          queries++;
        }
      }
    }
    methods[name] = { ...cost(paths.map(word)), queries };
  }
});
const archive = read(resolve(dir, 'artifacts.json'));
const prior = loadData(dir, 'read-' + id);
assert.equal(prior.length, archive.length);
for (const [i, input] of archive.entries()) {
  const before = prior[i],
    bytes = Buffer.from(input.bytes, 'base64');
  assert.equal(hash(bytes), input.digest);
  assert.equal(before.recipe, input.recipe);
  assert.equal(before.from, input.from);
  if (!before.accepted) {
    await assert.rejects(api.decodeProject(new Blob([bytes])), (e) => e.message === before.reason);
    continue;
  }
  const doc = await api.decodeProject(new Blob([bytes]));
  const second = await api.decodeProject(new Blob([bytes]));
  assert.equal(
    ['layer', 'checked', 'style'].every((k) => projection(doc)[k] === input.expected[k]),
    before.same,
  );
  assert.equal(input.origin ? doc.projectId === input.origin : null, before.identity);
  assert.equal(doc.projectId ? doc.projectId === second.projectId : null, before.stableId);
}
api.checkSources();
console.log(JSON.stringify({ id, methods, files: archive.length }));
