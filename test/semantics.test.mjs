import { test } from 'node:test';
import assert from 'node:assert/strict';
import { census, explore, follow, graphRecords } from '../src/graph.mjs';
import { allPaths, plan, separate, signatures } from '../src/quotient.mjs';
import { passedPrefixes, selectReruns } from '../src/evolution.mjs';
import { contains, orderedCover, sampleActions } from '../src/sequences.mjs';
import { coverage } from '../experiments/paint/coverage.mjs';
import { designs, design, flag, full } from '../experiments/paint/model.mjs';
import { actions, compare, plans, ruleChange } from '../experiments/paint/model-report.mjs';
import { diagnose } from '../experiments/paint/diagnostics.mjs';

// Independent oracle enumerates complete suffix languages and output words, with no interning.
function language(n, h, obs) {
  const words = [];
  function visit(node, input, output) {
    words.push([input, output]);
    if (input.length === h) return;
    for (const e of node.edges.values()) {
      visit(e.to, [...input, e.action], [...output, obs.output(e), obs.state(e.to.state)]);
    }
  }
  visit(n, [], [obs.state(n.state)]);
  return JSON.stringify(words);
}

for (const name of designs) {
  test(name + ' signatures agree with exhaustive suffixes, both directions', () => {
    const g = explore(design(name), 6);
    for (const obs of [full, flag]) {
      const id = signatures(g, obs);
      for (let h = 0; h <= g.depth; h++) {
        const byId = new Map(),
          byWord = new Map();
        for (const n of g.nodes.filter((x) => x.path.length + h <= g.depth)) {
          const word = language(n, h, obs),
            key = id(n, h);
          if (byId.has(key)) assert.equal(byId.get(key), word);
          if (byWord.has(word)) assert.equal(byWord.get(word), key);
          byId.set(key, word);
          byWord.set(word, key);
        }
      }
    }
  });

  test(name + ' representative paths cover every bounded observation obligation', () => {
    const g = explore(design(name), 8);
    const p = plans(g);
    const c = coverage(g, p);
    assert.equal(c.covered.tree.exact, c.exact);
    assert.equal(c.covered.exact.exact, c.exact);
    assert.equal(c.covered.full.full, c.full);
    assert.ok(c.covered.flag.full < c.full);
    const counts = census(g, 'ok');
    assert.equal(p.tree.length, counts.widths.at(-1).width);
    assert.equal(
      new Set(p.tree.flatMap((path) => path.map((_, i) => path.slice(0, i + 1).join('/')))).size,
      counts.prefixes,
    );
    for (const method of ['exact', 'full', 'flag']) {
      for (const path of p[method]) assert.ok(follow(g.root, path));
    }
  });
}

test('earlier eight-step experiment reproduced including the extra undo', () => {
  const before = explore(design('serial'), 8),
    after = explore(design('background'), 8);
  assert.equal(census(before, 'ok').prefixes, 1559);
  assert.equal(census(after, 'ok').prefixes, 6196);
  assert.equal(census(after, 'ok').completions, 969);
  const x = diagnose(before),
    y = diagnose(after);
  assert.equal(x.omit.file.ambiguous, 0);
  assert.equal(y.omit.file.ambiguous, 61);
  assert.equal(y.bit.dirty.ambiguous, 0);
  assert.equal(y.bit.file.ambiguous, 48);
  assert.equal(y.bit.undoDirty.ambiguous, 19);
  assert.equal(y.snapshot.undoDirty.ambiguous, 0);
  assert.equal(y.bit.shortestForPair.flag.suffix.length, 2);
  assert.equal(y.bit.shortestForPair.full.suffix.length, 1);
});

test('guards are distinguished even if all observations are constant', () => {
  const g = explore(design('serial'), 4);
  const obs = { state: () => 0, output: () => 0 };
  const x = follow(g.root, ['edit']),
    y = follow(g.root, ['start']);
  assert.equal(separate(x, y, obs, 0), null);
  assert.equal(separate(x, y, obs, 1).kind, 'enabled');
  const id = signatures(g, obs);
  assert.notEqual(id(x, 1), id(y, 1));
  assert.throws(() => id(x, 4), RangeError);
  assert.throws(() => follow(g.root, ['undo']));
});

test('cold rebuild agrees after extensions, contraction, and rule replacement', () => {
  const a = explore(design('serial'), 8),
    b = explore(design('background'), 8);
  const c = explore(design('recovery'), 8);
  for (const [x, y] of [
    [a, b],
    [b, c],
    [c, b],
    [b, a],
  ]) {
    const inc = explore(y.model, 8, x);
    assert.deepEqual(graphRecords(inc), graphRecords(y));
    assert.equal(inc.work.evaluated + inc.work.reused, y.edges);
    assert.equal(inc.work.reused + inc.work.replaced + inc.work.removed, x.edges);
  }
  const delta = compare(a, b);
  assert.ok(delta.full.splits > 0);
  const w = delta.full.witness;
  assert.equal(separate(follow(a.root, w.historyA), follow(a.root, w.historyB), full, w.horizon), null);
  assert.deepEqual(
    separate(follow(b.root, w.historyA), follow(b.root, w.historyB), full, w.horizon).suffix,
    w.suffix,
  );
  const control = ruleChange(b);
  assert.equal(control.work.replaced, control.oldRuleCount);
  assert.deepEqual(control.firstChanged, ['start', 'edit', 'ok']);
});

test('evidence is exact-prefix only, invalidated by outputs and source changes', () => {
  const g = explore(design('background'), 6);
  const cache = passedPrefixes(g, [['edit', 'start', 'ok', 'undo']], full, 'v1');
  const paths = [
    ['edit', 'start'],
    ['edit', 'start', 'ok'],
    ['start', 'edit', 'ok'],
    ['edit', 'start', 'ok', 'redo'],
  ];
  const { reuse, run } = selectReruns(g, paths, full, 'v1', cache);
  assert.deepEqual(reuse, paths.slice(0, 2));
  assert.deepEqual(run, paths.slice(2));
  assert.equal(selectReruns(g, paths, full, 'v2', cache).reuse.length, 0);
  const obs = { ...full, output: (e) => (e.action === 'ok' ? 'changed' : e.output) };
  assert.deepEqual(selectReruns(g, paths, obs, 'v1', cache).reuse, [paths[0]]);
});

test('gapped ordered triples including repeats, reset and deterministic random budget', () => {
  const g = explore(design('recovery'), 8);
  const p = plan(g, full).paths;
  const { feasible, already, added } = orderedCover(g, 3, p);
  assert.equal(feasible, 512);
  assert.ok(already < feasible);
  assert.ok(!p.some((path) => contains(path, ['ok', 'ok', 'ok'])));
  assert.ok(added.some((path) => contains(path, ['ok', 'ok', 'ok'])));
  assert.equal(orderedCover(g, 3, [...p, ...added]).added.length, 0);
  for (const path of added) assert.ok(follow(g.root, path));
  const tree = allPaths(g);
  const sample = sampleActions(tree, 133, 23);
  assert.equal(actions(sample), 133);
  assert.deepEqual(sample, sampleActions(tree, 133, 23));
  assert.notDeepEqual(sample, sampleActions(tree, 133, 12));
});
