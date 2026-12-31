import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { base, next, control, hash, root, render } from './native.mjs';
import { cases, ids, diskIds, calls } from './cases.mjs';
import { audit, contract, fit, separate } from './model.mjs';
import { freeze } from './policies.mjs';
import { score } from './score.mjs';
import { breakTie, ablations, manualContrast } from './diagnosis.mjs';
import { layers } from './layers.mjs';

export const archive = join(root, 'experiments/shadow/evidence');
export const refs = [base, next, control];
export const short = (ref) => ref.slice(0, 8);
export const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
export function unpack(dir, file, digest) {
  const packed = readFileSync(join(dir, file + '.json.gz'));
  assert.equal(hash(packed), digest, file + ' evidence');
  return JSON.parse(gunzipSync(packed));
}
export function load(dir) {
  const manifest = json(join(dir, 'manifest.json'));
  for (const [path, sha] of Object.entries(manifest.sources))
    assert.equal(hash(readFileSync(join(root, path))), sha, path);
  const frozen = unpack(dir, 'frozen', manifest.frozen);
  const data = refs.map((ref) => {
    const info = manifest.versions[short(ref)];
    assert.equal(info.ref, ref);
    assert.equal(hash(render(info.api)), info.probe);
    const data = unpack(dir, short(ref), info.digest);
    assert.equal(data.rows.length, ids.length);
    assert.equal(data.disk.length, diskIds.length);
    return data;
  });
  return { manifest, frozen, data };
}
export function checkDisk({ rows, disk }) {
  let finalized = 0;
  for (const [pos, id] of diskIds.entries()) {
    const { finalized: done, ...rest } = disk[pos];
    assert.deepEqual({ ...rest, finalized: null }, rows[id], 'disk and memory disagree at ' + id);
    assert.equal(done, rows[id].accepted ? true : null);
    finalized += Number(done);
  }
  return { cases: disk.length, finalized };
}
export function summarize({ manifest, frozen, data }) {
  const [old, current, steady] = data.map((d) => d.rows);
  assert.deepEqual(freeze(old), frozen);
  const { summary, orders } = score(old, current, frozen);
  const replays = manifest.replays;
  for (const [method, order] of Object.entries(orders[0])) {
    if (method === 'paired') continue;
    const replay = replays[method];
    assert.deepEqual(replay.subset, order.slice(0, 8));
    assert.equal(replay.digest, hash(JSON.stringify(replay.subset.map((i) => current[i]))));
  }
  const newer = fit(current);
  const versions = Object.fromEntries(
    data.map((d, i) => [
      short(refs[i]),
      {
        ...checkDisk(d),
        contract: contract(d.rows),
        separation: separate(d.rows),
      },
    ]),
  );
  const transfer = audit(frozen.rules, current);
  const stable = audit(newer, steady);
  assert.equal(audit(frozen.rules, old).valid, transfer.total);
  assert.equal(audit(newer, current).valid, stable.total);
  return {
    paths: cases.length,
    calls,
    versions,
    transfer,
    stable,
    stableRaw: hash(JSON.stringify(data[1])) === hash(JSON.stringify(data[2])),
    revised: Object.fromEntries(Object.entries(newer).map(([name, rule]) => [name, rule.features])),
    schedule: hash(JSON.stringify(orders)),
    paired: hash(JSON.stringify(orders.map((p) => p.paired))),
    tieBreak: [breakTie(old, old), breakTie(old, current)],
    followUp: ablations(old, current, frozen),
    manualPairsAtEight: manualContrast(old, current, frozen),
    scores: summary,
  };
}

export function analysis(data, desktop) {
  assert.equal(desktop.sources.ref, next);
  assert.equal(desktop.sources.archive, data.manifest.versions[short(next)].archive);
  assert.equal(desktop.sources.probe, hash(readFileSync(new URL('bridge.rs', import.meta.url))));
  return { ...summarize(data), bridge: layers(desktop.rows, fit(data.data[1].rows)) };
}
