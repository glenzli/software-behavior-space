import { test } from 'node:test';
import assert from 'node:assert/strict';
import { explore } from '../src/graph.mjs';
import { design } from '../experiments/paint/model.mjs';
import { loadPaint } from '../experiments/paint/load.mjs';
import { controlledIO } from '../experiments/paint/port.mjs';
import { driver } from '../experiments/paint/driver.mjs';

const api = await loadPaint();
const graph = explore(design('recovery'), 8);

test('the same two histories have distinct save targets on both sides of encoding', async () => {
  await controlledIO(async (select) => {
    const run = driver(api, select);
    for (const gate of ['start', 'finish']) {
      const observe = async (s) => {
        const { log, mismatch } = await run(graph, s.split(' '), { gate, log: true, checkBusy: true });
        assert.equal(mismatch, null);
        return log.map((x) => x.actual);
      };
      const x = await observe('edit start edit undo ok redo');
      const y = await observe('edit edit start undo ok redo');
      assert.deepEqual(x[3], y[3]);
      assert.deepEqual([x[4].output, y[4].output], ['L1', 'L2']);
      assert.deepEqual([x[4].state.dirty, y[4].state.dirty], [false, true]);
      assert.deepEqual([x[5].state.dirty, y[5].state.dirty], [true, false]);
    }
  });
  api.checkSources();
});

test('real editor preserves latest committed draft through an interrupted flush and failed save', async () => {
  await controlledIO(async (select) => {
    const run = driver(api, select);
    const { log, mismatch } = await run(graph, 'edit flush edit interrupt start fail flush'.split(' '), {
      log: true,
    });
    assert.equal(mismatch, null);
    assert.deepEqual(
      log.map((x) => x.actual.state.draft),
      [null, 'L1', 'L1', 'L1', 'L1', 'L1', 'L2'],
    );
  });
});

test('controls alter only local fixtures and first failure is independently detected', async () => {
  await controlledIO(async (select) => {
    const run = driver(api, select);
    for (const [mutation, seq] of [
      ['ack-current', 'start edit ok'],
      ['write-current', 'start edit ok'],
      ['drop-redo', 'edit undo start ok redo'],
      ['fail-mark', 'edit start fail'],
      ['clear-draft', 'start edit flush ok'],
      ['lose-draft', 'edit flush edit interrupt'],
      ['retry-draft', 'edit flush edit interrupt flush'],
      ['retry-mark', 'start fail start ok'],
      ['third-save', 'start ok start ok start ok'],
    ]) {
      const path = seq.split(' ');
      assert.deepEqual((await run(graph, path, { mutation })).mismatch?.path, path);
      assert.equal((await run(graph, path)).mismatch, null);
    }
  });
});

test('invalid actions fail closed and restore host functions', async () => {
  const before = [globalThis.window, globalThis.isTauri, globalThis.setTimeout, globalThis.clearTimeout];
  await assert.rejects(
    controlledIO((select) => driver(api, select)(graph, ['start', 'start'])),
    /illegal action/,
  );
  assert.deepEqual(
    [globalThis.window, globalThis.isTauri, globalThis.setTimeout, globalThis.clearTimeout],
    before,
  );
});
