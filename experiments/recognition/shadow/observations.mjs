import assert from 'node:assert/strict';

function fixtureLine(probe, fragment, method) {
  const indices = probe.split('\n').flatMap((line, index) =>
    line.includes(fragment) && line.includes(method) ? [index + 1] : []);
  assert.equal(indices.length, 1, '原件夹具观察或调用绑定改变');
  return { file: 'experiments/retry/shadow/qt-probe.cpp', line: indices[0] };
}

export function qtObservations(plan, evidence, record, probe) {
  assert(record.accessors.occupancy && record.accessors.futureRunning, '没有唯一观察入口');
  const anchors = {
    occupancy: fixtureLine(probe, 'running', 'slot.' + record.accessors.occupancy.method + '()'),
    futureRunning: fixtureLine(probe, 'futureRunning', 'slot.' + record.accessors.futureRunning.method + '()'),
    followUp: fixtureLine(probe, 'again.future()', 'slot->' + record.acquire.method + '('),
    normalReturn: fixtureLine(probe, 'const EditStateTaskResult result', 'slot->' + record.completion.method + '()'),
    exception: fixtureLine(probe, 'catch', 'const InjectedFutureException&'),
  };
  assert.equal(evidence.qt.length, 24);
  assert.deepEqual([...new Set(evidence.qt.map(row => row.scenario))], plan.qtCases);
  const rows = evidence.qt.map(({ scenario, event, callback, running, futureRunning, kind, result }, index) => {
    assert(typeof running === 'boolean' && typeof futureRunning === 'boolean' && Number.isInteger(callback));
    return { id: 'qt-' + index, sourceIndex: index, scenario, event, callback,
      occupied: running, futureRunning, kind, ...(result && { result }) };
  });
  function witness(scenario, event, callback = 1) {
    const observed = rows.filter(row => row.scenario === scenario && row.event === event && row.callback === callback);
    assert.equal(observed.length, 1, '原件见证缺失或不唯一');
    return observed[0];
  }
  const normal = witness('normal', 'returned');
  const error = witness('returned-error', 'returned');
  const exception = witness('future-exception', 'caught-injected');
  const deferred = witness('deferred-consumption', 'before-late-consume');
  const consumed = witness('deferred-consumption', 'returned-late');
  const reopened = witness('returned-error', 'started-follow-up');
  const second = witness('returned-error', 'returned', 2);
  assert.equal(normal.result.error, false);
  assert.equal(error.result.error, true);
  assert.equal(exception.result, undefined);
  assert.deepEqual([normal.occupied, error.occupied, exception.occupied, deferred.occupied, consumed.occupied,
    reopened.occupied, second.occupied], [false, false, true, true, false, true, false]);
  assert.deepEqual([error.callback, error.futureRunning], [exception.callback, exception.futureRunning]);
  assert(reopened.sourceIndex > error.sourceIndex && reopened.sourceIndex < second.sourceIndex && reopened.futureRunning);
  assert.equal(rows.filter(row => row.scenario === 'future-exception' && row.event === 'started-follow-up').length, 0);
  return { origin: '第16期真实 Qt 协调器与受控 QPromise 夹具', anchors, rows,
    witnesses: {
      normalRelease: { before: witness('normal', 'finished').id, after: normal.id },
      errorReturnRelease: { before: witness('returned-error', 'finished').id, after: error.id },
      exceptionOccupied: { before: witness('future-exception', 'finished').id, after: exception.id,
        scope: 'result 读取的受控 future 异常' },
      deferredOccupied: { before: deferred.id, after: consumed.id },
      reopened: { released: error.id, acquired: reopened.id, releasedAgain: second.id },
      visibleCollision: { common: { callback: error.callback, futureRunning: error.futureRunning },
        released: error.id, held: exception.id, differs: 'occupied' },
      inadmissibleReentry: { held: exception.id, constraint: 'caller-precondition', measured: false, runtime: 'unknown' },
    },
  };
}
