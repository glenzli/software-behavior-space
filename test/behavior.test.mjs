import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read } from '../experiments/behavior/archive.mjs';
import { analyze, execute } from '../src/behavior/ir.mjs';
import { lowerAllocator } from '../src/behavior/rust-mir.mjs';
import { checkResult, covers } from '../src/behavior/check-cover.mjs';
import { power } from '../src/behavior/powers.mjs';
import { orbit } from '../src/behavior/orbit.mjs';
import { conditions, distinguish } from '../src/behavior/difference.mjs';
import { erase, prepareRefresh } from '../src/behavior/erasure.mjs';
import { max, trace } from '../experiments/behavior/actions.mjs';
import { protocols, bad } from '../experiments/behavior/model.mjs';
import { compose } from '../experiments/behavior/link.mjs';
import { emitAllocator, emitLean } from '../experiments/behavior/emit-lean.mjs';
import { checkBridge } from '../experiments/behavior/proof.mjs';
import { schema, findSplit, parameterStudy } from '../experiments/behavior/partition.mjs';
import { query } from '../experiments/behavior/query.mjs';
import { compare } from '../experiments/behavior/study.mjs';

const {
  inputs: { programs: p, link, trial },
  study,
  records,
} = read();

test('source CFG tracks branches, calls, joins and the effect of an injected call', () => {
  const m = p.mask.methods.begin_request;
  assert.deepEqual(m.flow.calls, ['busy']);
  assert.ok(m.flow.joins.length > 0);
  assert.deepEqual(m.flow.writes, ['@active_request_']);
  assert.deepEqual(p.store.methods.captureAutosaveSnapshot.flow.writes, ['@autosave_snapshot_revision_']);
  assert.deepEqual(trial.ir.methods.captureAutosaveSnapshot.flow.writes, [
    '@autosave_snapshot_revision_',
    '@close_photo_after_autosave_',
  ]);
});

test('opaque or recursive call and invalid flow cannot produce a successor', () => {
  const program = analyze({
    methods: {
      self: { params: [], code: [{ op: 'call', name: 'self' }, { op: 'return' }] },
      mixed: {
        params: [],
        code: [
          { op: 'copy', args: [{ v: true }], dst: '@a' },
          { op: 'call', name: 'foreign' },
          { op: 'return' },
        ],
      },
      loop: { params: [], code: [{ op: 'jump', to: 0 }] },
      missing: {
        params: [],
        code: [
          { op: 'branch', args: [{ v: true }], no: 2 },
          { op: 'copy', args: [{ v: false }], dst: '%x' },
          { op: 'return', args: ['%x'] },
        ],
      },
    },
  });
  for (const name in program.methods) {
    const r = execute(program, { '@a': false }, name);
    assert.equal(r.kind, 'unknown');
    assert.ok(!('state' in r));
  }
  assert.equal(execute(p.store, p.store.initial, 'scheduleAutosave', [0]).kind, 'unknown');
  assert.equal(study.observations.store.unknown.length, 8);
});

test('assertion failure is distinct from unknown and normal return', () => {
  const state = execute(p.store, p.store.initial, 'queueVersionLoad', ['v']).state;
  const failure = execute(p.store, state, 'queueVersionSave', ['other']);
  assert.deepEqual(failure, { kind: 'rejected', reason: 'Q_ASSERT' });
  assert.equal(execute(p.store, state, 'hasPendingVersionLoad').out, true);
  assert.equal(execute(p.store, p.store.initial, 'hasPendingVersionLoad').out, false);
});

test('MIR grammar sees arithmetic drift, refuses changed ordering and unknown closures', () => {
  const { actual, changed, wrong, opaque } = link;
  const issue = (ir, s = '0') => execute(ir, { '@sequence': s }, 'next_token');
  assert.equal(issue(actual.issuer, '9').out, '10');
  assert.equal(issue(changed.issuer, '9').out, '11');
  assert.equal(issue(wrong.issuer, '9').out, '9');
  assert.notEqual(emitAllocator(changed.issuer), emitAllocator(actual.issuer));
  assert.equal(issue(opaque.issuer).kind, 'unknown');
  for (const mir of [
    actual.mir.replace('SeqCst', 'Relaxed'),
    actual.mir.replace('return: bb1', 'return: bb2'),
    actual.mir.replace('checked_add', 'wrapping_add'),
  ])
    assert.equal(issue(lowerAllocator(mir)).kind, 'unknown');
  const x = issue(actual.issuer, max);
  assert.deepEqual([x.state['@sequence'], x.out], [max, null]);
  assert.equal(issue(changed.issuer, String(BigInt(max) - 1n)).out, null);
  assert.equal(issue(actual.issuer, '01').kind, 'unknown');
});

test('the no-replay contract depends on the allocation epoch, not just callback order', () => {
  const result = (w) => compose(p.mask, link.actual.issuer, '0', w).split(';').at(-2).charAt(0);
  assert.equal(result('AFAD'), 'N');
  assert.equal(result('AFRAD'), 'Y');
  assert.equal(result('AFRXAD'), 'N');
  assert.equal(result('AFRSAD'), 'N');
  assert.equal(study.linked.classes.restartOnly.accepted, 33);
  assert.equal(study.linked.classes.same.accepted, 0);
});

test('generated Lean blocks are pinned to both summaries and change with either mutation', () => {
  const bridge = checkBridge(p, link);
  assert.equal(bridge.stanza, emitLean(p.mask));
  assert.notEqual(bridge.stanza, emitLean(p.mutant));
  assert.throws(() => checkBridge({ ...p, mask: p.mutant }, link), assert.AssertionError);
  assert.throws(() => checkBridge(p, { ...link, actual: link.wrong }), assert.AssertionError);
  assert.throws(() => emitAllocator(link.opaque.issuer));
});

test('near saturation the barrier excludes replay only after splitting spurious trails', () => {
  const { near, cap } = study.tails;
  const r = near.results.barrier;
  assert.deepEqual(
    r.rounds.map((t) => t.graph.rows.length),
    [3, 4, 5, 6],
  );
  assert.equal(checkResult(near.machine, protocols.barrier, bad, r), true);
  assert.equal(r.kind, 'excluded');
  assert.deepEqual(cap.results.barrier.word, ['X', 'A', 'D']);
  assert.equal(trace(p.cap, 'cap', 'AFXAD').split(';').at(-2).split(':')[0], 'Current');
  assert.equal(trace(p.near, 'near', 'AFXAD').split(';').at(-2).split(':')[0], 'Stale');
});

test('coverage certificates reject a dropped edge, incomplete closure, wrong split or false witness', () => {
  const { near, cap } = study.tails;
  const source = near.results.barrier;
  const graph = structuredClone(source.rounds[0].graph);
  graph.rows[0].pop();
  assert.equal(covers(near.machine, graph), false);
  for (const mutate of [
    (r) => r.rounds.at(-1).reached.splice(0, 1),
    (r) => (r.rounds[0].split.to = -1),
    (r) => (r.rounds[1].graph = null),
  ]) {
    const r = structuredClone(source);
    mutate(r);
    assert.equal(checkResult(near.machine, protocols.barrier, bad, r), false);
  }
  const witness = { ...cap.results.barrier, word: ['D'] };
  assert.equal(checkResult(cap.machine, protocols.barrier, bad, witness), false);
  const labeled = {
    initial: 0,
    step: (q, e) => {
      assert.deepEqual(Object.keys(e), ['op', 'out']);
      return protocols.fresh.step(q, e);
    },
  };
  assert.equal(checkResult(near.machine, labeled, bad, near.results.fresh), true);
});

test('exact powers and budgeted images agree past 30 states, including long cycles', () => {
  const cycle = {
    initial: 0,
    rows: Array.from({ length: 97 }, (_, i) => ({ edges: { a: { to: (i + 1) % 97 } } })),
  };
  const n = 10n ** 25n + 41n;
  const a = power(cycle, n);
  assert.deepEqual(a.from(43), [Number((43n + n) % 97n)]);
  const b = orbit(cycle, n, () => true);
  assert.deepEqual(b.destinations, a.from(0));
  assert.equal(b.period, 97);
  assert.equal(orbit(cycle, n, () => true, 2).kind, 'unknown');
  assert.throws(() => power(cycle, Number(n)));
  assert.throws(() => power(cycle, -1));
  assert.throws(() => a.from(97));
  assert.equal(study.larger.monitor, 38);
  assert.equal(study.larger.lengths.at(-1).byPower.kind, 'unknown');
});

test('empty legal continuation is never a universal success', () => {
  const m = {
    initial: 0,
    rows: [
      { value: false, edges: { go: { to: 1 }, stay: { to: 0 } } },
      { value: true, edges: {} },
    ],
  };
  const good = (r) => r.value;
  assert.deepEqual(power(m, 1).predecessors(good), { may: [0], must: [], unreachable: [1] });
  assert.deepEqual(power(m, 0).predecessors(good), { may: [1], must: [1], unreachable: [] });
  const one = query(p.store, '1', 'S');
  assert.deepEqual([one.may.count, one.must.count, one.unreachable.count], [32, 32, 16]);
  assert.deepEqual(one.must.terms, [{ '@pending_version_load_commit_id_': false }]);
  assert.throws(() => query(p.store, '1', 'Z'));
  assert.throws(() => query(p.store, '1', ''));
});

test('backward conditions are computed for all starts, not only from the empty state', () => {
  const r = query(p.store, '3', 'BTa');
  assert.deepEqual(r.fromEmpty, [false]);
  assert.equal(r.must.count, 32);
  assert.equal(r.may.count, 46);
  assert.deepEqual(r.must.terms, [
    { '@pending_version_save_name_': true },
    { '@close_photo_after_autosave_': true },
  ]);
  assert.deepEqual(query(p.store, '1000000000000').fromEmpty, [false, true]);
  assert.throws(() => conditions([{ x: false }, { x: false }], [true, false]));
});

test('no opaque value may reach a branch or become the bit observation', () => {
  const base = erase(p.store, schema);
  assert.deepEqual([base.graph.rows.length, base.quotient.rows.length], [48, 24]);
  assert.equal(erase(p.store, { ...schema, observe: 'autosaveSnapshotRevision' }).kind, 'unknown');
  assert.equal(
    erase(p.store, { ...schema, actions: { ...schema.actions, '!': 'scheduleAutosave' } }).kind,
    'unknown',
  );
  const { refusal, split } = findSplit(trial.ir);
  assert.equal(refusal.problem.literal, '0');
  assert.equal(erase(trial.ir, schema, { op: 'M', literal: '1' }).kind, 'unknown');
  assert.equal(erase(trial.ir, schema, split).kind, 'computed');
  const other = structuredClone(trial.ir);
  other.methods.captureAutosaveSnapshot.code[0].args[1].v = '7';
  assert.deepEqual(findSplit(other).split, { op: 'M', literal: '7' });
});

test('a parameter distinction invisible in 17843 histories changes the language without changing its size', () => {
  const r = parameterStudy(p.store, records.store, trial);
  assert.equal(r.unchanged, 17843);
  assert.equal(r.control.classes, r.repaired.classes);
  assert.notEqual(r.control.fingerprint, r.repaired.fingerprint);
  assert.deepEqual(r.effect.counts, { 0: 2, 1: 8, 2: 10, 3: 4, never: 24 });
  assert.deepEqual(r.effect.eventual, [{ '@close_photo_after_autosave_': false }]);
  assert.equal(r.example.word, 'ALOZBTa');
  assert.equal(r.nativeWords, 48);
});

test('shortest difference compares outputs, partiality and the current state', () => {
  const m = {
    initial: 0,
    rows: [
      { value: true, edges: { a: { to: 1, out: 0 } } },
      { value: true, edges: {} },
    ],
  };
  const n = structuredClone(m);
  assert.equal(distinguish(m, n), null);
  n.rows[1].edges.z = { to: 1, out: 0 };
  assert.deepEqual(distinguish(m, n), ['a', 'z']);
  n.rows[0].edges.a.out = 1;
  assert.deepEqual(distinguish(m, n), ['a']);
  n.rows[0].value = false;
  assert.deepEqual(distinguish(m, n), []);
});

test('native comparisons bind both the input and every output frame', () => {
  const rows = structuredClone(records.mutant);
  rows[0][1] = rows[0][1].replace('Stale', 'Current');
  assert.throws(() => compare(p.mutant, 'mutant', rows), assert.AssertionError);
  assert.throws(() => compare(p.mutant, 'mutant', records.mutant.toReversed()), assert.AssertionError);
});

test('local update reuses only identical transition laws and still closes the entire graph', () => {
  const update = prepareRefresh(p.store, schema);
  const result = update(trial.ir);
  assert.deepEqual(result.changed, ['M']);
  assert.equal(result.first.work.evaluated, 1);
  assert.deepEqual(result.work, { reused: 768, evaluated: 96, views: 48 });
  assert.deepEqual(result.result, erase(trial.ir, schema, result.split));
  const caller = prepareRefresh(trial.ir, { ...schema, actions: { P: 'requestPhotoClose' } });
  const changed = structuredClone(trial.ir);
  changed.methods.requestPhotoClose.code[0].args[0].v = false;
  assert.deepEqual(caller(changed).changed, ['P']);
  const version = structuredClone(p.store);
  version.methods.captureAutosaveSnapshot.code = structuredClone(
    changed.methods.captureAutosaveSnapshot.code.slice(2),
  );
  const advance = prepareRefresh(version, schema);
  const next = structuredClone(version);
  next.methods.requestPhotoClose.code[0].args[0].v = false;
  const check = advance(next);
  assert.deepEqual(check.changed, ['P', 'M']);
  assert.deepEqual(check.result, erase(next, schema));
});

test('unchanged transition structure still requires rechecking the view and initial shape', () => {
  const update = prepareRefresh(p.store, schema);
  const next = structuredClone(p.store);
  next.initial['@close_after_autosave_'] = true;
  next.methods.hasDeferredCompletionAction.code = [{ op: 'return', args: [{ v: false }] }];
  const out = update(next);
  assert.deepEqual(out.changed, []);
  assert.equal(out.work.evaluated, 0);
  assert.equal(out.work.views, 48);
  assert.deepEqual(out.result, erase(next, schema));
  next.methods.hasDeferredCompletionAction.unknown = 'opaque';
  assert.equal(update(next).result.kind, 'unknown');
});
