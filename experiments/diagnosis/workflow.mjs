import assert from 'node:assert/strict';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { buildArena, solve, certify, check, summarize, step } from '../../src/diagnose/index.mjs';
import { compile, presets } from './questions.mjs';

export async function loadData(source = 'all') {
  const data = { bindings: {}, timing: {} };
  if (['history', 'expanded', 'all'].includes(source)) {
    const history = await import('./history/index.mjs');
    const archive = await history.verify();
    data.history = history.model(archive);
    assert.deepEqual(data.history, archive.original.map(({ id, first, retry }) => ({ id, first, retry })),
      '诊断输入必须与独立采集一致');
    data.bindings.history = jsonDigest(archive);
    data.timing.history = archive.timing;
    if (source !== 'history') {
      const paired = await import('./double/index.mjs');
      const extra = await paired.verify();
      assert.match(extra.evidenceSeal, /^[0-9a-f]{64}$/);
      data.expanded = [...data.history, extra];
      data.bindings.expanded = jsonDigest({ base: data.bindings.history, extra });
    }
  }
  if (['mixed', 'instrumented', 'all'].includes(source)) {
    const shadow = await import('./shadow/index.mjs');
    data.shadow = await shadow.verify();
    data.bindings.shadow = jsonDigest(data.shadow);
    data.timing.shadow = data.shadow.timing;
  }
  return data;
}

export function issue(request, data, times = {}) {
  const start = performance.now();
  function stage(name, operation) {
    const before = performance.now();
    const value = operation();
    times[name] = performance.now() - before;
    return value;
  }
  const { binding, problem } = stage('contract', () => compile(request, data));
  const arena = stage('graph', () => buildArena(problem));
  const solution = stage('kernel', () => solve(arena));
  const certificate = stage('certificate', () => certify(arena, solution));
  stage('check', () => assert(check(problem, certificate)));
  times.total = performance.now() - start;
  return { envelope: { format: 'sbs.diagnosis/1', request, binding, certificate }, problem };
}

// This path reconstructs the population and requirements but never solves them.
export function verifyEnvelope(envelope, data) {
  assert.equal(envelope.format, 'sbs.diagnosis/1');
  const { binding, problem } = compile(envelope.request, data);
  assert.deepEqual(binding, envelope.binding, '目标、来源、范围或观测协议已改变');
  assert(check(problem, envelope.certificate));
  return { envelope, problem };
}

// Equal future transition signatures give a sufficient obstruction. Not
// finding such a pair is inconclusive. The lower certificate still works
// when different first probes admit different adverse pairs.
function obstruction(problem, members) {
  const labels = new Map(problem.worlds.map(w => [w.id, w.label]));
  let colors = new Map(problem.states.map(s => [s.id, 0]));
  for (;;) {
    const index = new Map();
    const next = new Map();
    for (const { id, moves } of problem.states) {
      const edges = moves.map(m => JSON.stringify([m.probe, m.seen, colors.get(m.to)]));
      const key = JSON.stringify([colors.get(id), [...new Set(edges)].sort()]);
      if (!index.has(key)) index.set(key, index.size);
      next.set(id, index.get(key));
    }
    if ([...colors].every(([id, color]) => color === next.get(id))) break;
    colors = next;
  }
  const first = new Map();
  for (const [world, state] of members) {
    const item = { world, state, answer: JSON.parse(labels.get(world)) };
    const group = colors.get(state);
    const prior = first.get(group);
    if (!prior) first.set(group, item);
    else if (labels.get(prior.world) !== labels.get(world)) return [prior, item];
  }
  return null;
}

export function consult({ envelope, problem }, readings = []) {
  assert(Array.isArray(readings) && readings.length <= 128, '最多输入 128 个有序读数');
  const { certificate } = envelope;
  const nodes = new Map(certificate.beliefs.map(b => [b.id, b]));
  let id = certificate.start;
  for (const pair of readings) {
    assert(Array.isArray(pair) && pair.length === 2, '读数形如 [探针, 结果]');
    id = step(certificate, id, pair[0], JSON.stringify(pair[1]));
  }
  const belief = nodes.get(id);
  const status = belief.depth === null ? 'unresolvable' : belief.depth === 0 ? 'decided' : 'probe';
  return { initial: summarize(certificate), local: { status, id, observations: readings,
    possibleWorlds: new Set(belief.pairs.map(p => p[0])).size, possibilities: belief.labels.map(v => JSON.parse(v)),
    remaining: belief.depth, next: belief.first,
    equivalentFutures: belief.depth === null ? obstruction(problem, belief.pairs) : null,
    alternatives: belief.actions.map(({ probe, branches }) => ({ probe,
      worstRemaining: belief.counters.find(c => c.probe === probe).depth,
      outcomes: branches.map(({ seen, to }) => ({ seen: JSON.parse(seen), to, remaining: nodes.get(to).depth })) })) } };
}

export function named(name) {
  assert(Object.hasOwn(presets, name), '未知问题，使用 --list 查看预设');
  return structuredClone(presets[name]);
}
