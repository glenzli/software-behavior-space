import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { test } from 'node:test';
import { compile } from './adapter.mjs';
import { executeIR } from '../../../src/compile/ir.mjs';

const config = JSON.parse(readFileSync(new URL('../cohort.json', import.meta.url), 'utf8'));
const repos = process.env.SBS_REPO_ROOT ?? fileURLToPath(new URL('../../../../', import.meta.url));
const work = fileURLToPath(new URL('../../../runs/compile/python/', import.meta.url));

async function extract(id) {
  const { repo, file, entry, revisions } = config.cases.find(row => row.id === id);
  const results = [];
  for (const revision of revisions) results.push(await compile({ repo: join(repos, repo), revision, file, entry, work }));
  return results;
}

test('the finite RAW orientation source domain excludes the exception path', async () => {
  const revisions = await extract('shadow_orientation');
  for (const { ok, ir, analysis, sources } of revisions) {
    assert(ok);
    assert.deepEqual(ir.params[0].values, [0, 3, 5, 6]);
    assert.equal(sources[0].line, 159);
    assert.equal(analysis.rejection.line, 162);
    assert.equal(analysis.rejection.kind, 'ValueError');
    for (const { input, output } of analysis.table) assert.equal(executeIR(ir, { libraw_orientation: input }).result, output);
    for (const libraw_orientation of [1, 2, false, 5.2]) assert.equal(executeIR(ir, { libraw_orientation }).kind, 'unknown');
  }
});

test('the dynamic camera matrix remains outside the associated scalar subset', async () => {
  const [row] = await extract('shadow_matrix');
  assert.equal(row.ok, false);
  assert(row.analysis.calls.some(call => call.callee === '_inverse_3x3'));
  assert(row.analysis.reads.some(read => read.object === 'mosaic'));
});
