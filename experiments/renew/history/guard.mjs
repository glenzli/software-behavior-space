import { evaluate, exact, infer, scalarType, singleton } from '../../../src/compile/ir.mjs';
import { canonicalJSON } from '../../../src/transfer/challenge.mjs';

function guardIn(expanded, plain) {
  if (expanded[0] !== 'and' || expanded.length !== 3 || canonicalJSON(expanded[1]) !== canonicalJSON(plain)) return null;
  const branch = expanded[2];
  return Array.isArray(branch) && branch[0] === 'or' && branch.length === 3 ? branch[1] : null;
}

function bounded(expression) {
  let remaining = 128;
  function visit(node, depth) {
    if (!Array.isArray(node) || depth > 12 || --remaining < 0) return false;
    if (['lit', 'var'].includes(node[0])) return node.length === 2;
    return node.slice(1).every(child => visit(child, depth + 1));
  }
  return visit(expression, 0);
}

export function guardedReuse(raw, prior, previousRequirement, requirement, dependencies, unchangedSource) {
  const empty = reason => ({ edges: new Map(), work: { evaluated: 0, true: 0, false: 0, unknown: 0, eligibleActions: [], reason } });
  if (!previousRequirement) return empty('没有上一份要求');
  const tighter = guardIn(requirement.ensure, previousRequirement.ensure);
  const guard = tighter ?? guardIn(previousRequirement.ensure, requirement.ensure);
  if (!guard) return empty('没有识别到前态守卫的收紧或放宽');
  if (!bounded(previousRequirement.ensure) || !bounded(requirement.ensure)) return empty('谓词形状超过守卫复用预算');

  const typeEnv = new Map(Object.entries(raw.states[0].fields).map(([field, value]) => ['pre.' + field, scalarType(value)]));
  try {
    if (infer(guard, typeEnv) !== 'bool') return empty('守卫必须返回布尔');
  } catch {
    return empty('守卫引用了前态以外的变量或未获资格');
  }
  const eligibleActions = raw.actions.filter(action => {
    const old = prior.get(action)?.parts;
    const now = dependencies.get(action);
    return unchangedSource.has(action) && old && old.rows === now.rows && old.edges === now.edges && old.requirement !== now.requirement;
  });
  if (!eligibleActions.length) return empty('前后观察表或原边不具备可复用来源');

  const work = { evaluated: 0, true: 0, false: 0, unknown: 0, eligibleActions,
    direction: tighter ? 'tighten' : 'relax', reason: '前态守卫为真时，附加条件按短路规则恒真' };
  const accepted = raw.states.map(({ fields }) => {
    const env = new Map(Object.entries(fields).map(([name, value]) => ['pre.' + name, exact(value)]));
    const result = singleton(evaluate(guard, env));
    work.evaluated++;
    work[result === undefined ? 'unknown' : String(result)]++;
    return result === true;
  });
  const edges = new Map(eligibleActions.map(action => {
    const rows = new Map();
    for (const [index, edge] of prior.get(action).edges.entries()) {
      if (!accepted[index] || edge.kind === 'unknown') continue;
      rows.set(index, edge.kind === 'bad' ? { ...edge, reason: `不满足 ${requirement.id}` } : edge);
    }
    return [action, rows];
  }));
  return { edges, work };
}
