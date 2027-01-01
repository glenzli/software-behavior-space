import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { buildArena, certify, check, solve, summarize } from '../../../src/diagnose/index.mjs';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';

const inputs = [0, 1, 2];
const comparisons = [[0, 1], [0, 2], [1, 2]];
const permitted = ({ F, G }, input) => G[F[input]];
const aliases = ([i, j], { F }) => F[i] === F[j];
const inspectors = [
  ...comparisons.map(pair => ({ name: 'alias' + pair.join(''), read: table => aliases(pair, table) })),
  ...inputs.map(input => ({ name: 'permit' + input, read: table => permitted(table, input) })),
];

function rename({ F, G }) {
  const order = [...new Set(F)];
  return { table: { F: F.map(key => order.indexOf(key)), G: order.map(key => G[key]) }, order };
}

function buildTables() {
  const concrete = [];
  const representatives = new Map();
  const assigned = [];
  for (const a of inputs) for (const b of inputs) for (const c of inputs) {
    for (let bits = 0; bits < 8; bits++) {
      const table = { F: [a, b, c], G: inputs.map(key => Boolean(bits & (1 << key))) };
      const { table: representative, order } = rename(table);
      const id = JSON.stringify(representative);
      if (!representatives.has(id)) representatives.set(id, representative);
      concrete.push(table);
      assigned.push({ id, order });
    }
  }
  assert.equal(concrete.length, 216);
  const reduced = [...representatives.values()];
  assert.deepEqual(inputs.map(i => reduced.filter(({ G }) => G.length === i + 1).length), [2, 12, 8]);
  assert.equal(new Set(reduced.map(table => JSON.stringify(inspectors.map(({ read }) => read(table))))).size, reduced.length);
  return { concrete, reduced, assigned, representatives };
}

function execute(table, sent, input) {
  const allowed = permitted(table, input);
  const key = 1 << table.F[input];
  const send = allowed && !(sent & key);
  return { allowed, send, next: send ? sent | key : sent };
}

function satisfies(table) {
  let sent = 0;
  let sends = 0;
  for (const input of inputs) {
    const move = execute(table, sent, input);
    sent = move.next;
    sends += Number(move.send);
  }
  return sends <= 1;
}

function verifyMachine(table, representative, order) {
  const physicalKeys = order.reduce((mask, key) => mask | (1 << key), 0);
  function project(bits) {
    assert.equal(bits & ~physicalKeys, 0, '发出集合含不可访问的物理键');
    return order.reduce((mask, key, i) => bits & (1 << key) ? mask | (1 << i) : mask, 0);
  }
  const reachable = new Set([0]);
  const other = new Set();
  for (const sent of reachable) {
    const reducedSent = project(sent);
    assert(!other.has(reducedSent), '可达状态没有双向对应');
    other.add(reducedSent);
    for (const { read } of inspectors) assert.equal(read(table), read(representative), '诊断读数在换名后不同');
    for (const input of inputs) {
      const a = execute(table, sent, input);
      const b = execute(representative, reducedSent, input);
      assert.deepEqual({ ...a, next: project(a.next) }, b, '许可、发送或后继在换名后不同');
      reachable.add(a.next);
    }
  }
  // Every subset of licensed keys is reachable by invoking one request for each key in it.
  assert.equal(other.size, 2 ** representative.G.filter(Boolean).length);
  const licensed = new Set(table.F.filter(key => table.G[key]));
  assert.equal(satisfies(table), licensed.size <= 1);
  assert.equal(satisfies(table), satisfies(representative));
  return reachable.size;
}

function verifyTables({ concrete, reduced, assigned, representatives }) {
  let reachableStates = 0;
  for (const [index, table] of concrete.entries()) {
    const { id, order } = assigned[index];
    reachableStates += verifyMachine(table, representatives.get(id), order);
  }
  return { reachableStates, logicalTransitions: reachableStates * inputs.length, passiveChecks: reachableStates * inspectors.length,
    satisfyingTables: { concrete: concrete.filter(satisfies).length, reduced: reduced.filter(satisfies).length } };
}

function problem(tables, probes) {
  const worlds = tables.map((table, index) => ({ id: 'w' + index, start: 's' + index, label: String(satisfies(table)) }));
  const states = tables.map((table, index) => ({ id: 's' + index,
    moves: probes.map(({ name, read }) => ({ probe: name, seen: String(read(table)), to: 's' + index })) }));
  return { worlds, states, probes: probes.map(({ name }) => name) };
}

function useClock(enabled) {
  const times = {};
  const take = (name, work) => {
    if (!enabled) return work();
    const start = performance.now();
    const value = work();
    times[name] = Math.round((performance.now() - start) * 1000) / 1000;
    return value;
  };
  return { times, take };
}

function measureDiagnosis(tables, probes, timed) {
  const { times, take } = useClock(timed);
  const { model, arena } = take('graph', () => {
    const model = problem(tables, probes);
    return { model, arena: buildArena(model) };
  });
  const solution = take('solve', () => solve(arena));
  const certificate = take('certify', () => certify(arena, solution));
  take('check', () => assert(check(model, certificate)));
  return { times, exact: { worlds: tables.length, problem: certificate.problem, certificate: jsonDigest(certificate),
    ...summarize(certificate) } };
}

function compare(timed) {
  const { times, take } = useClock(timed);
  const tables = take('tables', buildTables);
  const relation = take('machineCheck', () => verifyTables(tables));
  const permissionOnly = inspectors.slice(comparisons.length);
  const cases = {
    concrete: measureDiagnosis(tables.concrete, inspectors, timed),
    reduced: measureDiagnosis(tables.reduced, inspectors, timed),
    permissionOnly: measureDiagnosis(tables.reduced, permissionOnly, timed),
  };
  const { concrete, reduced, permissionOnly: removed } = Object.fromEntries(
    Object.entries(cases).map(([name, row]) => [name, row.exact]));
  assert.deepEqual([concrete.depth, concrete.fixed], [reduced.depth, reduced.fixed], '键重命名改变最少探针数');
  assert(concrete.depth !== null && concrete.fixed !== null);
  assert.deepEqual([removed.depth, removed.fixed], [null, null]);

  const positive = { F: [0, 0, 0], G: [true] };
  const negative = { F: [0, 1, 2], G: [true, true, true] };
  assert(tables.representatives.has(JSON.stringify(positive)) && tables.representatives.has(JSON.stringify(negative)));
  assert(satisfies(positive) && !satisfies(negative));
  const common = permissionOnly.map(({ read }) => read(positive));
  assert.deepEqual(common, permissionOnly.map(({ read }) => read(negative)));
  return {
    exact: { relation, cases: { concrete, reduced, permissionOnly: removed },
      removedAliasWitness: { common, positive, negative }, tables: jsonDigest(tables.concrete), references: jsonDigest(tables.assigned) },
    ms: { ...times, cases: Object.fromEntries(Object.entries(cases).map(([name, row]) => [name, row.times])) },
  };
}

const format = 'sbs.diagnosis.identity/1';
const scope = '只计算显式列举的稳定函数 F、G 和已发物理键集合。没有语言前端或应用执行。';

if (import.meta.main) {
  try {
    const args = process.argv.slice(2);
    assert(args.length === 0 || (args.length === 1 && args[0] === '--verify'), '只接受 --verify');
    if (!args.length) console.log(JSON.stringify({ format, scope, node: process.versions.node, ...compare(true) }, null, 2));
    else {
      const archive = JSON.parse(readFileSync(new URL('./evidence.json', import.meta.url), 'utf8'));
      assert.equal(archive.format, format);
      assert.equal(archive.scope, scope);
      const { exact } = compare(false);
      assert.deepEqual(archive.exact, exact, '冻结的表、对应关系或证书不同');
      const { tables, machineCheck, cases } = archive.ms;
      const times = [tables, machineCheck];
      assert.deepEqual(Object.keys(cases), Object.keys(exact.cases));
      for (const stage of Object.values(cases)) {
        assert.deepEqual(Object.keys(stage), ['graph', 'solve', 'certify', 'check']);
        times.push(...Object.values(stage));
      }
      assert(times.every(value => Number.isFinite(value) && value >= 0), '计时缺失');
      console.log(JSON.stringify({ verified: true, exact, ms: archive.ms }, null, 2));
    }
  } catch (error) {
    process.stderr.write('依赖函数对照失败。' + error.message + '\n');
    process.exitCode = 1;
  }
}
