import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { explore, census, graphRecords } from '../../src/graph.mjs';
import { plan, allPaths } from '../../src/quotient.mjs';
import { partitionDrift } from '../../src/evolution.mjs';
import { design, designs, full, flag, current } from './model.mjs';
import { diagnose } from './diagnostics.mjs';

export const actions = (paths) => paths.reduce((a, p) => a + p.length, 0);
export const summarize = (p) => ({
  expanded: p.expanded,
  edges: p.edges,
  paths: p.paths.length,
  actions: actions(p.paths),
});
export const methods = { exact: null, full, flag };

export function plans(graph) {
  return {
    tree: allPaths(graph),
    ...Object.fromEntries(Object.entries(methods).map(([name, obs]) => [name, plan(graph, obs).paths])),
  };
}

function summary(graph) {
  const counts = census(graph, 'ok');
  const { prefixes, completions, states, edges, widths } = counts;
  const maxPaths = widths.at(-1).width;
  return {
    design: graph.model.name,
    depth: graph.depth,
    prefixes,
    completions,
    states,
    edges,
    tree: { paths: maxPaths, actions: maxPaths * graph.depth },
    ...Object.fromEntries(
      Object.entries(methods).map(([name, obs]) => [name, summarize(plan(graph, obs))]),
    ),
  };
}

export function compare(before, after) {
  const incremental = explore(after.model, after.depth, before);
  assert.deepEqual(graphRecords(incremental), graphRecords(after));
  return {
    before: before.model.name,
    after: after.model.name,
    work: incremental.work,
    coldMatches: true,
    full: partitionDrift(before, after, full),
    flag: partitionDrift(before, after, flag),
  };
}

// Negative control: the future design changes an existing rule, not just its enabled set.
export function ruleChange(before) {
  const model = before.model;
  const rules = {
    ...model.rules,
    ok(s) {
      const wrong = model.rules.ok(s);
      return { ...wrong, state: { ...wrong.state, saved: current(s) } };
    },
  };
  const changed = { ...model, rules };
  const inc = explore(changed, before.depth, before);
  const cold = explore(changed, before.depth);
  assert.deepEqual(graphRecords(inc), graphRecords(cold));
  const oldRuleCount = before.nodes.filter((n) => n.edges.has('ok')).length;
  const first = before.nodes.find(
    (n) => n.edges.has('ok') && inc.states.get(n.key)?.edges.get('ok')?.to.key !== n.edges.get('ok').to.key,
  );
  assert.ok(inc.work.replaced > 0 && first);
  return { oldRuleCount, work: inc.work, coldMatches: true, firstChanged: [...first.path, 'ok'] };
}

export function modelReport() {
  const graphs = designs.map((name) => explore(design(name), 8));
  return {
    main: graphs.map(summary),
    scaling: [6, 10, 12].flatMap((d) => designs.map((n) => summary(explore(design(n), d)))),
    ambiguity: graphs.map((g) => ({ design: g.model.name, ...diagnose(g) })),
    changes: [compare(graphs[0], graphs[1]), compare(graphs[1], graphs[2])],
    wrongRuleControl: ruleChange(graphs[1]),
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(modelReport(), null, 2));
