import assert from 'node:assert/strict';
import { format, graphInput, limits, queryInput, same, verdict, verdicts } from './input.mjs';

export { check } from './check.mjs';

export function supportsDistance(edge, distances, level, terminal) {
  return (edge.kind === terminal && level === 1)
    || (edge.kind === 'pass' && distances[edge.to] > 0 && distances[edge.to] + 1 === level);
}

function shortest(rows, incoming, terminal) {
  const distance = new Int32Array(rows.length);
  const queue = [];
  for (const [index, { edges }] of rows.entries()) {
    if (!edges.some(edge => edge.kind === terminal)) continue;
    distance[index] = 1;
    queue.push(index);
  }
  for (let head = 0; head < queue.length; head++) {
    const next = queue[head];
    for (const from of incoming[next]) {
      if (distance[from] > 0) continue;
      distance[from] = distance[next] + 1;
      queue.push(from);
    }
  }
  const first = rows.map(({ edges }, index) => edges.find(edge =>
    supportsDistance(edge, distance, distance[index], terminal))?.action ?? null);
  return { distance, first };
}

export function incomingEdges(graph) {
  const incoming = graph.rows.map(() => []);
  for (const [index, { edges }] of graph.rows.entries()) {
    for (const { kind, to } of edges) if (kind === 'pass') incoming[to].push(index);
  }
  return incoming;
}

export function describeDistances(graph, horizon, { bad, unknown }) {
  return graph.rows.map(({ id }, index) => ({ id, bad: bad.distance[index] || null,
    unknown: unknown.distance[index] || null, badFirst: bad.first[index], unknownFirst: unknown.first[index],
    verdict: verdict(bad.distance[index] || null, unknown.distance[index] || null, horizon) }));
}

function encodeRows(graph) {
  const dictionaries = graph.fields.map(() => new Map());
  return graph.rows.map(({ values }) => values.map((value, field) => {
    const dictionary = dictionaries[field];
    if (!dictionary.has(value)) dictionary.set(value, dictionary.size);
    return dictionary.get(value);
  }));
}

function partition(coded, columns, distances) {
  const groups = new Map();
  for (const [index, codes] of coded.entries()) {
    const values = columns.map(column => codes[column]).join(',');
    if (!groups.has(values)) groups.set(values, { members: [], safe: 0, bad: 0, unknown: 0,
      examples: { safe: null, bad: null, unknown: null }, unsafe: null });
    const group = groups.get(values);
    const answer = distances[index].verdict;
    group.members.push(index);
    group[answer]++;
    group.examples[answer] ??= index;
    if (answer !== 'safe') group.unsafe ??= index;
  }
  return groups.values();
}

function collision(group, distances) {
  const examples = verdicts.filter(kind => group[kind] > 0).map(kind => group.examples[kind]);
  if (examples.length < 2) return null;
  const endpoint = ({ id, verdict }) => ({ id, verdict });
  return { left: endpoint(distances[examples[0]]), right: endpoint(distances[examples[1]]) };
}

function reportBlock(graph, columns, distances, group, difference) {
  const { members, safe, bad, unknown, examples } = group;
  return {
    values: Object.fromEntries(columns.map(column => [graph.fields[column], graph.rows[members[0]].values[column]])),
    size: members.length, safe, bad, unknown,
    verdict: difference ? 'mixed' : distances[members[0]].verdict,
    witnesses: Object.fromEntries(verdicts.map(kind => [kind, distances[examples[kind]]?.id ?? null])),
    collision: difference,
  };
}

function recordCondition(graph, distances, unsafe, covered, group, columns, mask, cost) {
  if (group.unsafe !== null) return null;
  const example = group.members[0];
  const width = graph.rows.length;
  const deletions = [];
  for (const column of columns) {
    const witness = unsafe[(mask ^ (1 << column)) * width + example] - 1;
    if (witness < 0) return null;
    const { id, verdict } = distances[witness];
    deletions.push({ field: graph.fields[column], id, verdict });
  }
  for (const member of group.members) covered[member] = 1;
  return {
    terms: columns.map(column => [graph.fields[column], graph.rows[example].values[column]]),
    covered: group.members.length, cost, deletions,
  };
}

export function projectDistances(graph, query, distances) {
  const width = graph.rows.length;
  const unsafe = new Int32Array(width * graph.masks);
  const covered = new Uint8Array(width);
  const differences = new Array(graph.masks).fill(null);
  const limitsOfObservation = [];
  const conditions = [];
  const minimal = [];
  const coded = encodeRows(graph);
  const observed = query.observe.reduce((mask, field) => mask | (1 << graph.fieldIndex.get(field)), 0);
  for (let mask = 0; mask < graph.masks; mask++) {
    const columns = graph.fields.flatMap((_, index) => mask & (1 << index) ? [index] : []);
    const fields = columns.map(column => graph.fields[column]);
    const cost = fields.reduce((sum, field) => sum + query.costs[field], 0);
    for (const group of partition(coded, columns, distances)) {
      const difference = collision(group, distances);
      differences[mask] ??= difference;
      if (group.unsafe !== null) {
        for (const member of group.members) unsafe[mask * width + member] = group.unsafe + 1;
      } else {
        const condition = recordCondition(graph, distances, unsafe, covered, group, columns, mask, cost);
        if (condition) {
          assert(conditions.length < limits.conditions, '极小局部条件数量超过证书预算');
          conditions.push(condition);
        }
      }
      if (mask === observed) limitsOfObservation.push(reportBlock(graph, columns, distances, group, difference));
    }
    if (differences[mask]) continue;
    const deletions = columns.map(column => ({ field: graph.fields[column], collision: differences[mask ^ (1 << column)] }));
    if (deletions.every(deletion => deletion.collision)) minimal.push({ fields, cost, deletions });
  }
  const minimumCost = minimal.length ? Math.min(...minimal.map(item => item.cost)) : null;
  const leastCost = minimal.filter(item => item.cost === minimumCost).map(({ fields, cost }) => ({ fields, cost }));
  const coverage = { safe: 0, bad: 0, mixed: 0, unknown: 0 };
  for (const block of limitsOfObservation) coverage[block.verdict] += block.size;
  return { blocks: limitsOfObservation, coverage,
    projections: { status: minimal.length ? 'sufficient' : 'impossible', minimal, minimumCost, leastCost,
      collision: differences.at(-1) },
    local: { covered: covered.reduce((sum, value) => sum + value, 0), conditions } };
}

export function regionCertificate(model, normalized, distances, projection) {
  const counts = { states: model.rows.length, actions: model.actions.length, fields: model.fields.length,
    edges: model.explicit, missing: model.missing, safe: 0, bad: 0, unknown: 0 };
  for (const row of distances) counts[row.verdict]++;
  return { format, graph: { identity: model.identity, sha256: model.sha256 }, query: normalized, counts, distances, ...projection };
}

export function solve(graph, query) {
  const model = graphInput(graph);
  const normalized = queryInput(model, query);
  const incoming = incomingEdges(model);
  const bad = shortest(model.rows, incoming, 'bad');
  const unknown = shortest(model.rows, incoming, 'unknown');
  const distances = describeDistances(model, normalized.horizon, { bad, unknown });
  return regionCertificate(model, normalized, distances, projectDistances(model, normalized, distances));
}

export function route(model, distances, id, kind) {
  assert(kind === 'bad' || kind === 'unknown', '见证必须针对坏边或未知边');
  const start = model.stateIndex.get(id);
  assert(start !== undefined && distances.has(id), '见证起点未登记');
  let remaining = distances.get(id)[kind];
  if (remaining === null) return null;
  assert(Number.isInteger(remaining) && remaining > 0 && remaining <= model.rows.length, '见证距离越界');
  const word = [];
  let current = start;
  while (remaining > 0) {
    const state = model.rows[current];
    const proof = distances.get(state.id);
    assert(proof?.[kind] === remaining, '见证前缀未严格缩短距离');
    const action = proof[kind + 'First'];
    const edge = state.edges[model.actionIndex.get(action)];
    assert(edge && edge.kind === (remaining > 1 ? 'pass' : kind), '见证不能重放到指定终结边');
    word.push(action);
    current = edge.to;
    remaining--;
  }
  return word;
}

export function replay(graph, certificate, id, kind) {
  const model = graphInput(graph);
  assert.equal(certificate.format, format);
  same(certificate.graph, { identity: model.identity, sha256: model.sha256 }, '证书细图绑定不同');
  return route(model, new Map(certificate.distances.map(entry => [entry.id, entry])), id, kind);
}
