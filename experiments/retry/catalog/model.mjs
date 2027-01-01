import assert from 'node:assert/strict';
import { prepareInvocation, prepareProgram, runStep } from '../../../src/retry/ir.mjs';

const literal = value => ['lit', value];
const variable = name => ['var', name];
const at = (where, statement) => ({ ...statement, at: where });
const fault = (where, reason) => [at(where, { op: 'fail', reason })];
const write = (where, target, expr) => at(where, { op: 'write', target, expr });
const fixture = { file: 'experiments/retry/catalog/probe.rs', line: 1 };
const bool = name => ({ name, type: 'bool' });
const str = (name, values) => ({ name, type: 'string', values });
const state = [str('head', ['e', 'a', 'b', 'x']), bool('ownA'), bool('ownB'), bool('external'),
  str('parentA', ['none', 'e', 'a', 'x']), str('parentB', ['none', 'e', 'a', 'x'])];
export const initial = { head: 'e', ownA: false, ownB: false, external: false, parentA: 'none', parentB: 'none' };

function call(location, name, args, ok, reason) {
  return at(location, { op: 'call', name, args, ok, fail: fault(location, reason) });
}

export function bridgeIR(report, kind) {
  const version = report.versions[kind];
  const commit = version.commit;
  const casAt = report.anchors.ensure_ref_expectation;
  const parent = variable('expected');
  const candidate = variable('candidate');
  const publish = expected => {
    const changes = (suffix, value) => [
      write(commit, 'own' + suffix, literal(true)),
      write(commit, 'parent' + suffix, expected),
      write(commit, 'head', candidate),
      at(commit, { op: 'emit', event: 'own-commit', values: [literal(value), expected] }),
    ];
    return [call(commit, 'transaction', [expected, candidate], [at(commit, { op: 'if',
      test: ['eq', candidate, literal('a')], then: changes('A', 'a'), else: changes('B', 'b') })], 'precommit-abort')];
  };
  const checked = (expected, mismatch) => [call(casAt, 'cas', [expected], [at(casAt, { op: 'if',
    test: ['eq', variable('head'), expected], then: publish(expected), else: mismatch })], 'cas-query-fault')];
  const mismatch = version.hasRebase ? [at(version.retarget, { op: 'let', target: 'rebound', expr: variable('head') }),
    call(version.mismatch, 'readRebase', [variable('rebound')], [
      call(version.prepare, 'prepare', [variable('rebound')], checked(variable('rebound'), fault(casAt, 'second-cas-conflict-outside-isolation')), 'prepare-rejected'),
    ], 'rebase-read-rejected')] : fault(casAt, 'cas-conflict');
  const order = version.order.flatMap(stage => stage === 'commit' ? checked(parent, mismatch)
    : [call(version[stage], stage, [stage === 'prepare' ? parent : candidate], [], stage === 'prepare' ? 'prepare-rejected' : 'receipt-rejected')]);
  order.push(call(fixture, 'transport', [], [], 'response-lost'));
  order.push(at(version.return ?? version.readback, { op: 'return', value: candidate }));
  return { format: 'sbs.retry-ir/1', state, operations: {
    autosave: { params: [str('candidate', ['a', 'b']), str('expected', ['e'])], body: order },
    externalCommit: { body: [write(fixture, 'external', literal(true)), write(fixture, 'head', literal('x')),
      at(fixture, { op: 'emit', event: 'external-commit', values: [literal('x')] }), at(fixture, { op: 'return', value: literal('x') })] },
    rewind: { body: [write(report.anchors.set_recipe_ref, 'head', literal('e')),
      at(report.anchors.set_recipe_ref, { op: 'emit', event: 'working-ref-reset', values: [literal('e')] }),
      at(report.anchors.set_recipe_ref, { op: 'return', value: literal('e') })] },
  } };
}

const faults = ['precommit', 'receipt', 'loss', 'concurrent'];
export const caseNames = Object.keys({ rebase: null, strict: null, prepare: null }).flatMap(version =>
  ['normal', ...faults, ...(version === 'prepare' ? ['aba'] : [])].map(scenario => ({ version, scenario })));

function readFrame(out) {
  return { status: out.exit.kind, value: out.exit.result, ...(out.exit.reason ? { reason: out.exit.reason } : {}),
    state: out.state, attempted: out.journal.filter(event => event.op === 'call' && event.name === 'cas').map(event => event.args[0]),
    events: out.events };
}

export function runModel(ir, row, sources) {
  const program = prepareProgram(ir);
  function attempt(state, candidate, faultName = '') {
    const op = prepareInvocation(program, { op: 'autosave', input: { expected: 'e', candidate }, calls: {
      prepare: ['ok', 'ok'], cas: ['ok', 'ok'], transaction: faultName === 'precommit' ? 'fail' : 'ok',
      ...(row.version === 'rebase' ? { readRebase: 'ok' } : {}),
      ...(row.version === 'prepare' ? { ack: faultName === 'receipt' ? 'fail' : 'ok' }
        : { readback: faultName === 'receipt' ? 'fail' : 'ok' }),
      transport: ['loss', 'aba'].includes(faultName) ? 'fail' : 'ok',
    } });
    return runStep(program, state, [], op, { sourceFiles: sources });
  }
  const first = attempt(initial, 'a', row.scenario === 'concurrent' ? 'precommit' : row.scenario);
  let next = first.state, between = null;
  if (row.scenario === 'concurrent' || row.scenario === 'aba') {
    const op = prepareInvocation(program, { op: row.scenario === 'concurrent' ? 'externalCommit' : 'rewind' });
    const action = runStep(program, next, [], op, { sourceFiles: sources });
    between = readFrame(action);
    next = action.state;
  }
  const retry = row.scenario === 'normal' ? null : readFrame(attempt(next, 'b'));
  return { ...row, first: readFrame(first), between, retry };
}

export function assertClaims(row) {
  const { scenario, version, first, between, retry } = row;
  const committed = frame => Number(frame.state.ownA) + Number(frame.state.ownB);
  assert.equal(first.status, scenario === 'normal' ? 'return' : 'fail');
  if (scenario === 'normal') assert.deepEqual([first.state.head, committed(first), retry], ['a', 1, null]);
  if (scenario === 'precommit') assert.deepEqual([first.state.head, committed(first), retry.status, retry.state.head, committed(retry)], ['e', 0, 'return', 'b', 1]);
  if (scenario === 'receipt') {
    if (version === 'prepare') assert.deepEqual([first.state.head, committed(first), retry.status, retry.state.head, committed(retry)], ['e', 0, 'return', 'b', 1]);
    if (version === 'strict') assert.deepEqual([first.state.head, committed(first), retry.status, retry.state.head, committed(retry)], ['a', 1, 'fail', 'a', 1]);
    if (version === 'rebase') assert.deepEqual([first.state.head, committed(first), retry.status, retry.state.head, committed(retry)], ['a', 1, 'return', 'b', 2]);
  }
  if (scenario === 'loss') {
    assert.deepEqual([first.reason, first.state.head, committed(first)], ['response-lost', 'a', 1]);
    if (version === 'rebase') assert.deepEqual([retry.status, retry.state.head, committed(retry)], ['return', 'b', 2]);
    else assert.deepEqual([retry.status, retry.reason, retry.state.head, committed(retry)], ['fail', 'cas-conflict', 'a', 1]);
  }
  if (scenario === 'concurrent') {
    assert.deepEqual([committed(first), between.state.head, between.state.external], [0, 'x', true]);
    if (version === 'rebase') assert.deepEqual([retry.status, retry.state.head, committed(retry), retry.state.parentB, retry.attempted],
      ['return', 'b', 1, 'x', ['e', 'x']]);
    else assert.deepEqual([retry.status, retry.reason, retry.state.head, committed(retry)], ['fail', 'cas-conflict', 'x', 0]);
  }
  if (scenario === 'aba') assert.deepEqual([first.state.head, between.state.head, retry.state.head, committed(retry), retry.attempted],
    ['a', 'e', 'b', 2, ['e']]);
}
