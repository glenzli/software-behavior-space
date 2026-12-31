import { signatures } from '../../src/quotient.mjs';
import { full } from './model.mjs';

// Distinguish exact source/action coverage from coverage of target-observable obligations.
// For each source's shortest distance, track its entire remaining observation horizon.
// Earlier tests may cover shorter horizons, never the reverse.
export function coverage(graph, suites) {
  const id = signatures(graph, full);
  const obligations = new Set();
  for (const node of graph.nodes) {
    const h = graph.depth - node.path.length;
    for (const a of node.edges.keys()) obligations.add([h, id(node, h), a].join('/'));
  }
  const covered = {};
  for (const [name, paths] of Object.entries(suites)) {
    const exact = new Set(),
      fullSeen = new Set();
    for (const path of paths) {
      let node = graph.root;
      for (const [index, a] of path.entries()) {
        const edge = node.edges.get(a);
        exact.add(edge);
        for (let h = graph.depth - index; h > 0; h--) {
          const key = [h, id(node, h), a].join('/');
          if (obligations.has(key)) fullSeen.add(key);
        }
        node = edge.to;
      }
    }
    covered[name] = { exact: exact.size, full: fullSeen.size };
  }
  return { exact: graph.edges, full: obligations.size, covered };
}
