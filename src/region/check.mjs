import assert from 'node:assert/strict';
import { record, scalarType } from '../compile/ir.mjs';
import { format, graphInput, limits, queryInput, same, verdict, verdicts } from './input.mjs';

function list(value, limit, label) {
  assert(Array.isArray(value) && value.length <= limit, label + '超过数量上限或格式错误');
  return value;
}

function verifyDistances(model, query, supplied) {
  assert.equal(list(supplied, model.rows.length, '最短距离').length, model.rows.length, '距离证书须覆盖每个起点');
  const table = new Array(model.rows.length);
  for (const item of supplied) {
    record(item, ['id', 'bad', 'unknown', 'badFirst', 'unknownFirst', 'verdict'], '距离证书');
    const index = model.stateIndex.get(item.id);
    assert(index !== undefined && !table[index], '距离起点不存在或重复');
    for (const kind of ['bad', 'unknown']) {
      const distance = item[kind];
      assert(distance === null || (Number.isInteger(distance) && distance >= 1 && distance <= model.rows.length),
        '最短距离越界');
    }
    assert.equal(item.verdict, verdict(item.bad, item.unknown, query.horizon), '时限判定与距离不同');
    table[index] = item;
  }
  for (const [index, { edges }] of model.rows.entries()) {
    for (const terminal of ['bad', 'unknown']) {
      const row = table[index];
      const candidate = edge => {
        if (edge.kind === terminal) return 1;
        if (edge.kind === 'pass' && table[edge.to][terminal] !== null) return 1 + table[edge.to][terminal];
        return Infinity;
      };
      const best = Math.min(...edges.map(candidate));
      assert.equal(row[terminal] ?? Infinity, best, '距离不满足终结边的最短路递推 ' + row.id);
      const first = row[terminal + 'First'];
      if (best === Infinity) assert.equal(first, null, '不可达目标没有首动作');
      else {
        const edge = edges[model.actionIndex.get(first)];
        assert(edge && candidate(edge) === best, '见证首动作不能实现最短距离 ' + row.id);
      }
    }
  }
  return table;
}

function maskOf(model, fields) {
  assert(Array.isArray(fields), '投影字段须为列表');
  let mask = 0;
  for (const field of fields) {
    const index = model.fieldIndex.get(field);
    assert(index !== undefined && !(mask & (1 << index)), '投影字段未知或重复');
    mask |= 1 << index;
  }
  return mask;
}

function columnsOf(model, mask) {
  return [...model.fields.keys()].filter(index => mask & (1 << index));
}

function signature(values, columns) {
  return JSON.stringify(columns.map(column => values[column]));
}

function groupsOf(model, columns) {
  const groups = new Map();
  for (const [index, { values }] of model.rows.entries()) {
    const key = signature(values, columns);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(index);
  }
  return groups;
}

function verifyCollision(model, rows, columns, evidence, block) {
  record(evidence, ['left', 'right'], '冲突见证');
  const positions = [evidence.left, evidence.right].map(item => {
    record(item, ['id', 'verdict'], '冲突起点');
    const index = model.stateIndex.get(item.id);
    assert(index !== undefined, '冲突起点未登记');
    assert.equal(rows[index].verdict, item.verdict, '冲突判定与距离证书不同');
    return index;
  });
  const [left, right] = positions;
  assert(rows[left].verdict !== rows[right].verdict, '相同判定不能作为冲突');
  const leftValues = signature(model.rows[left].values, columns);
  assert.equal(leftValues, signature(model.rows[right].values, columns), '冲突两侧没有共同观察');
  if (block !== undefined) assert.equal(leftValues, block, '冲突见证归入错误观察块');
  return positions;
}

function verifyBlocks(model, rows, query, certificate) {
  const columns = columnsOf(model, maskOf(model, query.observe));
  const groups = groupsOf(model, columns);
  const coverage = { safe: 0, bad: 0, mixed: 0, unknown: 0 };
  for (const block of list(certificate.blocks, groups.size, '观察块')) {
    record(block, ['values', 'size', 'safe', 'bad', 'unknown', 'verdict', 'witnesses', 'collision'], '观察块');
    record(block.values, query.observe, '投影观察');
    assert.equal(Object.keys(block.values).length, columns.length, '投影缺字段');
    const key = JSON.stringify(columns.map(column => {
      const value = block.values[model.fields[column]];
      assert(scalarType(value), '投影观察须为标量');
      return value;
    }));
    const members = groups.get(key);
    assert(members, '观察块不存在或重复');
    groups.delete(key);
    assert.equal(block.size, members.length, '观察块大小不同');
    const answers = { safe: 0, bad: 0, unknown: 0 };
    for (const member of members) answers[rows[member].verdict]++;
    record(block.witnesses, verdicts, '观察块见证');
    for (const kind of verdicts) {
      assert.equal(block[kind], answers[kind], '观察块分类计数不同');
      const id = block.witnesses[kind];
      if (answers[kind] === 0) assert.equal(id, null, '空类别不能有见证');
      else {
        const index = model.stateIndex.get(id);
        assert(members.includes(index) && rows[index].verdict === kind, '观察块见证的归属或判定不同');
      }
    }
    const kinds = verdicts.filter(kind => answers[kind] > 0);
    const status = kinds.length === 1 ? kinds[0] : 'mixed';
    assert.equal(block.verdict, status, '观察块的承诺无效');
    if (status === 'mixed') {
      const pair = verifyCollision(model, rows, columns, block.collision, key).map(index => rows[index].verdict);
      if (answers.safe > 0 && answers.bad > 0) assert(pair.includes('safe') && pair.includes('bad'), '缺少安全与坏边对照');
    } else assert.equal(block.collision, null, '同类观察块没有冲突');
    coverage[status] += members.length;
  }
  assert.equal(groups.size, 0, '观察分块遗漏');
  same(certificate.coverage, coverage, '观察覆盖统计不同');
}

function readMinima(model, evidence, keyOf) {
  const entries = new Map();
  for (const item of evidence) {
    const key = keyOf(item);
    assert(!entries.has(key), '最小性证书重复');
    entries.set(key, item);
  }
  return entries;
}

function conditionKey(model, item) {
  record(item, ['terms', 'covered', 'cost', 'deletions'], '局部条件');
  const values = new Array(model.fields.length);
  const fields = list(item.terms, model.fields.length, '局部条件字面量').map(term => {
    assert(Array.isArray(term) && term.length === 2 && scalarType(term[1]), '条件字面量须为字段与标量');
    const [field, value] = term;
    values[model.fieldIndex.get(field)] = value;
    return field;
  });
  const mask = maskOf(model, fields);
  return mask + ':' + signature(values, columnsOf(model, mask));
}

function verifyDeletions(model, columns, evidence, confirm) {
  const left = new Set(columns);
  for (const entry of list(evidence, columns.length, '单项删除见证')) {
    const column = model.fieldIndex.get(entry?.field);
    assert(left.delete(column), '单项删除见证的字段不存在或重复');
    confirm(entry, columns.filter(index => index !== column));
  }
  assert.equal(left.size, 0, '单项删除缺少见证');
}

function verifyLocal(model, rows, columns, expected, members, cost) {
  assert(expected, '遗漏极小局部条件');
  assert.equal(expected.covered, members.length, '局部条件覆盖量不同');
  assert.equal(expected.cost, cost, '局部条件读取成本不同');
  const values = model.rows[members[0]].values;
  verifyDeletions(model, columns, expected.deletions, (deletion, remainder) => {
    record(deletion, ['field', 'id', 'verdict'], '局部删除见证');
    const index = model.stateIndex.get(deletion.id);
    assert(index !== undefined && rows[index].verdict !== 'safe', '删除见证必须给出未获安全判定的细态');
    assert.equal(rows[index].verdict, deletion.verdict, '删除见证判定不同');
    assert.equal(signature(model.rows[index].values, remainder), signature(values, remainder), '删除见证与余下条件不匹配');
  });
}

function verifySearch(model, rows, query, certificate) {
  const projections = record(certificate.projections, ['status', 'minimal', 'minimumCost', 'leastCost', 'collision'], '投影证书');
  const local = record(certificate.local, ['covered', 'conditions'], '局部证书');
  const proposed = readMinima(model, list(projections.minimal, model.masks, '极小投影'), item => {
    record(item, ['fields', 'cost', 'deletions'], '极小投影');
    return maskOf(model, item.fields);
  });
  const conditions = readMinima(model, list(local.conditions, limits.conditions, '极小局部条件'), item => conditionKey(model, item));
  const width = model.rows.length;
  const safe = new Uint8Array(width * model.masks);
  const sufficient = new Uint8Array(model.masks);
  const cover = new Set();
  const minimal = new Map();

  for (let mask = 0; mask < model.masks; mask++) {
    const columns = columnsOf(model, mask);
    const parentMasks = columns.map(column => mask ^ (1 << column));
    const cost = columns.reduce((total, column) => total + query.costs[model.fields[column]], 0);
    let consistent = true;
    for (const [key, members] of groupsOf(model, columns)) {
      const answers = new Set(members.map(index => rows[index].verdict));
      if (answers.size > 1) consistent = false;
      if (answers.size !== 1 || !answers.has('safe')) continue;
      for (const member of members) safe[mask * width + member] = 1;
      if (parentMasks.some(parent => safe[parent * width + members[0]])) continue;
      const condition = mask + ':' + key;
      verifyLocal(model, rows, columns, conditions.get(condition), members, cost);
      conditions.delete(condition);
      for (const member of members) cover.add(member);
    }
    if (consistent) sufficient[mask] = 1;
    if (!consistent || parentMasks.some(parent => sufficient[parent])) continue;
    const declared = proposed.get(mask);
    assert(declared && declared.cost === cost, '遗漏极小投影或读取成本不同');
    verifyDeletions(model, columns, declared.deletions, (deletion, remainder) => {
      record(deletion, ['field', 'collision'], '全域删除见证');
      verifyCollision(model, rows, remainder, deletion.collision);
    });
    proposed.delete(mask);
    minimal.set(mask, cost);
  }
  assert.equal(proposed.size, 0, '声明了多余的极小投影');
  assert.equal(conditions.size, 0, '声明了多余或不安全的极小局部条件');
  assert.equal(local.covered, cover.size, '局部条件合计覆盖量不同');
  const possible = Boolean(sufficient.at(-1));
  assert.equal(projections.status, possible ? 'sufficient' : 'impossible', '全字段充分性判断不同');
  if (possible) assert.equal(projections.collision, null, '全字段充分时没有冲突');
  else verifyCollision(model, rows, columnsOf(model, model.masks - 1), projections.collision);
  const best = minimal.size > 0 ? Math.min(...minimal.values()) : null;
  assert.equal(projections.minimumCost, best, '全域最少成本不同');
  const winners = new Set([...minimal].filter(([, cost]) => cost === best).map(([mask]) => mask));
  for (const entry of list(projections.leastCost, winners.size, '并列最小成本投影')) {
    record(entry, ['fields', 'cost'], '并列最小成本投影');
    assert(entry.cost === best && winners.delete(maskOf(model, entry.fields)), '最小成本投影错误或重复');
  }
  assert.equal(winners.size, 0, '遗漏并列最小成本投影');
}

export function check(graph, raw, certificate) {
  record(certificate, ['format', 'graph', 'query', 'counts', 'distances', 'blocks', 'coverage', 'projections', 'local'], '证书');
  assert.equal(certificate.format, format);
  const model = graphInput(graph);
  same(certificate.graph, { identity: model.identity, sha256: model.sha256 }, '证书细图绑定不同');
  const query = queryInput(model, raw);
  same(certificate.query, query, '证书问题绑定不同');
  const rows = verifyDistances(model, query, certificate.distances);
  const counts = { states: model.rows.length, actions: model.actions.length, fields: model.fields.length,
    edges: model.explicit, missing: model.missing, safe: 0, bad: 0, unknown: 0 };
  for (const row of rows) counts[row.verdict]++;
  same(certificate.counts, counts, '起点计数与距离证书不同');
  verifyBlocks(model, rows, query, certificate);
  verifySearch(model, rows, query, certificate);
  return true;
}
