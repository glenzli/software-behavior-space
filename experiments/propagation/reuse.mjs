import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { advance, routes } from './online.mjs';
import { paths } from './cases.mjs';
import { measurement } from '../../src/versions/impact.mjs';
import { digest, here } from './archive.mjs';

export const extraCode = () =>
  digest(['reuse.mjs', 'bench.mjs'].map((f) => readFileSync(join(here, f), 'utf8')));

// Local to one version and one policy. Group *only* jobs with identical
// full checkpoints, arguments and operation. Keep different histories.
export function coalesce() {
  const seen = new Map();
  const representatives = [];
  function group(jobs) {
    const fresh = [];
    const ids = jobs.map((job) => {
      const key = JSON.stringify([job.op, job.before]);
      if (!seen.has(key)) {
        seen.set(key, job.id);
        representatives.push(job.id);
        fresh.push(job);
      }
      return seen.get(key);
    });
    return { ids, fresh };
  }
  return { group, representatives };
}

export function receipt(run, representatives) {
  const receipts = representatives.map((id) => {
    const { checked, ...value } = run.model.edges[id];
    return value;
  });
  return {
    count: representatives.length,
    hash: digest([run.queries, run.checks, representatives, receipts]),
  };
}

export async function reduced(policy, old, catalog, initial, version, request) {
  const start = performance.now();
  const { group, representatives } = coalesce();
  const cache = new Map();
  const run = await advance(policy, old, catalog, initial, version, async (jobs) => {
    const { ids, fresh } = group(jobs);
    await Promise.all(
      fresh.map(async ({ id, op, before }) => {
        const [result] = await request([op], before);
        cache.set(id, measurement(before, result));
      }),
    );
    return ids.map((id) => cache.get(id));
  });
  const ms = performance.now() - start;
  return { model: run.model, record: { ...receipt(run, representatives), ms } };
}

// Favor the continuous baseline. Batch independent workflows. Even hashing
// and verifying their complete outputs is done outside the timed section.
export async function continuous(request) {
  const start = performance.now();
  const output = await Promise.all(paths.map(({ ops }) => request(ops)));
  const ms = performance.now() - start;
  const hash = createHash('sha256');
  for (const [i, steps] of output.entries())
    for (const [k, { after, reply, events }] of steps.entries()) {
      hash.update(JSON.stringify([routes[i][k], after, reply, events]) + '\n');
    }
  return { ms, hash: hash.digest('hex') };
}
