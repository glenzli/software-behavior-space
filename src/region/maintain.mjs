import { graphInput, queryInput } from './input.mjs';
import { repairLabels } from './repair.mjs';
import { describeDistances, incomingEdges, projectDistances, regionCertificate } from './solve.mjs';

const terminals = ['bad', 'unknown'];

function sameList(before, after) {
  return before.length === after.length && before.every((value, index) => Object.is(value, after[index]));
}

function offer(edge, terminal, getDistance) {
  if (edge?.kind === terminal) return 1;
  if (edge?.kind !== 'pass') return 0;
  const target = getDistance(edge.to);
  return target > 0 ? target + 1 : 0;
}

function diffGraph(previousSnapshot, next) {
  const previous = previousSnapshot?.model;
  const seeds = { bad: new Set(), unknown: new Set() };
  const alignment = next.rows.map(({ id }) => previous?.stateIndex.get(id) ?? -1);
  const addedStates = alignment.filter(index => index === -1).length;
  const before = previous?.rows.length ?? 0;
  const after = next.rows.length;
  const removedStates = before - (after - addedStates);
  const states = { before, after, added: addedStates, removed: removedStates };
  const previousActions = previous?.actions ?? [];
  const commonBefore = previousActions.filter(action => next.actionIndex.has(action));
  const commonAfter = next.actions.filter(action => previous?.actionIndex.has(action));
  const compared = (after - addedStates) * commonAfter.length;
  const edges = { compared, added: after * next.actions.length - compared,
    removed: before * previousActions.length - compared, changed: 0,
    orderChanged: !sameList(commonBefore, commonAfter), indexed: 0 };
  const oldActionIndices = next.actions.map(action => previous?.actionIndex.get(action));
  const removedActions = previousActions.flatMap((action, index) => next.actionIndex.has(action) ? [] : [index]);

  for (const [index, row] of next.rows.entries()) {
    const prior = previous?.rows[alignment[index]];
    if (!prior) {
      for (const terminal of terminals) seeds[terminal].add(index);
      continue;
    }
    function markAffected(before, after) {
      for (const terminal of terminals) {
        const labels = previousSnapshot.labels[terminal].distance;
        const current = labels[alignment[index]];
        const lost = offer(before, terminal, target => labels[target]);
        const gained = offer(after, terminal, target => labels[alignment[target]]);
        // An initially longer term can matter later only if the source loses
        // support or its target improves. Both events follow the new reverse graph.
        if ((lost > 0 && lost === current) || (gained > 0 && (!current || gained <= current))) seeds[terminal].add(index);
      }
    }
    for (const [action, edge] of row.edges.entries()) {
      const oldIndex = oldActionIndices[action];
      const old = oldIndex === undefined ? null : prior.edges[oldIndex];
      if (old?.kind === edge.kind && (edge.kind !== 'pass' || previous.rows[old.to].id === next.rows[edge.to].id)) continue;
      if (old) edges.changed++;
      markAffected(old, edge);
    }
    for (const removed of removedActions) markAffected(prior.edges[removed], null);
  }
  return { alignment, seeds, states, edges };
}

function reusableProjection(previous, model, query, distances) {
  if (!previous || previous.model.rows.length !== model.rows.length
      || !sameList(previous.model.fields, model.fields) || !sameList(previous.query.observe, query.observe)) return false;
  if (model.fields.some(field => previous.query.costs[field] !== query.costs[field])) return false;
  return model.rows.every((row, index) => row.id === previous.model.rows[index].id
    && sameList(row.values, previous.model.rows[index].values) && distances[index].verdict === previous.distances[index].verdict);
}

export function createMaintainer() {
  let previous;
  return (graph, rawQuery) => {
    const model = graphInput(graph);
    const query = queryInput(model, rawQuery);
    const { alignment, seeds, states, edges } = diffGraph(previous, model);
    let incoming;
    function predecessors() {
      if (!incoming) {
        incoming = incomingEdges(model);
        edges.indexed = model.rows.length * model.actions.length;
      }
      return incoming;
    }
    const labels = Object.fromEntries(terminals.map(terminal => [terminal, repairLabels(model, {
      terminal, previous: previous?.labels[terminal], alignment, seeds: seeds[terminal],
      orderChanged: edges.orderChanged, predecessors,
    })]));
    const distances = describeDistances(model, query.horizon, labels);
    const reused = reusableProjection(previous, model, query, distances);
    const projection = reused ? previous.projection : projectDistances(model, query, distances);
    const certificate = structuredClone(regionCertificate(model, query, distances, projection));
    const work = { mode: previous ? 'incremental' : 'initial', states, edges,
      distances: Object.fromEntries(terminals.map(terminal => [terminal, labels[terminal].work])),
      projection: { reused, masksEvaluated: reused ? 0 : model.masks } };
    previous = { model, query, labels, distances, projection };
    return { certificate, work };
  };
}
