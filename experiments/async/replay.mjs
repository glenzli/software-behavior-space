import assert from 'node:assert/strict';
import { isDeepStrictEqual as same } from 'node:util';
import { get, read, digest, design } from './archive.mjs';
import { revisions, sources, catalog } from './source.mjs';
import { online, audit } from './online.mjs';
import { readTape } from './tape.mjs';
import { calibration, paths, nodes, words, routes, held, suffix } from './cases.mjs';
import { observable, judge } from './challenge.mjs';
import { costs } from './update.mjs';

export function* history(dir, { source = false, until } = {}) {
  const protocol = read(dir, 'protocol'),
    paid = read(dir, 'online'),
    seal = read(dir, 'manifest');
  assert.deepEqual(design(), { code: protocol.code, cases: protocol.cases });
  assert.equal(digest(protocol), paid.protocol);
  assert.equal(digest(paid), seal.online);
  if (source) assert.deepEqual(revisions(), protocol.versions);
  let previous;
  for (const v of protocol.versions) {
    const saved = get(dir, 'run-' + v.n, paid.receipts[v.n]);
    if (source) assert.deepEqual(catalog(sources(v)), saved.meta);
    const main = readTape(saved.tape);
    const result = online(saved.meta, previous, main.run);
    main.done();
    const data = get(dir, 'audit-' + v.n, seal.audits[v.n]);
    const values = readTape(data.values),
      plain = readTape(data.plain);
    const actual = audit(values.run, plain.run, result.graph);
    values.done();
    plain.done();
    yield { v, previous, result, actual };
    previous = result;
    if (until === v.n) return;
  }
}

export function compare(routes, original) {
  assert.equal(routes.length, original.length);
  for (const [i, route] of routes.entries()) {
    assert.deepEqual(route.map(observable), original[i], 'private access changed behavior');
  }
}
function countErrors(model, truth) {
  const bad = [],
    raw = [];
  for (let id = 0; id < nodes.length; id++) {
    const predicted = model.frames[id];
    if (!same(observable(predicted), observable(truth[id]))) bad.push(id);
    if (!same(predicted, truth[id])) raw.push(id);
  }
  return {
    public: bad.length,
    all: raw.length,
    first: words[raw[0]] ?? null,
    paths: routes.filter((ids) => ids.some((id) => raw.includes(id))).length,
  };
}
export function evaluate({ v, previous, result, actual }) {
  const { graph, full, training, model, reuse } = result;
  compare(actual.inspected, actual.continuous);
  compare(actual.mapped, actual.original);
  const truth = [actual.inspected[0][0]];
  for (const [i, route] of routes.entries()) {
    assert.deepEqual(actual.inspected[i][0], truth[0]);
    for (const [j, id] of route.entries()) {
      const row = actual.inspected[i][j + 1];
      if (truth[id]) assert.deepEqual(row, truth[id], 'unstable prefix ' + words[id]);
      truth[id] = row;
    }
  }
  const lookup = new Map(words.map((w, i) => [w, i]));
  for (const trial of actual.trials) {
    assert.deepEqual(trial.route[0], truth[lookup.get(trial.word)], 'unstable challenge');
  }
  for (const [i, id] of graph.paid.entries()) {
    assert.deepEqual(actual.root[i].at(-1), truth[id], 'unstable root replay');
  }
  const trainActions = reuse ? 0 : calibration.reduce((sum, w) => sum + w.length + 2 * suffix.length, 0);
  const changed = previous
    ? truth
        .slice(1)
        .filter((frame, i) => !same(observable(frame), observable(previous.graph.frames[i + 1]))).length
    : null;
  return {
    ...v,
    model,
    reuse,
    training: judge(training, graph.meta, model),
    held: judge(actual.trials, graph.meta, model),
    trainActions,
    changed,
    incremental: costs(graph),
    rebuild: costs(full),
    errors: countErrors(graph, truth),
    rebuildErrors: countErrors(full, truth),
  };
}
export function summary(dir, options = {}) {
  const rows = Array.from(history(dir, options), evaluate);
  return {
    paths: paths.length,
    actions: paths.reduce((s, w) => s + w.length, 0),
    prefixes: words.length - 1,
    held: held.length,
    calibration: calibration.length,
    rows,
  };
}
