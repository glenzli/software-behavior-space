import assert from 'node:assert/strict';
import { record, scalarType } from '../compile/ir.mjs';
import { canonicalJSON } from '../transfer/challenge.mjs';

const exits = new Set(['ok', 'blocked', 'throw']);
const dimensions = ['observation', 'exit', 'effects', 'disabledCall'];
const modes = new Set(['normal', 'throw-preserve']);
const key = canonicalJSON;

function names(value, label, bound = 128) {
  record(value, null, label);
  const fields = Object.keys(value);
  assert(fields.length > 0 && fields.length <= bound, label + '须是有界非空表');
  return fields;
}

function events(value) {
  return Array.isArray(value) && value.length <= 128
    && value.every(item => typeof item === 'string' && item.length > 0 && item.length <= 256);
}

export function prepareDesign(raw) {
  record(raw, ['format', 'initial', 'states', 'actions', 'environment', 'progress'], '粗设计');
  assert.equal(raw.format, 'sbs.coarse-history/1');
  const states = new Map(Object.entries(raw.states ?? {}));
  const ids = names(raw.states, '粗状态');
  assert(states.has(raw.initial), '初态未声明');
  const observations = new Map();
  let shape;
  for (const [id, observation] of states) {
    const fields = names(observation, '粗观察', 32);
    const schema = Object.fromEntries(fields.map(name => [name, scalarType(observation[name])]));
    assert(Object.values(schema).every(Boolean), '观察必须由标量组成');
    shape ??= schema;
    assert.equal(key(schema), key(shape), '粗状态的观察字段或类型不一致');
    const signature = key(observation);
    assert(!observations.has(signature), '粗状态无法以观察唯一识别');
    observations.set(signature, id);
  }
  const actions = new Map();
  for (const id of names(raw.actions, '粗动作', 64)) {
    const rows = record(raw.actions[id], ids, '粗动作表');
    assert(Object.keys(rows).length === states.size, '粗动作缺少明确后态 ' + id);
    for (const [from, row] of Object.entries(rows)) {
      assert(Array.isArray(row) && row.length >= 2 && ['ok', 'blocked'].includes(row[0])
        && new Set(row.slice(1)).size === row.length - 1 && row.slice(1).every(state => states.has(state)),
      '粗动作的出口或允许后态无效 ' + id + '/' + from);
    }
    actions.set(id, rows);
  }
  const environment = new Map();
  for (const name of names(raw.environment, '环境', 16)) {
    const profile = record(raw.environment[name], ['onEnabled', 'events'], '环境');
    assert(modes.has(profile.onEnabled) && events(profile.events), '环境规则无效 ' + name);
    environment.set(name, profile);
  }
  assert.equal(environment.get('normal')?.onEnabled, 'normal', '必须明确登记正常前缀环境');
  const progress = raw.progress;
  if (progress !== undefined) {
    record(progress, ['action', 'environment', 'while'], '进度');
    assert(actions.has(progress.action) && progress.environment === 'normal'
      && shape[progress.while] === 'bool', '进度的动作、环境或持续条件未声明');
  }
  return { states, observations, actions, environment, progress, initial: raw.initial };
}

function issue(error) {
  return String(error?.message ?? error ?? '桥接不可用').split('\n', 1)[0]
    .replace(/\/(?:Users|home|private|tmp|Volumes)\/\S+/g, '<work>').slice(0, 260);
}

function tryCall(run) {
  try { return { ok: true, value: run() }; }
  catch (error) { return { ok: false, reason: issue(error) }; }
}

function movement(machine, design, required) {
  const shown = new Map();
  for (const move of machine.moves ?? []) {
    record(move, ['name', 'action'], '桥接动作');
    assert(typeof move.name === 'string' && move.name.length && typeof move.action === 'string'
      && move.action.length && !shown.has(move.name), '桥接动作重名或未绑定');
    shown.set(move.name, { ...move, supported: true });
  }
  for (const move of required) {
    const actual = shown.get(move.name);
    if (!actual || actual.action !== move.action) shown.set(move.name, { ...move, supported: false });
  }
  const values = [...shown.values()];
  const represented = new Set(values.map(move => move.action));
  for (const action of design.actions.keys()) {
    if (!represented.has(action)) values.push({ name: 'coarse:' + action, action, supported: false });
  }
  assert(values.length <= 128, '细动作目录超出预算');
  return values;
}

function observe(machine, design, state) {
  const result = tryCall(() => {
    const value = machine.observe(state);
    return { value, coarse: design.observations.get(key(value)) ?? null };
  });
  return result.ok
    ? { ...result.value, ...(result.value.coarse === null && { reason: '细观察无法映射到任一粗状态' }) }
    : { value: null, coarse: null, reason: result.reason };
}

function preparation(machine, design, required) {
  assert(machine && Array.isArray(machine.states) && machine.states.length > 0 && machine.states.length <= 10_000,
    '未提供有界的细状态集合');
  const nodes = new Map();
  for (const state of machine.states) {
    const id = key(state);
    assert(!nodes.has(id), '细状态重复');
    nodes.set(id, { state, ...observe(machine, design, state) });
  }
  const start = tryCall(() => key(machine.initial));
  const initial = start.ok ? nodes.get(start.value) : undefined;
  const moves = movement(machine, design, required);
  assert(nodes.size * moves.length * design.environment.size <= 500_000, '状态、动作与环境的组合超过检查预算');
  return { nodes, start: initial ? start.value : null, moves,
    initial: initial && initial.coarse !== null
      ? { status: initial.coarse === design.initial ? 'safe' : 'violation', state: initial.state,
        expected: design.initial, actual: initial.coarse, observation: initial.value }
      : { status: 'unknown', expected: design.initial, reason: initial?.reason ?? '缺少已登记的细初态' },
  };
}

function fineStep(machine, nodes, state, move, environment) {
  const unknown = { target: null, state: null, exit: null, calls: null, events: null };
  if (!move.supported) return { ...unknown, reason: '缺少这一具体动作的桥接' };
  const result = tryCall(() => machine.step(state, move.name, environment));
  if (!result.ok) return { ...unknown, reason: result.reason };
  const raw = result.value;
  const code = tryCall(() => key(raw?.state));
  const target = code.ok && nodes.has(code.value) ? code.value : null;
  return {
    target, state: target !== null ? nodes.get(target).state : null,
    exit: exits.has(raw?.exit) ? raw.exit : null,
    events: events(raw?.events) ? raw.events : null,
    calls: Number.isSafeInteger(raw?.calls) && raw.calls >= 0 ? raw.calls : null,
    ...(typeof raw?.evicted === 'boolean' && { evicted: raw.evicted }),
    ...(target === null && { reason: '细后态未在声明域内' }),
  };
}

function compare(known, passed) {
  return !known ? 'unknown' : passed ? 'safe' : 'violation';
}

function edge(design, machine, nodes, from, move, environment) {
  const node = nodes.get(from);
  const row = design.actions.get(move.action)?.[node.coarse];
  const actual = fineStep(machine, nodes, node.state, move, environment);
  const target = actual.target === null ? null : nodes.get(actual.target);
  const profile = design.environment.get(environment);
  const imposed = row?.[0] === 'ok' && profile.onEnabled === 'throw-preserve';
  const noInjection = imposed && (actual.calls === null || actual.calls === 0);
  const disabled = row?.[0] === 'blocked';
  const required = row ? {
    exit: imposed ? 'throw' : row[0], states: imposed ? [node.coarse] : row.slice(1),
    events: disabled ? [] : profile.events, calls: disabled ? 0 : null,
  } : null;
  const checks = !move.supported || !required || noInjection
    ? Object.fromEntries(dimensions.map(name => [name, 'unknown']))
    : {
        observation: compare(Boolean(target && target.coarse !== null), required.states.includes(target?.coarse)),
        exit: compare(actual.exit !== null, actual.exit === required.exit),
        effects: compare(actual.events !== null, key(actual.events) === key(required.events)),
        disabledCall: disabled ? compare(actual.calls !== null, actual.calls === 0) : 'inapplicable',
      };
  const status = Object.values(checks).includes('violation') ? 'violation'
    : Object.values(checks).includes('unknown') ? 'unknown' : 'safe';
  const reason = !move.supported ? '缺少这一具体动作的桥接'
    : !required ? node.reason ?? '细动作没有相应粗动作'
    : noInjection ? '没有核实可触发此失败环境的调用'
    : status === 'unknown' ? actual.reason ?? target?.reason ?? '细边缺少可核对结果' : null;
  return {
    from, move: move.name, action: move.action, environment, required, actual,
    observation: { from: node.coarse, after: target?.coarse ?? null, value: target?.value ?? null },
    injection: !imposed ? 'inapplicable' : noInjection ? 'unverified' : 'called',
    checks, status, ...(reason && { reason }),
  };
}

function concreteTable(design, machine, { nodes, moves }) {
  return new Map([...design.environment.keys()].map(environment => [environment,
    new Map([...nodes.keys()].map(from => [from, moves.map(move => edge(design, machine, nodes, from, move, environment))])),
  ]));
}

function reach(normal, start) {
  const paths = new Map();
  if (start === null) return { paths, missing: 0, complete: false };
  paths.set(start, { depth: 0, previous: null });
  const queue = [start];
  let missing = 0;
  for (let index = 0; index < queue.length; index++) {
    const from = queue[index];
    for (const step of normal.get(from)) {
      const { target, exit } = step.actual;
      if (target === null || exit === null) { missing++; continue; }
      if (paths.has(target)) continue;
      paths.set(target, { depth: paths.get(from).depth + 1, previous: from, move: step.move, status: step.status });
      queue.push(target);
    }
  }
  return { paths, missing, complete: missing === 0 };
}

function pathTo(paths, end) {
  if (!paths.has(end)) return null;
  const prefix = [];
  for (let cursor = paths.get(end); cursor.previous !== null; cursor = paths.get(cursor.previous)) {
    prefix.push({ move: cursor.move, status: cursor.status });
  }
  return prefix.reverse();
}

function witness(step, paths, nodes, complete) {
  if (!step) return null;
  const prefix = pathTo(paths, step.from);
  return {
    state: nodes.get(step.from).state, move: step.move, action: step.action, environment: step.environment,
    required: step.required, actual: step.actual, observation: step.observation, checks: step.checks,
    prefix, steps: prefix ? prefix.length + 1 : null,
    support: prefix ? complete ? 'shortest-normal-prefix' : 'shortest-known-normal-prefix' : 'declared-state-only',
  };
}

function closest(items, paths, accept) {
  let choice;
  let depth = Infinity;
  for (const item of items) {
    if (!accept(item)) continue;
    const locality = paths.get(item.from)?.depth ?? Infinity;
    if (!choice || locality < depth) { choice = item; depth = locality; }
  }
  return choice;
}

function counts(rows, scopeComplete = true) {
  const result = {
    edges: rows.length, safe: 0, violation: 0, unknown: 0, faultCalls: 0, faultUnverified: 0,
    deviations: Object.fromEntries(dimensions.map(name => [name, 0])),
  };
  for (const row of rows) {
    result[row.status]++;
    if (row.injection === 'called') result.faultCalls++;
    if (row.injection === 'unverified') result.faultUnverified++;
    for (const name of dimensions) if (row.checks[name] === 'violation') result.deviations[name]++;
  }
  return { ...result, status: result.violation > 0 ? 'violation'
    : result.edges === 0 || result.unknown > 0 || !scopeComplete ? 'unknown' : 'safe' };
}

function summarized(items, machine, normal) {
  const declared = counts(items);
  const reachable = counts(items.filter(row => normal.paths.has(row.from)), normal.complete);
  const find = accept => witness(closest(items, normal.paths, accept), normal.paths, machine.nodes, normal.complete);
  const counterexamples = Object.fromEntries(dimensions.map(name => [
    name, declared.deviations[name] ? find(row => row.checks[name] === 'violation') : null,
  ]));
  const missing = declared.unknown ? closest(items, normal.paths, row => row.status === 'unknown') : null;
  return { declared, reachable, counterexamples,
    unknownExample: missing ? { ...find(row => row.status === 'unknown'), reason: missing.reason } : null };
}

function environments(table, machine, normal) {
  return [...table].map(([name, layer]) => {
    const items = [...layer.values()].flat();
    const result = summarized(items, machine, normal);
    return { name, ...result, actions: machine.moves.map(move => ({
      name: move.name, action: move.action, supported: move.supported,
      ...summarized(items.filter(row => row.move === move.name), machine, normal),
    })) };
  });
}

function rank(machine, node) {
  const result = tryCall(() => machine.rank(node.state));
  return result.ok && Number.isSafeInteger(result.value) && result.value >= 0 ? result.value : null;
}

function progressFor(design, machine, prepared, table, normal) {
  const rule = design.progress;
  if (!rule) return { status: 'unknown', reason: '未声明进度义务' };
  const layer = table.get(rule.environment);
  const evaluated = [];
  let terminal = 0;
  for (const from of normal.paths.keys()) {
    const current = prepared.nodes.get(from);
    const guard = current.value?.[rule.while];
    if (guard === false) { terminal++; continue; }
    const choices = layer.get(from).filter(row => row.action === rule.action);
    for (const row of choices) {
      const target = prepared.nodes.get(row.actual.target);
      const first = rank(machine, current);
      const next = target ? rank(machine, target) : null;
      let status = 'unknown';
      let reason = '进度条件、执行或非负整数秩未核验';
      if (guard === true && row.actual.exit !== null && row.actual.exit !== 'ok') {
        status = 'violation'; reason = '持续条件为真时规定动作未成功';
      } else if (guard === true && row.actual.exit === 'ok' && first !== null && next !== null) {
        status = next < first ? 'safe' : 'violation';
        reason = next < first ? null : '已知后态秩未严格下降';
      }
      evaluated.push({ ...row, outcome: status, ranks: [first, next], ...(reason && { progressReason: reason }) });
    }
  }
  const safe = evaluated.filter(row => row.outcome === 'safe').length;
  const certificateFailures = evaluated.filter(row => row.outcome === 'violation').length;
  const unknown = evaluated.filter(row => row.outcome === 'unknown').length;
  const status = certificateFailures || unknown || !normal.complete ? 'unknown' : 'safe';
  const record = closest(evaluated, normal.paths, row => row.outcome === 'violation')
    ?? closest(evaluated, normal.paths, row => row.outcome === 'unknown');
  return {
    status, rule, terminal, safe, unknown, certificateFailures,
    rankCertificate: certificateFailures ? 'rejected' : status === 'safe' ? 'established' : 'unknown',
    maxSteps: status === 'safe' ? evaluated.reduce((bound, row) => Math.max(bound, row.ranks[0]), 0) : null,
    assumptions: ['连续执行所声明的动作', '每个动作能完成', '期间没有其他操作改变该状态'],
    witness: record ? { ...witness(record, normal.paths, prepared.nodes, normal.complete),
      ranks: record.ranks, reason: record.progressReason } : null,
  };
}

function unavailable(design, reason) {
  return { format: 'sbs.finite-simulation/1', status: 'unknown', reachStatus: 'unknown',
    initial: { status: 'unknown', expected: design.initial, reason }, declaredStates: null, capacity: null,
    environments: [], reach: { states: 0, complete: false, missing: null },
    progress: { status: 'unknown', reason },
  };
}

export function checkSimulation(raw, machine, { requiredMoves = [], unavailableReason } = {}) {
  const design = prepareDesign(raw);
  if (!machine) return unavailable(design, unavailableReason ?? '缺少具体程序桥接');
  const prepared = tryCall(() => preparation(machine, design, requiredMoves));
  if (!prepared.ok) return unavailable(design, prepared.reason);
  const fine = prepared.value;
  const table = concreteTable(design, machine, fine);
  const normal = reach(table.get('normal'), fine.start);
  const byEnvironment = environments(table, fine, normal);
  function verdict(part) {
    if (fine.initial.status === 'violation' || byEnvironment.some(item => item[part].status === 'violation')) return 'violation';
    return fine.initial.status === 'safe' && byEnvironment.every(item => item[part].status === 'safe') ? 'safe' : 'unknown';
  }
  return {
    format: 'sbs.finite-simulation/1', status: verdict('declared'), reachStatus: verdict('reachable'),
    initial: fine.initial, declaredStates: fine.nodes.size, capacity: Number.isSafeInteger(machine.capacity) ? machine.capacity : null,
    environments: byEnvironment,
    reach: { states: normal.paths.size, complete: normal.complete, missing: normal.missing },
    progress: progressFor(design, machine, fine, table, normal),
  };
}
