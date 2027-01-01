import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { parseContract } from '../../src/compile/constraints.mjs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { loadBudgetEvidence } from '../assurance/evaluate.mjs';
import { historyMachine } from './history.mjs';

const fixedRequest = new URL('./retention.json', import.meta.url);
const fixedRequestHash = '8971bf0ee8b64bd0773ff69d83fb9e3847afe3db0c668f9a93d431fe6b93bf8f';
const availableFeatures = ['n', 'i', 'canUndo', 'canRedo'];
const requestFields = new Set(['format', 'requirement', 'forbid', 'environment', 'horizons', 'profiles', 'features']);
const stateKey = ({ n, i }) => n + ':' + i;

function validateRequest(request) {
  assert(request?.format === 'sbs.retention/1' && typeof request.requirement === 'string'
    && request.requirement.length > 0 && request.forbid === 'evicted' && request.environment === 'normal',
  '只支持正常复制时的容量淘汰问题');
  assert(Object.keys(request).every(name => requestFields.has(name)), '请求包含未声明的顶层字段');
  assert(Array.isArray(request.horizons) && request.horizons.length > 0
    && new Set(request.horizons).size === request.horizons.length
    && request.horizons.every(k => Number.isSafeInteger(k) && k >= 0), '步数须是互异的非负安全整数');
  assert(Array.isArray(request.features) && new Set(request.features).size === request.features.length
    && request.features.every(name => availableFeatures.includes(name)), '观察字段未获支持');
  assert(request.profiles && typeof request.profiles === 'object' && !Array.isArray(request.profiles)
    && Object.keys(request.profiles).length > 0, '至少需要一种动作范围');
}

function buildGraph(machine, actions, environment) {
  const legal = new Set(machine.moves.map(({ name }) => name));
  assert(Array.isArray(actions) && actions.length > 0 && new Set(actions).size === actions.length
    && actions.every(name => legal.has(name)), '动作范围含未定义或重复动作');
  const states = machine.states;
  const isState = state => Number.isInteger(state?.n) && Number.isInteger(state.i)
    && state.n >= 1 && state.n <= machine.capacity && state.i >= 0 && state.i < state.n;
  assert(states.every(isState) && isState(machine.initial), '细状态或初态越界');
  const nodes = new Map(states.map(state => [stateKey(state), state]));
  assert.equal(nodes.size, states.length, '细态重复');
  assert.equal(nodes.size, machine.capacity * (machine.capacity + 1) / 2, '细状态域不完整');
  assert(nodes.has(stateKey(machine.initial)), '初态不在已登记细状态域');
  const edges = new Map();
  const reverse = new Map([...nodes.keys()].map(id => [id, []]));
  const choices = new Map();
  const distances = new Map();
  const queue = [];
  let evictionEdges = 0;

  for (const [from, state] of nodes) {
    const outgoing = new Map();
    for (const action of actions) {
      const out = machine.step(state, action, environment);
      assert(isState(out?.state) && typeof out.evicted === 'boolean' && ['ok', 'blocked'].includes(out.exit),
        '正常环境有未定义的容量淘汰转移 ' + from + ' ' + action);
      const to = stateKey(out.state);
      assert(nodes.has(to), '容量淘汰转移离开已登记细状态域');
      const edge = { from, to, action, exit: out.exit, evicted: out.evicted };
      outgoing.set(action, edge);
      if (edge.evicted) {
        evictionEdges++;
        if (!distances.has(from)) {
          distances.set(from, 1);
          choices.set(from, edge);
          queue.push(from);
        }
      } else {
        reverse.get(to).push(edge);
      }
    }
    edges.set(from, outgoing);
  }

  // Seed with the origins of a capacity eviction. Traverse all predecessors
  // without crossing an eviction first. A state unreached after exhaustion has
  // no finite path to an eviction in this complete graph.
  for (let head = 0; head < queue.length; head++) {
    const to = queue[head];
    for (const edge of reverse.get(to)) {
      if (distances.has(edge.from)) continue;
      distances.set(edge.from, distances.get(to) + 1);
      choices.set(edge.from, edge);
      queue.push(edge.from);
    }
  }

  return { nodes, edges, choices, distances, evictionEdges };
}

function shown(graph, { from, to, action, exit, evicted }) {
  return { from: graph.nodes.get(from), action, to: graph.nodes.get(to), exit, evicted };
}

function shortestTrace(graph, start) {
  const trace = [];
  let distance = graph.distances.get(start);
  if (distance === undefined) return trace;
  while (distance > 0) {
    const edge = graph.choices.get(start);
    assert(edge && edge.evicted === (distance === 1), '淘汰距离中的终点不一致');
    trace.push(shown(graph, edge));
    if (!edge.evicted) assert.equal(graph.distances.get(edge.to), distance - 1, '淘汰距离未递减');
    start = edge.to;
    distance--;
  }
  return trace;
}

function subsets(items) {
  let choices = [[]];
  for (const item of items) choices = [...choices, ...choices.map(choice => [...choice, item])];
  return choices.sort((a, b) => a.length - b.length);
}

function minimalProjections(rows, features) {
  let minimumCost = null;
  const choices = [];
  const counterexamples = [];
  const projections = subsets(features);
  for (const fields of projections) {
    const groups = new Map();
    let conflict = null;
    for (const row of rows) {
      const values = fields.map(field => row.features[field]);
      const key = JSON.stringify(values);
      const previous = groups.get(key);
      if (previous && previous.answer !== row.answer) {
        conflict = { fields, values,
          left: { state: previous.state, answer: previous.answer },
          right: { state: row.state, answer: row.answer } };
        break;
      }
      groups.set(key, row);
    }
    if (conflict) {
      counterexamples.push(conflict);
    } else {
      minimumCost ??= fields.length;
      if (fields.length === minimumCost) choices.push(fields);
    }
  }
  return { examined: projections.length, minimumCost, choices, counterexamples };
}

function wordTrace(graph, start, word) {
  return word.map(action => {
    const edge = graph.edges.get(start).get(action);
    start = edge.to;
    return edge;
  });
}

function findWordCounterexample(graph, actions) {
  if (graph.evictionEdges === 0) return null;
  const words = actions.map(name => [name]);
  words.push(...actions.flatMap(first => actions.map(second => [first, second])));
  for (const word of words) {
    const groups = new Map();
    for (const [start, state] of graph.nodes) {
      const distance = graph.distances.get(start) ?? null;
      const key = JSON.stringify([state.i, distance]);
      const trace = wordTrace(graph, start, word);
      const evicted = trace.some(edge => edge.evicted);
      const prior = groups.get(key);
      if (prior && prior.evicted !== evicted) {
        return { word, cursor: state.i, firstPossibleEviction: distance,
          left: { state: prior.state, evicted: prior.evicted, trace: prior.trace.map(edge => shown(graph, edge)) },
          right: { state, evicted, trace: trace.map(edge => shown(graph, edge)) } };
      }
      if (!prior) groups.set(key, { state, trace, evicted });
    }
  }
  return null;
}

function fixedWordPartition(graph) {
  let previous = new Map([...graph.nodes.keys()].map(id => [id, 0]));
  const counts = [1];
  while (true) {
    const groups = new Map();
    const next = new Map();
    for (const [id, outgoing] of graph.edges) {
      // Once the requested event happens, later observations no longer matter
      // to this predicate. Otherwise consult the target's shorter-word class.
      const signature = Array.from(outgoing.values(), edge => edge.evicted ? -1 : previous.get(edge.to)).join(',');
      const parent = previous.get(id);
      if (!groups.has(signature)) groups.set(signature, { index: groups.size, parent });
      const group = groups.get(signature);
      assert.equal(group.parent, parent, '词判定细化合并了已有的区别');
      next.set(id, group.index);
    }
    if (groups.size === counts.at(-1)) {
      return { counts, stabilizationHorizon: counts.length - 1, stableClasses: groups.size };
    }
    counts.push(groups.size);
    previous = next;
  }
}

function editBudget(graph, machine, actions) {
  let growthViolations = 0;
  let evictionViolations = 0;
  let firstViolation = null;
  for (const outgoing of graph.edges.values()) {
    for (const edge of outgoing.values()) {
      const row = shown(graph, edge);
      const cost = row.action === 'edit' ? 1 : 0;
      const limit = row.from.n + cost;
      const badGrowth = row.to.n > limit;
      const badEviction = row.evicted && limit <= machine.capacity;
      growthViolations += Number(badGrowth);
      evictionViolations += Number(badEviction);
      if (badGrowth || badEviction) firstViolation ??= { edge: row, cost, limit, badGrowth, badEviction };
    }
  }
  const initialLength = machine.initial.n;
  const proved = initialLength === 1 && growthViolations === 0 && evictionViolations === 0;
  return { chargedAction: 'edit', initialLength, capacity: machine.capacity,
    checkedEdges: graph.nodes.size * actions.length, growthViolations, evictionViolations, firstViolation,
    proved, guaranteedEdits: proved ? machine.capacity - 1 : null };
}

function analyzeProfile(machine, request, actions) {
  const graph = buildGraph(machine, actions, request.environment);
  const start = stateKey(machine.initial);
  const firstPossibleEviction = graph.distances.get(start) ?? null;
  const rows = [...graph.nodes].map(([id, state]) => ({
    state, features: { ...state, ...machine.observe(state) }, answer: graph.distances.get(id) ?? null,
  }));
  assert(rows.every(({ features }) => typeof features.canUndo === 'boolean' && typeof features.canRedo === 'boolean'),
    '导航观察缺少可核对的布尔值');
  const { counts, stabilizationHorizon, stableClasses } = fixedWordPartition(graph);
  const horizons = request.horizons.map(horizon => {
    const answers = rows.map(row => ({ ...row, answer: row.answer === null || row.answer > horizon }));
    const guaranteed = answers.filter(row => row.answer).length;
    return { horizon, guaranteed, exposed: rows.length - guaranteed,
      initialSafe: firstPossibleEviction === null || firstPossibleEviction > horizon,
      fixedWordClasses: counts[Math.min(horizon, stabilizationHorizon)],
      projections: minimalProjections(answers, request.features) };
  });
  const frequencies = new Map();
  for (const { answer } of rows) frequencies.set(answer, (frequencies.get(answer) ?? 0) + 1);
  return {
    actions, states: rows.length, transitions: rows.length * actions.length,
    evictionEdges: graph.evictionEdges, noReachableEviction: rows.length - graph.distances.size,
    initial: {
      state: machine.initial,
      status: firstPossibleEviction === null ? 'unbounded-in-model' : 'bounded',
      firstPossibleEviction,
      maximumSafeSteps: firstPossibleEviction === null ? null : firstPossibleEviction - 1,
      shortestTrace: shortestTrace(graph, start),
    },
    distanceCounts: [...frequencies].sort(([a], [b]) => (a ?? Infinity) - (b ?? Infinity))
      .map(([distance, count]) => ({ distance, states: count })),
    horizons,
    distanceProjection: minimalProjections(rows, request.features),
    wordPartition: { stabilizationHorizon, stableClasses },
    wordCheck: { throughLength: 2, counterexample: findWordCounterexample(graph, actions) },
    ...(actions.includes('edit') && { editBudget: editBudget(graph, machine, actions) }),
  };
}

export function analyzeRetention(machine, request) {
  validateRequest(request);
  return Object.fromEntries(Object.entries(request.profiles)
    .map(([name, actions]) => [name, analyzeProfile(machine, request, actions)]));
}

export function retentionReport(requestFile) {
  const bytes = readFileSync(requestFile ?? fixedRequest);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (!requestFile) assert.equal(sha256, fixedRequestHash, '容量保留要求的事前封存摘要不符');
  const request = parseContract(bytes.toString('utf8'), 64_000);
  validateRequest(request);
  const { plan } = loadBudgetEvidence('history');
  const versions = plan.versions.map(({ revision, sources, ir }) => ({
    revision, sources, irDigest: jsonDigest(ir), comparator: ir.comparator.strategy,
    profiles: analyzeRetention(historyMachine(ir), request),
  }));
  return {
    format: 'sbs.retention-result/1',
    scope: '正常复制、隔离 JSON 与登记动作范围下的完整有限模型。未运行原件。',
    support: 'null 的首次淘汰距离表示已穷尽逆向路径，请求时限只用于展示。',
    requestSemantics: '计算使用 forbid、environment、profiles、horizons 和 features。requirement 用于说明。',
    plan: plan.seal, requestSha256: sha256, request, versions,
  };
}

function printReport(report, custom) {
  const choices = result => result.choices.map(fields => fields.join('+') || '∅').join(' / ') || '无法判断';
  console.log(report.scope);
  if (custom) console.log(report.requestSemantics);
  for (const { revision, comparator, profiles } of report.versions) {
    for (const [name, profile] of Object.entries(profiles)) {
      const { firstPossibleEviction, maximumSafeSteps, shortestTrace } = profile.initial;
      console.log(revision.slice(0, 8), comparator, name, profile.states + ' 细态', profile.transitions + ' 条转移');
      console.log(firstPossibleEviction === null ? '初态任意有限步均安全'
        : '初态最多保证 ' + maximumSafeSteps + ' 步，第 ' + firstPossibleEviction + ' 步可淘汰');
      if (shortestTrace.length) {
        const word = new Set(shortestTrace.map(step => step.action));
        console.log('最短重放', word.size === 1 ? [...word][0] + ' × ' + shortestTrace.length
          : shortestTrace.map(step => step.action).join(' '));
      }
      console.log('时限 | 保证细态数 | 最少观察字段 | 指定词判定类数');
      for (const row of profile.horizons) {
        console.log(row.horizon, '|', row.guaranteed, '|', choices(row.projections), '|', row.fixedWordClasses);
      }
      console.log('精确距离的最少观察字段', choices(profile.distanceProjection));
      console.log('指定词判定稳定类数', profile.wordPartition.stableClasses, '稳定时限', profile.wordPartition.stabilizationHorizon);
      const counterexample = profile.wordCheck.counterexample;
      if (counterexample) console.log('同游标同最短距离但词结果不同',
        stateKey(counterexample.left.state), stateKey(counterexample.right.state), counterexample.word.join(' '));
      if (profile.editBudget) console.log('只给正文编辑计费', profile.editBudget.proved
        ? '保证 ' + profile.editBudget.guaranteedEdits + ' 次正文编辑，刷新和导航不限次数'
        : '证书未成立，首先失败的动作 ' + profile.editBudget.firstViolation?.edge.action);
    }
  }
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({ options: { json: { type: 'boolean' }, request: { type: 'string' } } });
    const report = retentionReport(values.request);
    if (values.json) console.log(JSON.stringify(report, null, 2));
    else printReport(report, values.request !== undefined);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
