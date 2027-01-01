const ref = expr => expr?.[0] === 'ref' ? expr[1] : null;
const callee = expr => expr?.[0] === 'call' ? ref(expr[1]) : null;
const bool = expr => expr?.[0] === 'literal' && typeof expr[1] === 'boolean' ? expr[1] : null;
const loc = (method, stmt, position) => ({ method: method.name, position, at: stmt.at });

function writeOf(stmt) {
  const expr = stmt.op === 'effect' ? stmt.expr : null;
  return expr?.[0] === 'assign' && ref(expr[1])
    ? { field: ref(expr[1]), value: expr[2], bool: bool(expr[2]) } : null;
}

function effects(expression) {
  if (expression === undefined) return [];
  const [op, a, b] = expression;
  if (op === 'ref' || op === 'literal') return [];
  if (op === 'not') return effects(a);
  if (op === 'construct-from-ref' && ref(b)) {
    return [{ op: 'return-construction', type: a, source: ref(b), effects: 'unknown' }];
  }
  if (op === 'call' && ref(a)) {
    const args = expression.slice(2);
    const prior = args.map(effects).filter(part => part.length);
    if (prior.length > 1) return [{ op: 'unknown', reason: '多个有作用的 C++ 实参缺少求值顺序' }];
    return [...prior.flat(), { op: 'call', callee: ref(a), args, effects: 'unknown' }];
  }
  return [{ op: 'unknown', reason: '未封闭的表达式形状 ' + String(op) }];
}

function normalize(method) {
  const steps = [];
  const preconditions = [];
  let prefix = true;
  let returned = false;
  for (const [position, stmt] of method.body.entries()) {
    const where = loc(method, stmt, position);
    let expr, context, action;
    if (returned) {
      steps.push({ ...where, op: 'unknown', reason: '出口之后仍有语句' });
      continue;
    }
    const write = writeOf(stmt);
    if (stmt.op === 'assert' && prefix) {
      expr = stmt.test;
      context = 'assert-expression';
      action = { op: 'assert', test: stmt.test, semantics: 'caller-precondition' };
      preconditions.push({ ...where, test: stmt.test, semantics: 'caller-precondition' });
    } else if (write) {
      expr = write.value;
      context = 'write-value';
      action = { op: 'write', ...write };
    } else if (stmt.op === 'local') {
      expr = stmt.expr;
      context = 'initializer';
      action = { op: 'bind', target: stmt.target, type: stmt.type, expression: stmt.expr };
    } else if (stmt.op === 'effect' && callee(stmt.expr) && !stmt.emitted) {
      expr = stmt.expr;
      context = 'effect';
    } else if (stmt.op === 'return') {
      expr = stmt.value;
      context = 'return-expression';
      action = { op: 'return', value: stmt.value ?? null };
      returned = true;
    } else {
      action = { op: 'unknown', reason: '未封闭的语句形状 ' + stmt.op };
    }
    if (stmt.op !== 'assert') prefix = false;
    for (const effect of effects(expr)) steps.push({ ...where, context, ...effect });
    if (action) steps.push({ ...where, ...action });
  }
  if (!returned) steps.push({ method: method.name, at: method.at, position: method.body.length,
    op: 'return', value: null, implicit: true });
  return { method: method.name, at: method.at, preconditions, steps };
}

function shapes(syntax, storage) {
  const fields = new Map(storage.filter(field => field.type === 'bool' && typeof field.initial === 'boolean')
    .map(field => ['this.' + field.name, field]));
  const watchers = new Map(storage.flatMap(field => {
    const type = /^QFutureWatcher<([^>]+)>$/.exec(field.type);
    return type ? [['this.' + field.name, type[1]]] : [];
  }));
  const enters = [], completes = [];
  for (const method of Object.values(syntax)) {
    const firstOther = method.body.findIndex(stmt => stmt.op !== 'assert');
    const prefix = method.body.slice(0, firstOther === -1 ? method.body.length : firstOther);
    const futures = (operation, takesArgs) => method.body.flatMap((stmt, position) => {
      const call = stmt.op === operation ? callee(stmt.expr) : null;
      const watcher = [...watchers.keys()].find(path => call?.startsWith(path + '.'));
      return watcher && (stmt.expr.length > 2) === takesArgs && (operation !== 'local' || stmt.type === watchers.get(watcher)) ? [{
        ...loc(method, stmt, position), call, watcher, ...(operation === 'local' && { result: stmt.target }),
      }] : [];
    });
    const handoffs = futures('effect', true), reads = futures('local', false);
    const returns = method.body.filter(stmt => stmt.op === 'return');
    for (const [position, stmt] of prefix.entries()) {
      const field = ref(stmt.test) ?? (stmt.test[0] === 'not' ? ref(stmt.test[1]) : null);
      if (!fields.has(field)) continue;
      const guard = { ...loc(method, stmt, position), field, required: stmt.test[0] === 'ref' };
      const writes = method.body.flatMap((step, position) => {
        const write = writeOf(step);
        return write?.field === field ? [{ ...loc(method, step, position), ...write }] : [];
      });
      if (!guard.required && writes.length === 1 && writes[0].bool === true && handoffs.length === 1
          && guard.position < writes[0].position && writes[0].position < handoffs[0].position) {
        enters.push({ method, guard, reserve: writes[0], handoff: handoffs[0] });
      }
      if (guard.required && reads.length === 1 && returns.length === 1) {
        const value = returns[0].value;
        const local = ref(value) ?? (value?.[0] === 'construct-from-ref' ? ref(value[2]) : null);
        if (local === reads[0].result && guard.position < reads[0].position) {
          completes.push({ method, guard, read: reads[0], writes });
        }
      }
    }
  }
  return { fields, enters, completes };
}

function exits(action, guard) {
  let occupancy = null;
  const outcomes = [];
  for (const step of action.steps) {
    const { op, at, position } = step;
    if (op === 'assert') {
      outcomes.push({ kind: 'outside-contract', at, position, runtime: 'unknown' });
      if (position === guard.position) occupancy = guard.required;
    } else if (op === 'write' && step.field === guard.field) {
      occupancy = step.bool;
    } else if (op === 'call' || op === 'return-construction') {
      outcomes.push({ kind: 'if-operation-throws', at, position, call: step.callee ?? step.type,
        occupancyBeforeOperation: occupancy, occupancyOnExitWithoutOtherWrites: occupancy,
        unconditionalOccupancyOnExit: null });
    } else if (op === 'return') {
      outcomes.push({ kind: 'normal', at, position, occupancyWithoutOtherWrites: occupancy });
    } else if (op === 'unknown') {
      outcomes.push({ kind: 'unknown', at, position });
      occupancy = null;
    }
  }
  return outcomes;
}

function readers(syntax, field, watcher, entry) {
  const tested = new Set(entry.preconditions.flatMap(({ test }) => effects(test))
    .filter(step => step.op === 'call' && step.callee.startsWith(watcher + '.')).map(step => step.callee));
  const matches = predicate => {
    const rows = Object.values(syntax).filter(({ body }) => body.length === 1 && body[0].op === 'return'
      && predicate(body[0].value));
    return rows.length === 1 ? { method: rows[0].name, at: rows[0].body[0].at, expression: rows[0].body[0].value } : null;
  };
  return { occupancy: matches(expr => ref(expr) === field), futureRunning: matches(expr => tested.has(callee(expr))) };
}

export function recognize({ syntax, storage }) {
  const { fields, enters, completes } = shapes(syntax, storage);
  const pairs = enters.flatMap(enter => completes.filter(complete => enter.guard.field === complete.guard.field
      && enter.handoff.watcher === complete.read.watcher && enter.method.at.file === complete.method.at.file)
    .map(complete => ({ enter, complete })));
  if (pairs.length !== 1) return { status: pairs.length > 1 ? 'unknown' : 'mismatch',
    reason: pairs.length > 1 ? 'ambiguous-dual' : 'no-dual', candidates: { acquire: enters.length, complete: completes.length } };

  const [{ enter, complete }] = pairs;
  const { field } = enter.guard;
  const { watcher } = enter.handoff;
  const entry = normalize(enter.method);
  const completion = normalize(complete.method);
  const gap = entry.steps.filter(step => step.position > enter.guard.position && step.position <= enter.reserve.position
    && (step.op !== 'write' || step.field !== field));
  const release = complete.writes.length === 1 && complete.writes[0].bool === false ? complete.writes[0] : null;
  const releaseOrder = !release ? 'missing-or-different-operand'
    : release.position > complete.read.position ? 'after-result' : 'before-result';
  const blockers = [...entry.steps, ...completion.steps].filter(step => step.op === 'unknown');
  const status = blockers.length ? 'unknown' : releaseOrder === 'after-result' ? 'matched' : 'mismatch';
  const source = fields.get(field);
  const slot = {
    key: { kind: 'constant', value: 'slot' }, scope: 'one-coordinator-instance',
    field, type: source.type, initial: source.initial, at: source.at, watcher,
    guard: 'assert-absent', receiver: 'same', operand: release ? 'same' : 'unconfirmed',
    gap: gap.some(row => row.op !== 'assert') ? 'unclosed' : 'clear',
    release: releaseOrder, assertion: 'caller-precondition',
  };
  const conditions = {
    serializedObjectAndNoOutsideWrites: 'required',
    guardGapHasNoReentryOrSlotMutation: slot.gap === 'clear' ? 'structural' : 'required',
    admittedStartRequiresAbsence: true, unconditionalRuntimeRejection: 'unknown',
    normalReleaseAfterResult: status === 'matched' ? 'structural-under-premises'
      : blockers.length ? 'unknown' : 'unmatched',
    releaseIfResultThrows: blockers.length ? 'unknown' : releaseOrder === 'after-result' ? 'release-not-reached'
      : releaseOrder === 'before-result' ? 'release-before-read' : 'unmatched',
    durability: 'out-of-scope',
  };
  return { status, reason: blockers.length ? 'unknown-syntax' : status === 'mismatch' ? releaseOrder : null,
    slot, conditions, blockers, guardGap: gap,
    acquire: { ...entry, guard: enter.guard, reserve: enter.reserve, handoff: enter.handoff,
      exits: exits(entry, enter.guard) },
    completion: { ...completion, guard: complete.guard, read: complete.read, release,
      exits: exits(completion, complete.guard) },
    accessors: readers(syntax, field, watcher, entry) };
}
