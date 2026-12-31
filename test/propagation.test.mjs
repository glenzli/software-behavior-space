import test from 'node:test';
import assert from 'node:assert/strict';
import { update, explain, support, carry, difference } from '../src/versions/impact.mjs';
import { evidence, get, read } from '../experiments/propagation/archive.mjs';
import { trie } from '../experiments/propagation/cases.mjs';
import { nodes, routes } from '../experiments/propagation/online.mjs';
import { history, replay } from '../experiments/propagation/replay.mjs';
import { business, errors, validity } from '../experiments/propagation/score.mjs';
import { parents, flow } from '../experiments/propagation/lineage.mjs';
import { coalesce } from '../experiments/propagation/reuse.mjs';
import { selected, classifyAll, classify } from '../experiments/propagation/changes.mjs';
import { catalog, instrument } from '../experiments/propagation/source.mjs';

const unit = (hash, ...refs) => ({ hash, refs });
const fields = ['a.x', 'b.y', 'c.z'];
const config = (n) => ({
  fields,
  index: {
    'a.set': unit(n, 'a.x'),
    'a.x': unit(0),
    'b.copy': unit(1, 'a.derived', 'b.y'),
    'a.derived': unit(1, 'a.x', 'a.circular'),
    'a.circular': unit(1, 'a.derived'),
    'b.y': unit(0),
    'c.keep': unit(1, 'c.z'),
    'c.z': unit(0),
    'a.clear': unit(1, 'a.x'),
  },
});
const edge = (method, patch) => ({ calls: [method], patch, reply: true, events: [] });
const initial = { 'a.x': '0', 'b.y': '0', 'c.z': '0' };
const tiny = trie([{ ops: ['a.set', 'c.keep', 'b.copy', 'a.clear', 'b.copy'] }]).nodes;

async function simulate(policy, n, old, omit = false) {
  const queries = [];
  const catalog = config(n);
  if (omit) catalog.index['b.copy'] = unit(1, 'b.y');
  const model = await update({
    nodes: tiny,
    policy,
    old,
    catalog,
    initial,
    version: n,
    pay: async (jobs) =>
      jobs.map(({ op, before, id }) => {
        queries.push(id);
        const patch = {
          'a.set': { 'a.x': String(n) },
          'c.keep': { 'c.z': '1' },
          'b.copy': { 'b.y': before['a.x'] },
          'a.clear': { 'a.x': '0' },
        }[op];
        return edge(op, difference(before, { ...before, ...patch }));
      }),
  });
  return { queries, model };
}

test('reuse skips an unrelated step, preserves its new parent and follows both reads and overwritten fields', async () => {
  const { model: old } = await simulate('slice', 1);
  const { queries, model } = await simulate('slice', 2, old);
  assert.deepEqual(queries, [1, 3, 4, 5]);
  assert.equal(model.edges[2].checked, 1);
  assert.equal(model.states[2]['a.x'], '2');
  assert.deepEqual(model.reasons[3], { cause: 'input', keys: ['a.x'] });
  assert.deepEqual(model.reasons[5], { cause: 'input', keys: ['b.y'] });
  assert.deepEqual(model.states, (await simulate('full', 2, old)).model.states);
  const direct = await simulate('direct', 2, old);
  assert.notDeepEqual(direct.model.states[3], model.states[3]);
  assert.deepEqual(direct.model.states.at(-1), model.states.at(-1));
  assert.deepEqual((await simulate('slice', 2, model)).queries, []);
});

test('missing input in a dependency description can produce a false negative', async () => {
  const old = (await simulate('slice', 1, undefined, true)).model;
  const slice = await simulate('slice', 2, old, true);
  const check = await simulate('full', 2, old, true);
  assert.notDeepEqual(slice.model.states[3], check.model.states[3]);
  assert.deepEqual(slice.queries, [1, 4]);
});

test('old and new binding dependencies, availability and schema retirement', () => {
  const old = config(1),
    next = config(1);
  next.index['a.derived'] = unit(2, 'c.z');
  assert.deepEqual(support(edge('b.copy', {}), old, next), [
    'a.circular',
    'a.derived',
    'a.x',
    'b.copy',
    'b.y',
    'c.z',
  ]);
  next.index['a.new'] = unit(1);
  assert.equal(explain('slice', edge('a.new', {}), old, next, initial, initial).cause, 'code');
  assert.deepEqual(carry({ 'a.x': '1', 'b.new': '7' }, { 'a.x': '3', 'b.gone': '9' }), {
    'a.x': '3',
    'b.new': '7',
  });
});

test('the pinned recognizer follows a binding and rejects an unknown field type', () => {
  const src =
    'QtObject {\n    property int x: 0\n    readonly property bool y: x > 0\n    function read() {\n        return y\n    }\n}';
  const info = catalog({ a: src });
  assert.deepEqual(info.fields, ['a.x']);
  assert.deepEqual(support(edge('a.read', {}), info, info), ['a.read', 'a.x', 'a.y']);
  assert.match(instrument(src, 'a'), /sbsCalls.push\("a.read"\)/);
  assert.throws(() => catalog({ a: src.replace('int x', 'color x') }));
});

test('memoization never crosses a different action, ordered selection, or version', () => {
  const a = { id: 1, op: 'select', before: { f: '["A","B"]' } };
  const m = coalesce();
  assert.deepEqual(m.group([a, { ...a, id: 2 }, { ...a, id: 3, op: 'inspect' }]).ids, [1, 1, 3]);
  const later = { ...a, id: 4 };
  assert.deepEqual(m.group([later, { ...a, id: 5, before: { f: '["B","A"]' } }]).ids, [1, 5]);
  assert.deepEqual(m.representatives, [1, 3, 5]);
  assert.deepEqual(coalesce().group([later]).ids, [4]);
});

test('an edited paid schedule cannot certify an unobserved step', async () => {
  const seal = read(evidence, 'online');
  const first = get(evidence, 'run-326', seal.receipts[326]);
  first.runs.full.checks[0]++;
  await assert.rejects(replay(first), /unpaid job/);
});

test('the selected receipts alone identify a feedback loop and distinguish an unchecked edge', async () => {
  const { previous, model } = await selected(evidence, 642);
  assert.deepEqual(classifyAll(previous, model).counts, { expired: 39, confirmed: 31, inferred: 2077 });
  assert.deepEqual(classify(previous, model, 43), { status: 'inferred', checked: 559 });
  assert.equal(classify(previous, model, 49).status, 'confirmed');
  assert.deepEqual(business(previous.states[52]).candidates, ['B', 'A']);
  assert.deepEqual(business(model.states[52]).candidates, []);
  assert.equal(business(previous.states[55]).primary, 'B');
  assert.equal(business(model.states[55]).primary, 'A');
  const last = classify(previous, model, 56);
  assert.equal(last.status, 'expired');
  assert.deepEqual(
    last.parents.map((entry) => entry.writer),
    [47, 55],
  );
});

test('Shadow selection changes propagate into both consumers and can bypass an unrelated exit', async () => {
  assert.equal(nodes.length - 1, 2147);
  assert.equal(routes.length, 256);
  let observed = false;
  for await (const { prior, current } of history(evidence, { until: 642 })) {
    if (current.n !== 642) continue;
    observed = true;
    const selection = 39,
      comparison = 40,
      candidate = 44;
    const old = prior.models.slice,
      next = current.models.slice;
    assert.equal(next.reasons[selection].cause, 'code');
    assert.equal(next.reasons[43], null);
    assert.equal(next.edges[43].checked, 559);
    for (const id of [comparison, candidate]) {
      assert.equal(next.reasons[id].cause, 'input');
      assert.ok(
        parents(id, old, next).some(
          (x) => x.writer === selection && x.fields.includes('s.selectedPhotoId'),
        ),
      );
      assert.ok(validity(prior, current, id).invalid);
      assert.ok(errors(current.models.direct, current.truth, id).wrong);
      assert.equal(errors(next, current.truth, id).wrong, false);
    }
    assert.equal(old.edges[candidate].reply, true);
    assert.equal(next.edges[candidate].reply, true);
    assert.deepEqual(business(old.states[candidate]).candidates, ['B']);
    assert.deepEqual(business(next.states[candidate]).candidates, ['A']);
    assert.equal(flow(prior, current).unchanged, 26);
  }
  assert.ok(observed);
});
