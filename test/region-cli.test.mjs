import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const script = fileURLToPath(new URL('../scripts/region.mjs', import.meta.url));
const template = new URL('../experiments/region/requests/buttons.json', import.meta.url);
const evidence = new URL('../experiments/region/evidence/buttons.json', import.meta.url);
const buttons = '{"canUndo":true,"canRedo":true}';
const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 15_000, maxBuffer: 6_000_000 });

function success(...args) {
  const result = run(...args);
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

function requestFile(t) {
  const dir = mkdtempSync(join(tmpdir(), 'sbs-region-cli-'));
  const path = join(dir, 'request.json');
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const write = edit => {
    const request = JSON.parse(readFileSync(template, 'utf8'));
    edit(request);
    writeFileSync(path, JSON.stringify(request));
    return path;
  };
  return write;
}

test('help and the command receipt reproduce the frozen buttons run without native execution', () => {
  const help = run('--help');
  assert.equal(help.status, 0);
  assert.match(help.stdout, /--horizon/);
  assert.match(help.stdout, /--at/);
  assert.match(help.stdout, /--verify/);
  const saved = JSON.parse(readFileSync(evidence, 'utf8'));
  const current = success('buttons', '--budget', '4', '--receipt');
  assert.deepEqual(current.receipt, saved.receipt);
  assert.equal(saved.native.status, 'verified');
  assert.equal(saved.native.steps, 80);
  assert(!Object.hasOwn(current, 'native'));
  const [safe, bad] = saved.native.probes;
  assert.deepEqual(safe.word, bad.word);
  assert.equal(safe.frames.at(-1).after.canUndo, true);
  assert.equal(bad.frames.at(-1).after.canUndo, false);
});

test('button readings restrict starting states and retain the shortest actual action word', () => {
  const { reading } = success('buttons', '--at', buttons, '--json');
  assert.equal(reading.compatible, 1176);
  assert.deepEqual(reading.counts, { safe: 36, bad: 1140, unknown: 0 });
  assert.equal(reading.decision, 'mixed');
  assert.equal(reading.guaranteedThrough, 0);
  assert.deepEqual(reading.first.bad, { id: 'n3i1', distance: 1, word: ['undo.fail'] });
  assert(reading.possiblePermits.alternatives.some(terms => JSON.stringify(terms) === '[["stable0",true],["stable1",true]]'));
});

test('zero and hundred-step queries, raw fields, cursor requirement and opaque cut differ explicitly', () => {
  const zero = success('buttons', '--horizon', '0', '--at', buttons, '--json');
  const hundred = success('buttons', '--horizon', '100', '--at', buttons, '--json');
  const raw = success('buttons', '--raw', '--receipt');
  const cursor = success('cursor', '--receipt');
  const opaque = success('opaque', '--receipt');
  assert.deepEqual([zero.reading.decision, zero.receipt.counts.safe], ['safe', 1275]);
  assert.deepEqual([hundred.reading.decision, hundred.receipt.counts.safe], ['bad', 1]);
  assert.deepEqual(raw.receipt.basis, []);
  assert.deepEqual(raw.receipt.sufficient.map(item => item.fields), [['i', 'n']]);
  assert.deepEqual([cursor.receipt.counts.safe, cursor.receipt.counts.bad], [1, 1274]);
  assert.deepEqual([opaque.receipt.counts.safe, opaque.receipt.counts.bad, opaque.receipt.counts.unknown], [1, 1238, 36]);
});

test('wrong-type, unknown-field and incompatible observations refuse a vacuous answer', () => {
  for (const observation of ['{"canUndo":"true"}', '{"n":1,"i":1}', '{"notAField":true}']) {
    const result = run('buttons', '--at', observation, '--json');
    assert.equal(result.status, 1);
    assert.match(result.stderr, /不相容|字段无效/);
    assert.equal(result.stdout, '');
  }
  assert.equal(run('buttons', '--horizon', '101', '--receipt').status, 1);
});

test('an absent or already failed basis action cannot become a stability predicate via the CLI', t => {
  const write = requestFile(t);
  const missing = write(req => { req.input.moves = ['redo']; req.basis = ['undo.normal']; });
  const noEdge = run('--request', missing, '--receipt');
  assert.equal(noEdge.status, 1);
  assert.match(noEdge.stderr, /派生观察动作未知/);
  const disallowed = write(req => {
    req.requirement = { id: 'forbid_redo', ensure: ['ne', ['var', 'action'], ['lit', 'redo.normal']] };
    req.basis = ['redo.normal'];
  });
  const bad = run('--request', disallowed, '--receipt');
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /未决或终止边/);
});

test('opaque-only probes cannot be replayed and fresh reports the missing qualification', t => {
  const file = requestFile(t)(req => { req.input.environments = ['opaque']; req.basis = []; });
  const result = run('--request', file, '--fresh', '--receipt');
  assert.equal(result.status, 2);
  const packet = JSON.parse(result.stdout);
  assert.equal(packet.receipt.counts.unknown, 1274);
  assert.equal(packet.native.status, 'unknown');
  assert.match(packet.native.reason, /可执行探针/);
  assert(!Object.hasOwn(packet.native, 'probes'));
});
