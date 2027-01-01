import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const home = new URL('../../', import.meta.url);
const base = 'experiments/commitment/';
const proof = name => base + 'receipts/' + name + '-proof.json';
function cli(options, failure = null) {
  const result = spawnSync(process.execPath, ['--max-old-space-size=160', 'scripts/commitment.mjs', '--case', 'book2', ...options],
    { cwd: home, timeout: 10000, encoding: 'utf8' });
  assert.equal(result.status, failure ? 2 : 0, result.stdout.slice(0, 110) + result.stderr.slice(0, 90));
  const data = JSON.parse(result.stdout);
  if (failure) assert.deepEqual(data, { checked: false, liveRuntime: 'UNKNOWN', status: 'UNKNOWN', reason: failure });
  return data;
}

test('the public proof issuer and independent checker consume the sealed observations offline', () => {
  assert.deepEqual(cli(['--proof']), JSON.parse(readFileSync(new URL(proof('book2'), home))));
  const verified = cli(['--check', proof('book2')]);
  assert(verified.checked && !verified.fresh);
  assert.equal(verified.liveRuntime, 'UNKNOWN');
  const client = cli(['--request', base + 'client.json']);
  assert.notEqual(client.seal, verified.seal);
  assert.equal(client.evidence, verified.evidence);
  assert.equal(client.verdicts.ensure.full.status, 'UNSAT');
  assert.equal(client.verdicts.append.full.status, 'UNSAT');
});

test('changing version or requirements, conflicting flags and duplicate arguments fail closed', () => {
  cli(['--check', proof('book1')], 'STALE_EVIDENCE');
  cli(['--request', base + 'client.json', '--check', proof('book2')], 'STALE_REQUEST');
  cli(['--proof', '--check', proof('book2')], 'INVALID_ARGUMENTS');
  cli(['--archive'], 'INVALID_ARGUMENTS');
  cli(['--case', 'book1'], 'INVALID_ARGUMENTS');
  cli(['--probe', 'unqualified'], 'UNSUPPORTED_PROBE');
});

test('targeted replay chooses only the two instances indistinguishable at the earlier cut', () => {
  const data = cli(['--check', proof('book2'), '--probe', 'eligibility-append']);
  assert.equal(data.authority, 'CONTROLLED_REPLAY');
  assert.deepEqual(data.distinguish, ['outstanding']);
  assert.deepEqual(data.records.map(r => r.fault), ['beforeCommit', 'delayed']);
  assert.deepEqual(data.records[0].attempts, data.records[1].attempts);
  assert.deepEqual(data.records[1].late, { fromAttempt: 0, afterAttempt: 1, events: ['commit'] });
});

test('replaying a conflict can suggest missing observations outside the caller permission set', () => {
  for (const [sink, observation] of [['append', 'installed'], ['ensure', 'applied']]) {
    const result = cli(['--request', base + 'client.json', '--probe', sink]);
    assert.deepEqual(result.distinguish, [observation]);
    assert.equal(result.liveRuntime, 'UNKNOWN');
    assert.equal(result.records.length, 2);
  }
});
