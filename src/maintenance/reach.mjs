import assert from 'node:assert/strict';

const validNode = (size, value) => Number.isInteger(value) && value >= 0 && value < size;

function checkEdge(size, edge) {
  assert(typeof edge?.id === 'string' && edge.id.length && typeof edge.action === 'string'
    && validNode(size, edge.from) && validNode(size, edge.to), '边缺少标识、动作或合法端点');
}

function validate(graph) {
  assert(Number.isSafeInteger(graph?.size) && graph.size >= 0 && Array.isArray(graph.roots)
    && Array.isArray(graph.edges), '图缺少稳定的状态域、初始集合或边');
  assert(new Set(graph.roots).size === graph.roots.length, '初态重复');
  assert(graph.roots.every((node) => validNode(graph.size, node)), '初态超出状态域');
  const edgeIds = new Set();
  for (const edge of graph.edges) {
    checkEdge(graph.size, edge);
    assert(!edgeIds.has(edge.id), '边标识重复');
    edgeIds.add(edge.id);
  }
}

export function coldReach(graph) {
  validate(graph);
  const adjacency = Array.from({ length: graph.size }, () => []);
  for (const { from, to } of graph.edges) adjacency[from].push(to);
  const seen = new Set(graph.roots);
  const states = [...graph.roots];
  let examinedEdges = 0;
  for (const from of states) {
    for (const to of adjacency[from]) {
      examinedEdges++;
      if (!seen.has(to)) {
        seen.add(to);
        states.push(to);
      }
    }
  }
  return { states: states.sort((a, b) => a - b), work: { expandedRows: seen.size,
    indexedEdges: graph.edges.length, examinedEdges } };
}

export function verifyReach(graph, certificate) {
  validate(graph);
  assert.equal(certificate?.size, graph.size, '证书状态域不匹配');
  assert.deepEqual(certificate.roots, [...graph.roots].sort((a, b) => a - b), '证书初态不匹配');
  const current = new Map();
  const edges = new Map(graph.edges.map((edge) => [edge.id, edge]));
  const roots = new Set(graph.roots);
  let order;
  let witnessChecks = 0;
  for (const row of certificate.rows) {
    const { state, rank, via } = row;
    assert(validNode(graph.size, state) && !current.has(state)
      && Number.isSafeInteger(rank) && rank >= 0, '证书行无效或状态重复');
    assert(!order || rank > order.rank || (rank === order.rank && state > order.state), '路径见证证书顺序错误');
    order = row;
    if (roots.has(state)) {
      assert(rank === 0 && via === null, '初态的见证必须为空');
    } else {
      const edge = edges.get(via);
      const parent = edge && current.get(edge.from);
      witnessChecks++;
      assert(edge?.to === state && parent && parent.rank < rank, '状态缺少合法的严格降秩前驱');
    }
    current.set(state, row);
  }
  assert(graph.roots.every((root) => current.has(root)), '可达名单漏掉初态');
  let closureEdges = 0;
  for (const edge of graph.edges) {
    if (!current.has(edge.from)) continue;
    closureEdges++;
    assert(current.has(edge.to), '可达名单漏掉从现存可达状态出发的边');
  }
  return { states: [...current.keys()].sort((a, b) => a - b),
    work: { indexedEdges: graph.edges.length, witnessChecks, closureRows: current.size,
      closureInspections: graph.edges.length, closureEdges } };
}

export function startReach(graph) {
  validate(graph);
  const { size } = graph;
  const roots = [...graph.roots].sort((a, b) => a - b);
  const outgoing = Array.from({ length: graph.size }, () => new Map());
  const incoming = Array.from({ length: graph.size }, () => new Map());
  const children = Array.from({ length: graph.size }, () => new Set());
  const byId = new Map();
  const reachable = new Map();
  for (const input of graph.edges) addEdge({ ...input });

  function addEdge(edge) {
    byId.set(edge.id, edge);
    outgoing[edge.from].set(edge.id, edge);
    incoming[edge.to].set(edge.id, edge);
  }

  function deleteEdge(edge) {
    byId.delete(edge.id);
    outgoing[edge.from].delete(edge.id);
    incoming[edge.to].delete(edge.id);
  }

  function discover(edge, newlyReachable) {
    if (reachable.has(edge.to)) return;
    const rank = reachable.get(edge.from).rank + 1;
    reachable.set(edge.to, { state: edge.to, rank, via: edge.id });
    children[edge.from].add(edge.to);
    newlyReachable.push(edge.to);
  }

  function closeForward(queue, work, rows) {
    for (const state of queue) {
      rows.add(state);
      work.forwardRows++;
      for (const edge of outgoing[state].values()) {
        work.forwardEdges++;
        discover(edge, queue);
      }
    }
  }

  for (const state of roots) reachable.set(state, { state, rank: 0, via: null });
  const initialWork = { indexRows: graph.size, indexedEdges: graph.edges.length, forwardRows: 0, forwardEdges: 0 };
  closeForward([...roots], initialWork, new Set());

  function update({ remove = [], add = [] } = {}) {
    const removal = new Set(remove);
    assert(Array.isArray(remove) && Array.isArray(add) && removal.size === remove.length, '边变更列表无效或重复');
    for (const id of removal) assert(byId.has(id), '不能删除当前图中不存在的边');
    const additions = new Set();
    for (const edge of add) {
      checkEdge(size, edge);
      assert(!additions.has(edge.id) && (!byId.has(edge.id) || removal.has(edge.id)), '不能新增重复的边标识');
      additions.add(edge.id);
    }
    const work = { removedEdges: remove.length, addedEdges: add.length,
      forestRows: 0, reverseRows: 0, reverseEdges: 0, additionChecks: 0, forwardRows: 0, forwardEdges: 0 };
    const changedIndex = new Set();
    const touched = new Set();
    const withdrawn = new Set();
    for (const id of removal) {
      const edge = byId.get(id);
      if (reachable.get(edge.to)?.via === id) withdrawn.add(edge.to);
    }
    for (const from of withdrawn) {
      touched.add(from);
      work.forestRows++;
      for (const child of children[from]) withdrawn.add(child);
    }
    for (const state of withdrawn) {
      const { via } = reachable.get(state);
      const parent = byId.get(via).from;
      children[parent].delete(state);
      reachable.delete(state);
    }

    for (const id of removal) {
      const edge = byId.get(id);
      changedIndex.add(edge.from);
      changedIndex.add(edge.to);
      deleteEdge(edge);
    }
    for (const edge of add) {
      changedIndex.add(edge.from);
      changedIndex.add(edge.to);
      addEdge({ ...edge });
    }

    const next = [];
    for (const state of withdrawn) {
      touched.add(state);
      work.reverseRows++;
      for (const edge of incoming[state].values()) {
        work.reverseEdges++;
        if (reachable.has(edge.from) && !withdrawn.has(edge.from)) {
          discover(edge, next);
          break;
        }
      }
    }
    const seedsFromAddedEdges = new Set();
    for (const edge of add) {
      work.additionChecks++;
      if (reachable.has(edge.from) && !withdrawn.has(edge.from) && !seedsFromAddedEdges.has(edge.from)
        && !reachable.has(edge.to)) {
        discover(edge, next);
        seedsFromAddedEdges.add(edge.to);
      }
    }
    closeForward(next, work, touched);

    const netRetired = [...withdrawn].filter((state) => !reachable.has(state)).sort((a, b) => a - b);
    const netAdded = next.filter((state) => !withdrawn.has(state)).sort((a, b) => a - b);
    const recovered = next.length - netAdded.length;
    return {
      ...work, touchedRows: touched.size, indexRowsChanged: changedIndex.size,
      withdrawn: withdrawn.size, recovered, netRetired, netAdded, reached: reachable.size,
    };
  }

  function snapshot() {
    const rows = [...reachable.values()]
      .sort((a, b) => a.rank - b.rank || a.state - b.state).map((row) => ({ ...row }));
    return { size, roots: [...roots], rows };
  }
  return { initialWork, update, snapshot };
}
