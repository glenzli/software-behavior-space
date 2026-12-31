import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { loadPaint, paintRoot, hash } from '../load.mjs';
import { controlledIO } from '../port.mjs';
import { capabilities, runTrace } from './replay.mjs';
import { inspectRevision } from './revisions.mjs';
import { schedule, key, maximal } from './schedule.mjs';
import { projection } from './port.mjs';

const [dir, rev, mode] = process.argv.slice(2);
const tag = rev.slice(0, 7);
const meta = inspectRevision(rev);
const api = await loadPaint(paintRoot, rev, meta.serial);
const save = (name, data) =>
  writeFileSync(resolve(dir, name + '.json.gz'), gzipSync(JSON.stringify(data)), { flag: 'wx' });
if (mode === 'collect') {
  await controlledIO(async (select) => {
    const caps = await capabilities(api, select);
    const { queries } = schedule(caps, 8);
    const paths = maximal(queries);
    const log = {};
    for (const path of paths) {
      const data = await runTrace(api, select, path);
      for (const [k, v] of Object.entries(data.log)) {
        if (log[k]) assert.deepEqual(log[k], v, k);
        else log[k] = v;
      }
    }
    assert.equal(Object.keys(log).length, queries.length);
    for (const p of queries) assert.ok(log[key(p)]);
    const files = [];
    for (const recipe of [
      'edit start ok',
      ...(caps.plans ? ['toggle edit start ok'] : []),
      ...(caps.style ? ['style edit start ok'] : []),
    ]) {
      const t = await runTrace(api, select, recipe.split(' '));
      const file = t.file;
      files.push({
        recipe,
        bytes: file.toString('base64'),
        digest: hash(file),
        origin: t.projectId ?? null,
        expected: t.log[recipe],
      });
    }
    api.checkSources();
    const actions = paths.reduce((sum, p) => sum + p.length, 0);
    save(tag, {
      meta,
      evidence: api.evidence,
      caps,
      paths: paths.length,
      actions,
      races: paths.filter((p) => p.at(-1) === 'race').length,
      files,
      log,
    });
    console.log(tag, paths.length, 'paths', actions, 'actions', queries.length, 'unique queries');
  });
} else if (mode === 'read') {
  const inputs = JSON.parse(readFileSync(resolve(dir, 'artifacts.json')));
  const results = [];
  for (const { from, recipe, bytes, digest, origin, expected } of inputs) {
    const raw = Buffer.from(bytes, 'base64');
    assert.equal(hash(raw), digest);
    const decode = () => api.decodeProject(new Blob([raw]));
    let first, second;
    try {
      first = await decode();
      second = await decode();
    } catch (e) {
      if (first || !/(版本|支持)/.test(e.message)) throw e;
      results.push({ from, recipe, format: expected.format, accepted: false, reason: e.message });
      continue;
    }
    const observed = projection(first);
    const same = ['layer', 'checked', 'style'].every((k) => observed[k] === expected[k]);
    const identity = origin ? first.projectId === origin : null;
    const stableId = first.projectId ? first.projectId === second.projectId : null;
    results.push({ from, recipe, format: expected.format, accepted: true, same, identity, stableId });
  }
  api.checkSources();
  save('read-' + tag, results);
} else throw new Error('collect or read required');
