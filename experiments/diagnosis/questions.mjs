import assert from 'node:assert/strict';
import { evaluate, exact, infer, record, scalarType, singleton } from '../../src/compile/ir.mjs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';

// Requirements reference facts of the original execution. The probe vocabulary
// is an independent input. Probe outcomes never include a hidden world ID.
const variable = name => ['var', name];
const lit = value => ['lit', value];
const ok = variable('first.ok');
const future = variable('first.canRedo');
const silent = ['eq', variable('first.notices'), lit(0)];
const atomic = ['or', ok, ['and', future, silent]];
const once = ['le', variable('retry.notices'), lit(1)];
const policy = ['if', ok, once, ['and', future, silent]];
const full = ['first.ok', 'first.notices', 'first.canRedo', 'retry.ok', 'retry.notices', 'retry.canRedo'].map(variable);
const history = (view, ...ask) => ({ source: 'history', view, ask });

const book = {
  atomic: history('open', atomic),
  once: history('open', once),
  both: history('open', ['and', atomic, once]),
  separate: history('open', atomic, once),
  conditional: history('open', policy),
  timeline: history('open', ...full),
  readonly: history('readonly', once),
  late: history('late', atomic),
  acknowledged: history('slot', ok),
  silent: history('slot', silent),
  simultaneous: history('slot', ok, silent),
  accepted: history('slot', ['and', ok, silent]),
  race: history('race', ok, silent),
  snapshot: history('snapshot', ok, silent),
  expanded: { ...history('open', ['and', atomic, once]), source: 'expanded' },
  shortcut: { ...history('open', policy), source: 'expanded' },
  law: history('open', ['eq', ['and', atomic, once], policy]),
  weakened: { ...history('open', ['eq', ['and', atomic, once], policy]), source: 'expanded' },
};

const self = (probe, value, to) => ({ probe, seen: JSON.stringify(value), to });
function historySpace(rows, view) {
  assert(['open', 'readonly', 'late', 'slot', 'race', 'snapshot'].includes(view), '未登记的历史观测协议');
  const probes = ['receipt', 'canRedo', 'count'];
  if (view !== 'readonly' && view !== 'late') probes.push('retry');
  if (view === 'snapshot') probes.push('capture');
  const states = [], subjects = [];
  const reads = (row, to) => [self('receipt', row.ok, to), self('canRedo', row.canRedo, to), self('count', row.notices, to)];
  for (const { id, first, retry } of rows) {
    const a = id + '/first', b = id + '/retry', shut = id + '/closed';
    const send = self('retry', retry.ok, b);
    if (view !== 'late') {
      const deadline = ['slot', 'race', 'snapshot'].includes(view);
      const moves = reads(first, deadline ? shut : a);
      if (view === 'race') moves.push(...reads(first, a));
      if (view === 'snapshot') moves.push(self('capture', [first.ok, first.notices], shut));
      if (view !== 'readonly') moves.push(send);
      states.push({ id: a, moves });
      if (deadline) states.push({ id: shut, moves: [send] });
    }
    if (view !== 'readonly') states.push({ id: b, moves: reads(retry, b) });
    const facts = {};
    for (const [point, step] of Object.entries({ first, retry })) {
      for (const name of ['ok', 'canRedo', 'notices']) facts[point + '.' + name] = step[name];
    }
    subjects.push({ id, start: view === 'late' ? b : a, facts });
  }
  return { probes, states, subjects };
}

// A probe samples one STATED point and lets time pass. It cannot go backwards.
// Script case and revision are evidence metadata, never a free input sensor.
const latest = ['and', ['not', variable('final.busy')],
  ['and', variable('final.results'), ['eq', variable('final.query'), lit('A')]]];
const mixed = (view, version = '353') => ({ source: 'mixed', view, version, ask: [latest] });
const instrumented = (view, ...ask) => ({ source: 'instrumented', view, version: 'both', ask });
const dispatch = variable('callback.startedWorker');
const workers = variable('total.workers');
const shadow = {
  before: mixed('early'), after: mixed('allowFinal'), missed: mixed('late'),
  blind: mixed('noBusy'), unstable: mixed('race'), newer: mixed('early', '493'),
  pooled: mixed('early', 'both'),
  service: instrumented('finalUI', dispatch),
  jobs: instrumented('finalUI', workers),
  traced: instrumented('traced', dispatch, workers),
};

const include = (rows, version) => {
  assert(['353', '493', 'both'].includes(version), '不支持的 Shadow 修订');
  return rows.filter(row => version === 'both' || String(row.revision) === version);
};
const publicRead = frame => [frame.busy, frame.results, frame.query];

function shadowSpace(archive, request) {
  const { source, view, version } = request;
  const mixed = source === 'mixed';
  const input = include(mixed ? archive.rows : archive.instrumentedRows, version);
  assert.equal(input.length, (version === 'both' ? 2 : 1) * (mixed ? 8 : 2));
  const states = [], subjects = [];
  let probes;
  if (mixed) {
    assert(['early', 'allowFinal', 'late', 'noBusy', 'race'].includes(view), '未登记的窗口读数');
    probes = view === 'late' ? ['t3'] : ['t1', 't2', 't3'];
    if (view === 'allowFinal') probes.push('t4');
  } else {
    assert(['finalUI', 'traced'].includes(view), '未登记的插桩读数');
    probes = view === 'finalUI' ? ['ui'] : ['ui', 'starts', 'duringDispatch'];
  }
  for (const row of input) {
    const { frames, word, revision } = row;
    const last = frames.at(-1);
    const id = revision + '/' + word;
    const facts = { 'final.busy': last.busy, 'final.results': last.results, 'final.query': last.query };
    if (mixed) {
      assert.equal(frames.length, 5);
      const state = i => id + '/' + i;
      for (let time = 0; time <= probes.length; time++) {
        const moves = [];
        for (let j = time; j < probes.length; j++) {
          const probe = probes[j];
          const values = publicRead(frames[Number(probe.slice(1))]);
          moves.push(self(probe, view === 'noBusy' ? values.slice(1) : values, state(j + 1)));
          if (view === 'race' && j + 1 < probes.length) moves.push(self(probe, values, state(j + 2)));
        }
        states.push({ id: state(time), moves });
      }
      subjects.push({ id, start: state(0), facts });
    } else {
      facts['callback.startedWorker'] = row.dispatchStarted;
      facts['total.workers'] = row.workers;
      const moves = [self('ui', publicRead(last), id)];
      if (view === 'traced') {
        moves.push(self('starts', row.workers, id), self('duringDispatch', row.dispatchStarted, id));
      }
      states.push({ id, moves });
      subjects.push({ id, start: id, facts });
    }
  }
  return { probes, states, subjects };
}

export const presets = Object.freeze({ ...book, ...shadow });

export function compile(request, data) {
  const { source, ask } = record(request, ['source', 'view', 'version', 'ask'], '问题');
  const pushes = source === 'history' || source === 'expanded';
  assert(pushes || ['mixed', 'instrumented'].includes(source), '没有这个证据来源');
  if (pushes) assert(!Object.hasOwn(request, 'version'), 'History 只使用固定版本');
  assert(Array.isArray(ask) && ask.length > 0 && ask.length <= 12, '需要 1 到 12 个有类型的目标');
  const { probes, states, subjects } = pushes
    ? historySpace(data[source], request.view) : shadowSpace(data.shadow, request);
  const schema = new Map(Object.entries(subjects[0].facts).map(([k, v]) => [k, scalarType(v)]));
  assert([...schema.values()].every(Boolean), '证据不完整');
  const types = ask.map(term => infer(term, schema));
  const worlds = subjects.map(({ id, start, facts }) => {
    const env = new Map(Object.entries(facts).map(([key, value]) => {
      assert.equal(scalarType(value), schema.get(key), '观测类型变化 ' + key);
      return [key, exact(value)];
    }));
    const answer = ask.map((term, i) => {
      const result = singleton(evaluate(term, env));
      assert.equal(scalarType(result), types[i], '未能在声明语义中得到确定的目标值');
      return result;
    });
    return { id, start, label: JSON.stringify(answer) };
  });
  // A different question can have the same finite label table. Bind both levels.
  const binding = { corpus: data.bindings[pushes ? source : 'shadow'],
    requirement: jsonDigest(ask), protocol: jsonDigest({ source, view: request.view,
      version: request.version ?? null, probes, states }), scope: jsonDigest(subjects), types };
  return { binding, problem: { probes, worlds, states } };
}
