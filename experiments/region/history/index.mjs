import { historyContext, historyGraph } from './model.mjs';

export function history(request) {
  const context = historyContext(request);
  return { graph: historyGraph(context), source: context.source };
}

export function basisFor(graph) {
  if (graph.states.length === 0) return [];
  const ids = new Set(graph.states.map(state => state.id));
  const candidates = new Set(graph.actions);
  for (const state of graph.states) {
    const supported = new Set();
    const seen = new Set();
    for (const edge of state.edges) {
      if (seen.has(edge.action)) {
        supported.delete(edge.action);
        continue;
      }
      seen.add(edge.action);
      if (edge.kind !== undefined || !ids.has(edge.to) || !edge.facts) continue;
      const { exit, calls, notices, evicted } = edge.facts;
      if (Object.keys(edge.facts).length === 4 && ['ok', 'blocked'].includes(exit) && notices === 0
        && Number.isSafeInteger(calls) && calls >= 0 && calls <= 1 && (exit !== 'blocked' || calls === 0)
        && typeof evicted === 'boolean') supported.add(edge.action);
    }
    for (const action of candidates) if (!supported.has(action)) candidates.delete(action);
  }
  return [...candidates];
}

export async function fresh(request, probes) {
  const { capture } = await import('./native.mjs');
  return capture(historyContext(request), probes);
}
