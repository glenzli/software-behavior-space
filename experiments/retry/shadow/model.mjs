import assert from 'node:assert/strict';
import { prepareProgram } from '../../../src/retry/ir.mjs';

const literal = (v) => ['lit', v];
const variable = (v) => ['var', v];
const name = (expr) => expr?.[0] === 'ref' ? expr[1] : null;
const target = (expr) => expr?.[0] === 'call' ? name(expr[1]) : null;
const bool = (name) => ({ name, type: 'bool' });
const uint = (name) => ({ name, type: 'int', min: 0, max: Number.MAX_SAFE_INTEGER });
const kind = (name) => ({ name, type: 'string', values: ['Open', 'ResetIncompatibleRecipe', 'Save', 'Autosave', 'LoadDraft'] });
const action = (body, params = []) => ({ params, body });
const unknown = (reason, at) => ({ op: 'unknown', reason, at });
const failure = (reason, at) => ({ op: 'throw', reason, at });
const event = (event, at, values = []) => ({ op: 'emit', event, values, at });
const external = (name, at, ok = [], fail = [failure('exception at ' + name, at)], args = []) =>
  ({ op: 'call', name, args, ok, fail, at });
const ir = (state, operations) => ({ format: 'sbs.retry-ir/1', state, operations });

const slotValues = {
  'this.running_': 'running', 'this.kind_': 'kind', kind: 'requestKind',
  'this.watcher_.isFinished': 'futureFinished', 'this.watcher_.isRunning': 'futureRunning',
};
const controllerValues = {
  'this.active_': 'active', 'this.dirty_': 'dirty', 'this.stateTaskRunning': 'running',
  'this.adjustment_transfer_reserved_': 'reserved', 'this.persistence_state_.autosaveRequested': 'requested',
  'this.paint_controller_.operator_bool': 'paintPresent', 'this.paint_controller_.strokeActive': 'strokeActive',
  'this.working_revision_': 'workingRevision', 'this.persistence_state_.autosaveSnapshotRevision': 'snapshotRevision',
  'this.persistence_state_.hasDeferredCompletionAction': 'deferred', 'result.kind': 'resultKind',
  'this.photo_generation_': 'generation', 'result.photo_generation': 'resultGeneration',
  'this.persistence_state_.closeAfterAutosave': 'closeAfter', 'this.persistence_state_.hasPendingPhotoOpen': 'pendingPhoto',
  'this.preview_queued_': 'previewQueued',
};
const controllerState = ['active', 'dirty', 'running', 'reserved', 'requested', 'paintPresent', 'strokeActive',
  'deferred', 'closeAfter', 'pendingPhoto', 'previewQueued'].map(bool).concat(['generation', 'workingRevision', 'snapshotRevision'].map(uint));
const binary = new Set(['and', 'or', 'eq', 'ne']);

function scalar(form, names, locals = new Set()) {
  const [op, a, b] = form;
  if (op === 'literal') return literal(a);
  if (op === 'not') return ['not', scalar(a, names, locals)];
  if (binary.has(op)) return [op, scalar(a, names, locals), scalar(b, names, locals)];
  if (op === 'ref' && locals.has(a)) return variable(a);
  const key = name(form) ?? (form.length === 2 ? target(form) : null);
  if (key === 'result.error.isEmpty') return ['not', variable('resultError')];
  if (Object.hasOwn(names, key)) return variable(names[key]);
  throw Error('未封闭的 C++ 值 ' + (key ?? op));
}

function matchSlot(syntax, storage) {
  assert.deepEqual(storage.map(({ name, initial }) => [name, initial]),
    [['watcher_', null], ['kind_', 'Open'], ['running_', false]], '任务槽静态布局发生变化');
  const ctor = syntax.EditPersistenceTaskCoordinator.body;
  assert.equal(ctor.length, 1);
  const [connect] = ctor;
  assert.equal(target(connect.expr), 'QObject.connect');
  assert.deepEqual(connect.expr.slice(2, 5), [['address', ['ref', 'this.watcher_']],
    ['address', ['ref', 'finished']], ['address', ['ref', 'context']]]);
  const callback = connect.expr[5];
  assert.equal(callback[0], 'lambda');
  assert.equal(callback[1].length, 1);
  assert.deepEqual(callback[1][0].expr, ['call', ['ref', 'operator()'], ['ref', 'callback']]);
  assert.deepEqual(connect.expr[6], ['literal', 'AutoConnection']);
  const bindings = { sender: 'watcher_', signal: 'finished', receiver: 'context', callback: 'finished_callback',
    connection: 'AutoConnection', at: connect.at, callbackAt: callback[1][0].at };

  function lower(method) {
    let received = false;
    let installed = false;
    const lowered = method.body.flatMap((stmt) => {
      const { at } = stmt;
      if (stmt.op === 'assert') return [{ op: 'if', test: scalar(stmt.test, slotValues), then: [],
        else: [{ op: 'block', reason: 'Q_ASSERT 前置条件不满足', at }], at }];
      if (stmt.op === 'effect' && stmt.expr[0] === 'assign') {
        const field = slotValues[name(stmt.expr[1])];
        assert(['running', 'kind'].includes(field), '未知的槽位写入字段');
        return [{ op: 'write', target: field, expr: scalar(stmt.expr[2], slotValues), at }];
      }
      if (stmt.op === 'effect' && target(stmt.expr) === 'this.watcher_.setFuture') {
        assert(!installed);
        installed = true;
        return [external('watcher.setFuture', at, [{ op: 'open', name: 'watcher.slot', at }])];
      }
      if (stmt.op === 'local' && stmt.target === 'result' && target(stmt.expr) === 'this.watcher_.result') {
        assert(!received);
        received = true;
        return [external('watcher.result', at)];
      }
      if (stmt.op === 'return' && received && stmt.value?.[0] === 'construct-from-ref' && name(stmt.value[2]) === 'result') {
        return [{ op: 'settle', name: 'watcher.slot', at },
          event('resultConsumed', at, [variable('resultKind'), variable('resultGeneration'), variable('resultError')]),
          { op: 'if', test: variable('resultError'),
            then: [{ op: 'fail', reason: 'Qt 正常返回了带业务错误的对象', value: variable('resultGeneration'), at }],
            else: [{ op: 'return', value: variable('resultGeneration'), at }], at }];
      }
      throw Error('未封闭的槽位节点 ' + stmt.op);
    });
    if (installed) lowered.push({ op: 'return', at: method.at });
    assert(received !== installed && lowered.length > 0);
    return lowered;
  }
  const start = lower(syntax.start);
  const complete = lower(syntax.complete);
  const model = ir([bool('running'), kind('kind')], {
    start: action(start, [kind('requestKind'), bool('futureRunning')]),
    complete: action(complete, [bool('futureFinished'), kind('resultKind'), uint('resultGeneration'), bool('resultError')]),
    finished: action([event('watcherFinished', bindings.callbackAt),
      external('finishedCallback', bindings.callbackAt), { op: 'return', at: bindings.callbackAt }]),
  });
  return { model, bindings, initial: Object.fromEntries(storage.filter(({ initial }) => initial !== null)
    .map(({ name, initial }) => [slotValues['this.' + name], initial])) };
}

function matchController(syntax, boundaries) {
  function check(test, then, otherwise, at, locals) {
    if (target(test) === 'this.persistence_state_.clearPendingVersionActions') {
      return external(target(test), at, [{ op: 'if', test: variable('clearedVersions'), then, else: otherwise, at }]);
    }
    try {
      return { op: 'if', test: scalar(test, controllerValues, locals), then, else: otherwise, at };
    } catch (error) {
      const [op, left, right] = test;
      if (op === 'and') return check(left, [check(right, then, otherwise, at, locals)], otherwise, at, locals);
      if (op === 'or') return check(left, then, [check(right, then, otherwise, at, locals)], at, locals);
      if (op === 'not') return check(left, otherwise, then, at, locals);
      return unknown(error.message, at);
    }
  }
  function lower(block, locals = new Set()) {
    return block.flatMap((stmt) => {
      const { at } = stmt;
      if (stmt.op === 'if') return [check(stmt.test, lower(stmt.then, new Set(locals)), lower(stmt.else, new Set(locals)), at, locals)];
      if (stmt.op === 'return') return stmt.value ? [unknown('控制器片段出现投影外返回值', at)] : [{ op: 'return', at }];
      if (stmt.op === 'local' && stmt.type === 'const bool') {
        const expression = scalar(stmt.expr, controllerValues, locals);
        locals.add(stmt.target);
        return [{ op: 'let', target: stmt.target, expr: expression, at }];
      }
      if (stmt.op === 'local' && ['this.completeStateTask', 'edit_message'].includes(target(stmt.expr))) {
        return [external(target(stmt.expr), at)];
      }
      if (stmt.op === 'effect' && stmt.expr[0] === 'assign') {
        const field = controllerValues[name(stmt.expr[1])];
        if (!field) return [unknown('控制器写入投影外的字段', at)];
        return [{ op: 'write', target: field, expr: scalar(stmt.expr[2], controllerValues, locals), at }];
      }
      const method = target(stmt.expr);
      if (stmt.op !== 'effect' || !method) return [unknown('未封闭的控制器语句 ' + stmt.op, at)];
      if (stmt.emitted) return [event(method, at)];
      if (['this.startAutosave', 'this.scheduleAutosave'].includes(method)) {
        return [event('dispatch.' + method, at), ...lower(syntax[method.split('.').at(-1)].body, new Set(locals)),
          { op: 'return', at }];
      }
      const nested = stmt.expr.slice(2).filter((expr) => ['edit_message', 'QtConcurrent.run'].includes(target(expr)));
      return [...nested.map((expr) => external(target(expr), at)), external(method, at)];
    });
  }
  const operations = Object.fromEntries(['retryAutosave', 'startAutosave', 'scheduleAutosave'].map((entry) =>
    [entry, action([...lower(syntax[entry].body), { op: 'return', at: syntax[entry].at }])]));
  operations.finishAutosaveError = action([...lower(boundaries.finishErrorPrefix),
    unknown('源程序继续到成功路径，超出错误前缀', boundaries.next)],
  [kind('resultKind'), uint('resultGeneration'), bool('resultError'), bool('clearedVersions')]);
  return ir(controllerState, operations);
}

function matchWorker(syntax) {
  const fn = syntax.autosaveState;
  const [local, generation, task, attempt, returned] = fn.body;
  assert.equal(local.target, 'result');
  assert.deepEqual(generation.expr, ['assign', ['ref', 'result.photo_generation'], ['ref', 'generation']]);
  assert.deepEqual(task.expr, ['assign', ['ref', 'result.kind'], ['literal', 'Autosave']]);
  assert.equal(attempt.op, 'try');
  assert.equal(attempt.body.length, 1);
  const [write] = attempt.body;
  assert.deepEqual(write.expr.slice(0, 2), ['assign', ['ref', 'result.state']]);
  assert.equal(target(write.expr[2]), 'backend.autosaveWorkingEdit');
  assert.equal(attempt.catches.length, 1);
  const [caught] = attempt.catches;
  assert.equal(caught.type, 'const std::exception &');
  assert.equal(caught.body.length, 1);
  const [copyError] = caught.body;
  assert.deepEqual(copyError.expr.slice(0, 2), ['assign', ['ref', 'result.error']]);
  assert.equal(target(copyError.expr[2]), 'QString.fromUtf8');
  const hasMessage = (value) => Array.isArray(value) && (target(value) === 'error.what' || value.some(hasMessage));
  assert(hasMessage(copyError.expr[2]), '捕获消息并非来自异常 what()');
  assert.equal(returned.op, 'return');
  assert.equal(name(returned.value[2]), 'result');
  return { catch: { call: target(write.expr[2]), tryAt: attempt.at, caught: caught.type, catchAt: caught.at,
    assignment: target(copyError.expr[2]), assignmentAt: copyError.at, returnedAt: returned.at },
  model: ir([], { autosaveState: action([external(target(write.expr[2]), write.at, [], [
    { op: 'if', test: ['eq', variable('faultType'), literal('stdException')], then: [
      external(target(copyError.expr[2]), copyError.at), event('returnedWorkerErrorField', copyError.at),
      { op: 'if', test: variable('nonemptyMessage'), at: returned.at,
        then: [{ op: 'fail', reason: '已捕获异常并返回非空错误字段', at: returned.at }],
        else: [{ op: 'return', at: returned.at }] },
    ], else: [failure('此 catch 不接住其它类型', caught.at)], at: caught.at },
  ]), { op: 'return', at: returned.at }], [{ name: 'faultType', type: 'string', values: ['stdException', 'other'] },
    bool('nonemptyMessage')]) }) };
}

export function buildModels(data) {
  const slot = matchSlot(data.syntax, data.storage);
  const controller = matchController(data.syntax, data.boundaries);
  const worker = matchWorker(data.syntax);
  for (const program of [slot.model, controller, worker.model]) prepareProgram(program);
  return { slot, controller, worker };
}
