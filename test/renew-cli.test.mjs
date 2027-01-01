import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createSession } from '../experiments/renew/session.mjs';
import { series } from '../experiments/renew/series.mjs';
import { checkSamples, summarize } from '../experiments/renew/measure.mjs';

const run = (args, input = '') => spawnSync(process.execPath,
  [fileURLToPath(new URL('../scripts/renew.mjs', import.meta.url)), ...args],
  { encoding: 'utf8', input, maxBuffer: 4_000_000, timeout: 60_000 });

test('CLI snapshots roundtrip as a line stream, with no answer transfer across an unsupported entry', () => {
  const exported = run(['shadow', '--inputs']);
  assert.equal(exported.status, 0, exported.stderr);
  const stream = run(['--stream', '--audit'], exported.stdout);
  assert.equal(stream.status, 0, stream.stderr);
  const rows = stream.stdout.trim().split('\n').map(line => JSON.parse(line));
  assert.equal(rows.length, 5);
  assert.deepEqual(rows.map(row => row.work.mode), ['build', 'update', 'update', 'withdraw', 'build']);
  assert.equal(rows[1].work.adapter.native.priorRejected, 8);
  assert.equal(rows[2].work.adapter.native.priorEligible, 8);
  assert.equal(rows[3].previousCertificate, rows[2].receipt.certificate);
  assert.equal(rows[3].receipt.status, 'unknown');
  assert.equal(rows[3].receipt.certificate, undefined);
  assert.equal(rows[3].reading, null);
  assert.deepEqual(rows[3].probes, []);
  assert.equal(rows[4].previousCertificate, null);
  assert.equal(rows[4].receipt.certificate, rows[2].receipt.certificate);
  assert.equal(rows[4].work.adapter.model.computedCells, 8);
});

test('stream fails closed on a duplicate key and does not silently inherit a partial request', () => {
  for (const bad of ['{"id":"a","id":"b"}', '{"id":"a","at":{}}', '']) {
    const child = run(['--stream'], bad);
    assert.equal(child.status, 1);
    assert.equal(child.stdout, '');
    assert.match(child.stderr, /未发放证书/);
  }
});

test('consumer edits cannot leak in, and a rejected input discards every prior layer', async () => {
  const session = createSession({ audit: true, details: true });
  const item = series('python')[0];
  const out = await session(item);
  out.certificate.distances[0].verdict = 'bad';
  out.receipt.counts.safe = 0;
  out.probes.splice(0);
  const read = await session({ ...item, at: { libraw_orientation: 3 } });
  assert.equal(read.work.mode, 'retain');
  assert.equal(read.receipt.counts.safe, 4);
  assert.equal(read.reading.compatible, 1);
  assert.equal(read.certificate.distances[0].verdict, 'safe');
  await assert.rejects(session({ ...item, at: { libraw_orientation: 2 } }), /不相容/);
  assert.equal((await session(item)).work.mode, 'build');
  const other = structuredClone(item);
  other.request.input.revision = '0'.repeat(40);
  await assert.rejects(session(other), /修订/);
  assert.equal((await session(item)).work.mode, 'build');
  await assert.rejects(session({ ...item, certificate: out.certificate }), /字段无效/);
  await assert.rejects(session({ ...series('policy')[0], at: { stable0: true } }), /原始读数/);
});

test('policy switches repair local effects and keep hidden paths even when all verdicts stand', async () => {
  const advance = createSession({ audit: true });
  const ledger = {};
  for (const step of series('policy')) ledger[step.id] = await advance(step);
  const v = ledger;
  assert.equal(v.lit.reading.guaranteedThrough, 0);
  assert.equal(v.centre.reading.guaranteedThrough, 20);
  assert.equal(v['no-probes'].work.mode, 'replan');
  assert.equal(v['no-probes'].probes.length, 0);
  assert.equal(v.capacity.movement.lost, 8);
  assert.equal(v.capacity.work.adapter.transitions.computed, 0);
  assert.equal(v.capacity.work.adapter.monitor.computed, 200);
  assert(v.capacity.work.solver.distances.bad.reused >= 1225);
  assert.equal(v.relax.movement.gained, 8);
  assert.equal(v.relax.work.adapter.monitor.reused, 4900);
  assert.equal(v['read-position'].work.solver.edges.changed, 0);
  assert.equal(v.price.work.solver.projection.reused, false);
  assert.equal(v.longer.work.solver.distances.bad.reused, 1275);
  assert.equal(v.hidden.movement.newGap, 1274);
  assert.deepEqual(v.hidden.movement.transitions, { 'safe>safe': 1, 'bad>bad': 1274 });
  assert.equal(v.hidden.work.solver.projection.reused, true);
  assert.equal(v.hidden.gaps.unknown.starts, 1274);
  assert.equal(v.shorter.receipt.counts.unknown, 36);
  assert.equal(v.closed.movement.closedGap, 1274);
  assert.equal(v.closed.receipt.certificate, v.buttons.receipt.certificate);
  assert.equal(v.cursor.receipt.counts.bad, 1274);
});

test('timings reject missing samples and compute the paired difference before taking medians', () => {
  const samples = [[0, 1], [2, 100], [4, 2], [6, 6]].map(([a, b], i) => ({
    order: [0, 3].includes(i) ? ['full', 'renew'] : ['renew', 'full'], full: [1, a], renew: [1, b],
  }));
  const summary = summarize(samples);
  assert.deepEqual(summary.updates, { full: 3, renew: 4, saved: -0.5 });
  const packet = { first: [1, 2], samples, summary };
  checkSamples(packet, 2);
  packet.samples[0].renew[0]++;
  assert.throws(() => checkSamples(packet, 2), /统计/);
  packet.samples[1].full.pop();
  assert.throws(() => checkSamples(packet, 2), /计时/);
});
