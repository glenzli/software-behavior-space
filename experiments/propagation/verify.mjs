import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { study } from './study.mjs';
import { evidence, read, here } from './archive.mjs';

const flag = process.argv[2];
if (flag && !['--source', '--live'].includes(flag)) throw Error('expected --source or --live');
const summary = await study(evidence, !!flag);
assert.deepEqual(summary, read(evidence, 'summary'));
const s = summary.sum.totals.slice;
console.log(
  'Shadow ·',
  summary.rows.length,
  '个快照 · 追踪',
  s.hit,
  '条失效证据 ·',
  s.bad,
  '处重建错误 ·',
  summary.reused.slice.count,
  '次合并后实测',
);
if (flag === '--live') {
  const runs = join(here, '../../runs');
  mkdirSync(runs, { recursive: true });
  const dir = mkdtempSync(join(runs, 'propagation-live-'));
  for (const script of ['capture.mjs', 'bench.mjs'])
    execFileSync(process.execPath, [join(here, script), dir], { stdio: 'inherit' });
  const current = await study(dir, true);
  function untimed(summary) {
    return JSON.parse(
      JSON.stringify(summary.rows, (key, value) => (['ms', 'auditMs'].includes(key) ? undefined : value)),
    );
  }
  assert.deepEqual(untimed(current), untimed(summary));
  const hashes = (dir) =>
    read(dir, 'reuse').trials.map((rows) =>
      rows.map((r) => [r.slice?.hash, r.full.hash, r.continuous.hash]),
    );
  assert.deepEqual(hashes(dir), hashes(evidence));
  console.log('复跑结果与存档一致，耗时另记', current.reused);
}
