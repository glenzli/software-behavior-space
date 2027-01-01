import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const entry = fileURLToPath(new URL('../scripts/region.mjs', import.meta.url));
const limit = 100;
const states = 1275;

function run(...args) {
  const result = spawnSync(process.execPath, [entry, ...args], {
    encoding: 'utf8', timeout: 15_000, maxBuffer: 6_000_000,
  });
  assert.ifError(result.error);
  return result;
}

function success(...args) {
  const result = run(...args);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return result.stdout;
}

function packet(...args) {
  const result = JSON.parse(success(...args, '--budget', '0', '--json'));
  assert(!Object.hasOwn(result, 'native'));
  return result;
}

function expand(rows) {
  const result = [];
  for (const [index, { from, through, ...counts }] of rows.entries()) {
    assert(Number.isInteger(from) && Number.isInteger(through));
    assert.equal(from, result.length, '曲线区间须连续且无重叠');
    assert(through >= from && through <= limit);
    assert.equal(counts.safe + counts.bad + counts.unknown, states);
    assert(counts.allBlockedSafe <= counts.safe);
    assert(counts.unknown <= counts.withUnknownPath && counts.withUnknownPath <= states - counts.safe);
    if (index) {
      const { from: _first, through: _last, ...before } = rows[index - 1];
      assert.notDeepEqual(counts, before, '相邻同计数区间应合并');
    }
    for (let step = from; step <= through; step++) result.push(counts);
  }
  assert.equal(result.length, limit + 1);
  return result;
}

function expected(name, step) {
  if (step === 0) return { safe: states, allBlockedSafe: 1, bad: 0, unknown: 0, withUnknownPath: 0 };
  // Count the two occupied sides after taking away step + 1 from each side.
  const m = Math.max(0, 50 - 2 * step - 2);
  const interior = m * (m + 1) / 2;
  const safe = name === 'buttons' ? interior + 1 : 1;
  const bad = name === 'cursor' ? states - 1 : states - 1 - interior;
  const withUnknownPath = name === 'opaque' ? states - 1 : 0;
  return { safe, allBlockedSafe: 1, bad, unknown: states - safe - bad, withUnknownPath };
}

test('CLI compressed curves expand to the independent model count at every horizon', () => {
  const profiles = new Map();
  for (const name of ['buttons', 'opaque', 'cursor']) {
    const result = packet(name, '--horizon', String(limit), '--curve');
    const profile = expand(result.curve);
    profiles.set(name, profile);
    assert.equal(result.allBlockedSafe, 1);
    assert.deepEqual(profile, Array.from({ length: limit + 1 }, (_, step) => expected(name, step)));
  }
  assert.deepEqual([1, 20, 23, 24, 100].map(step => profiles.get('buttons')[step].safe), [1082, 37, 4, 1, 1]);
  assert.deepEqual(profiles.get('opaque')[20], { safe: 1, allBlockedSafe: 1, bad: 1238, unknown: 36, withUnknownPath: 1274 });
  assert.equal(profiles.get('cursor')[20].bad, 1274);
});

test('raw and derived observations preserve the same button history and allow different least-read sets', () => {
  const reading = '{"canUndo":true,"canRedo":true}';
  const automatic = packet('buttons', '--at', reading);
  const raw = packet('buttons', '--raw', '--at', reading);
  assert.equal(automatic.receipt.source, raw.receipt.source);
  assert.notEqual(automatic.receipt.graph.sha256, raw.receipt.graph.sha256);
  assert.equal(automatic.certificate.counts.fields, 6);
  assert.equal(raw.certificate.counts.fields, 4);
  assert.deepEqual(automatic.certificate.distances, raw.certificate.distances);
  assert.deepEqual(automatic.reading.counts, raw.reading.counts);
  assert.deepEqual(automatic.receipt.basis, ['undo.normal', 'redo.normal']);
  assert.deepEqual(raw.receipt.basis, []);
  assert.deepEqual(automatic.receipt.sufficient.map(item => item.fields), [['i', 'n'], ['stable0', 'stable1']]);
  assert.deepEqual(raw.receipt.sufficient.map(item => item.fields), [['i', 'n']]);
  assert.deepEqual(automatic.reading.possiblePermits.alternatives[0], [['stable0', true], ['stable1', true]]);
  assert(raw.reading.possiblePermits.alternatives.every(terms => terms.every(([name]) => !name.startsWith('stable'))));
});

test('one-trajectory compiled contracts refuse other horizons and curves', () => {
  for (const step of ['0', '2']) {
    const result = run('blocked', '--horizon', step, '--json');
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /单次编译合同只接受一次检查/);
  }
  const curve = run('blocked', '--curve', '--json');
  assert.equal(curve.status, 1);
  assert.equal(curve.stdout, '');
  assert.match(curve.stderr, /时限曲线需要可接续的历史模型/);
});

test('Shadow current readings report the same qualified result in text and JSON', () => {
  const given = { active: true, scope_pending: false };
  const observation = JSON.stringify(given);
  const partial = packet('blocked', '--at', observation);
  assert.equal(partial.source.entry, 'admitsIdleDetailWarmup');
  assert.equal(partial.allBlockedSafe, null);
  assert.deepEqual(partial.reading.reading, given);
  assert.equal(partial.reading.compatible, 128);
  assert.deepEqual(partial.reading.counts, { safe: 127, bad: 1, unknown: 0 });
  assert.equal(partial.reading.decision, 'mixed');
  assert.equal(partial.reading.guaranteedThrough, 0);
  assert.deepEqual(partial.reading.first, { bad: { id: 'cell_257', distance: 1, word: ['check'] }, unknown: null });
  assert.deepEqual(partial.reading.possiblePermits, { extraCost: 1, alternatives: [
    'detail_running', 'detail_scheduled', 'preview_running', 'preview_scheduled',
    'scope_running', 'state_task_running', 'warmup_running',
  ].map(field => [[field, true]]) });
  const text = success('blocked', '--at', observation, '--budget', '0');
  assert.match(text, /给定读数相容 128 个起点，127 满足，1 有反例，0 未知，有不同答案，可保证至第 0 步/);
  assert.match(text, /有反例\s+cell_257\s+check/);
  assert.match(text, /最低代价补充条件共 7 组/);

  const refined = packet('blocked', '--at', JSON.stringify({ ...given, preview_running: true }));
  assert.equal(refined.reading.compatible, 64);
  assert.equal(refined.reading.guaranteedThrough, 1);
  assert.deepEqual(refined.reading.counts, { safe: 64, bad: 0, unknown: 0 });
  assert.deepEqual(refined.reading.possiblePermits, { extraCost: 0, alternatives: [[]] });
});
