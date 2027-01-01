import assert from 'node:assert/strict';
import { checkedProjection, compileRelation } from '../../../src/transfer/challenge.mjs';

const contentClass = { empty: 'empty', implicit: 'default', 'explicit-default': 'default', distinct: 'distinct' };

function working(groups) {
  return groups.map(([scope, id]) => [scope, id]);
}

function features(groups) {
  const poolSize = groups.map(([scope, , takes]) => [scope, takes.length]);
  const content = groups.map(([scope, , takes]) => [scope, [...new Set(takes.map(([, take]) => contentClass[take]))].sort()]);
  const firstIds = groups.map(([scope, , takes]) => {
    const matches = new Map();
    for (const [id, take] of takes) {
      assert(Object.hasOwn(contentClass, take), 'unknown fixture class ' + take);
      if (!matches.has(contentClass[take])) matches.set(contentClass[take], id);
    }
    return [scope, Object.fromEntries(matches)];
  });
  return { poolSize, content, firstIds };
}

function existingGroupStep(groups, index, action) {
  return groups.map(([scope, working, takes], position) => {
    const [[, matches]] = features([[scope, working, takes]]).firstIds;
    if (position !== index) return [scope, working, matches];
    const key = contentClass[action.fixture];
    if (!Object.hasOwn(matches, key)) matches[key] = action.id;
    return [scope, action.mode === 'hold' ? working : matches[key], matches];
  });
}

function projected(groups) {
  const { firstIds } = features(groups);
  return working(groups).map(([scope, id], index) => [scope, id, firstIds[index][1]]);
}

export function auditObservations(spec, evidence) {
  const source = evidence.versions.after.rows;
  const historyKey = actions => actions.join('/');
  const index = new Map(source.map(row => [historyKey(row[0]), row[1]]));
  const inputs = new Map(evidence.inputs.map(action => [action.id, action]));
  const scope = spec.after + ' / 工作版本 / 三步全域';
  let checkedExistingGroup = 0;
  let outsideExistingGroup = 0;
  const rows = source.map(([actions, current], number) => {
    const history = actions.slice(0, -1);
    const previous = history.length === 0 ? [] : index.get(historyKey(history));
    assert(previous, 'missing historical row');
    const call = inputs.get(actions.at(-1));
    assert(call, 'missing action');
    const group = previous.findIndex(([scope]) => scope === call.scope);
    if (group !== -1) {
      assert.deepEqual(projected(current), existingGroupStep(previous, group, call), historyKey(actions));
      checkedExistingGroup++;
    } else outsideExistingGroup++;
    return {
      id: 'rhythm-matrix-' + (number + 1), scope, prefix: history.join(' → '),
      coarse: working(previous), facets: features(previous), continuation: call.id,
      answer: working(current), post: { working: working(current), ...features(current) },
    };
  });

  const ir = compileRelation(spec, evidence, rows);
  const [result] = checkedProjection(ir).scopes;
  const comparisons = [
    [], ['poolSize'], ['content'], ['poolSize', 'content'], ['firstIds'],
  ].map(fields => {
    const unresolved = result.counterexamples.filter(row => !fields.some(field => row.differingFields.includes(field)));
    const first = unresolved[0];
    return { fields, unresolved: unresolved.length, example: first ? [first.left, first.right] : null };
  });
  const witness = comparisons[3].example.map(id => {
    const fact = ir.facts.find(fact => fact.provenance.rowId === id);
    return { id, prefix: fact.provenance.prefix, coarse: fact.pre.coarse, facets: fact.pre.facets,
      continuation: fact.action, answer: fact.outcome.value };
  });

  const initialEqual = index.get('hold-baseline')[0];
  const [[, projectedFirst]] = features([initialEqual]).firstIds;
  const projectedLast = Object.fromEntries(initialEqual[2].map(([id, kind]) => [contentClass[kind], id]));
  assert.notEqual(projectedFirst.empty, projectedLast.empty);

  return {
    facts: result.facts, pairs: result.pairs, disagreements: result.differentAnswers,
    minima: result.candidates.sets, checkedExistingGroup, outsideExistingGroup, comparisons, witness,
    lastMatchControl: {
      prefix: 'hold-baseline', fixtureClass: 'empty', firstId: projectedFirst.empty,
      lastId: projectedLast.empty, workingAtPrefix: initialEqual[1],
    },
  };
}
