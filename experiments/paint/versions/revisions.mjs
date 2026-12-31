import { execFileSync } from 'node:child_process';
import { hash, paintRoot } from '../load.mjs';
import assert from 'node:assert/strict';

export const revisions = [
  '5e8371efb8578fd25fe5046e98595584be7698a8',
  'ddbf9b51413aa562acc8ea641924c58222533c31',
  '06ae83d1283433fae8de13225d15435922063dde',
  'ee29ff0646afcd4874e84ddf8ef9b3f908efb86e',
  'f86ac000e416ca26ff2d3c266ad241173ad2a9f0',
  '6a4ffab63d853b3ba2aaebca32dd211c2b344641',
  'a506f02e9821d3d6960dc80af7e7ce793c15f715',
];
export const git = (...args) =>
  execFileSync('git', ['-C', paintRoot, ...args], { maxBuffer: 8 * 1024 * 1024 });
export function inspectRevision(revision) {
  const index = revisions.indexOf(revision);
  assert.ok(index >= 0);
  const source = git('show', revision + ':src/ui/App.tsx').toString();
  const [id, date, title] = git('show', '-s', '--format=%H%n%cs%n%s', revision)
    .toString()
    .trim()
    .split('\n');
  assert.equal(id, revision);
  const distance = index
    ? Number(git('rev-list', '--count', '--first-parent', revisions[index - 1] + '..' + revision))
    : 0;
  if (index)
    assert.equal(
      git('rev-parse', revision + '~' + distance)
        .toString()
        .trim(),
      revisions[index - 1],
    );
  return {
    id,
    date,
    title,
    distance,
    serial: !source.includes('function transferFile('),
    lock: hash(git('show', revision + ':package-lock.json')),
  };
}
