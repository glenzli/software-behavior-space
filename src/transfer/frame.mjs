import assert from 'node:assert/strict';

const budget = 12;
const nonblank = (value) => typeof value === 'string' && value.trim().length > 0;

export const atom = (name) => ({ atom: name });
export const negate = (condition) => typeof condition === 'boolean' ? !condition : { not: condition };

export function whenAll(...conditions) {
  if (conditions.includes(false)) return false;
  const remaining = conditions.filter((condition) => condition !== true);
  if (remaining.length === 0) return true;
  return remaining.length === 1 ? remaining[0] : { all: remaining };
}

export function whenAny(...conditions) {
  if (conditions.includes(true)) return true;
  const remaining = conditions.filter((condition) => condition !== false);
  if (remaining.length === 0) return false;
  return remaining.length === 1 ? remaining[0] : { any: remaining };
}

function checkNames(names, description) {
  assert(Array.isArray(names) && names.every(nonblank) && new Set(names).size === names.length,
    `${description}必须是互异的非空名称列表`);
}

function checkCondition(condition, atoms) {
  if (typeof condition === 'boolean') return;
  assert(condition && Object.keys(condition).length === 1, '条件须为布尔式');
  if (Object.hasOwn(condition, 'atom')) {
    assert(atoms.includes(condition.atom), '条件引用了未声明的命题');
  } else if (Object.hasOwn(condition, 'not')) {
    checkCondition(condition.not, atoms);
  } else if (Array.isArray(condition.all)) {
    condition.all.forEach((term) => checkCondition(term, atoms));
  } else if (Array.isArray(condition.any)) {
    condition.any.forEach((term) => checkCondition(term, atoms));
  } else {
    assert.fail('未知布尔运算');
  }
}

function evalCondition(condition, valuation) {
  if (typeof condition === 'boolean') return condition;
  if (Object.hasOwn(condition, 'atom')) return valuation[condition.atom];
  if (Object.hasOwn(condition, 'not')) return !evalCondition(condition.not, valuation);
  if (Object.hasOwn(condition, 'all')) return condition.all.every((term) => evalCondition(term, valuation));
  return condition.any.some((term) => evalCondition(term, valuation));
}

function checkBasis(data) {
  assert(nonblank(data?.source?.scope), '缺少有效作用域');
  assert(nonblank(data.source.domain), '缺少可比的版本化状态域');
  checkNames(data.source.evidence, '来源证据');
  checkNames(data.source.assumptions, '桥接假设');
  assert(data.source.evidence.length > 0, '缺少来源证据');
  assert(['complete-in-domain', 'open'].includes(data.coverage), '必须明确声明覆盖状态');
}

export function matchFrame(query) {
  try {
    const { effect, observation, context = true } = query ?? {};
    assert(effect?.format === 'sbs.effect/1' && nonblank(effect.action), '缺少已声明的动作与作用 IR');
    assert(observation?.format === 'sbs.observation/1' && nonblank(observation.id), '缺少已声明的观察依赖');
    checkBasis(effect);
    checkBasis(observation);
    assert.equal(effect.source.domain, observation.source.domain, '动作与观察必须使用同一个版本化状态域');
    checkNames(effect.atoms, '布尔命题');
    assert(effect.atoms.length <= budget, `布尔命题预算为 ${budget}`);
    checkNames(observation.dependencies, '观察依赖');
    assert(Array.isArray(effect.mayWrites) && Array.isArray(effect.unresolved),
      '动作须显式给出可能写入和未解析效果');
    checkCondition(effect.guard, effect.atoms);
    checkCondition(context, effect.atoms);
    for (const write of effect.mayWrites) {
      checkNames(write.fields, '可能写入字段');
      assert(write.fields.length > 0, '作用条目没有写入字段');
      checkCondition(write.when, effect.atoms);
    }
    for (const unknown of effect.unresolved) {
      assert(nonblank(unknown.effect), '未解析效果缺少名称');
      checkCondition(unknown.when, effect.atoms);
    }

    const dependencies = new Set(observation.dependencies);
    const overlaps = effect.mayWrites.filter(({ fields }) => fields.some((field) => dependencies.has(field)));
    const unknowns = [...effect.unresolved];
    if (effect.coverage !== 'complete-in-domain') unknowns.push({ effect: '动作的写覆盖开放', when: true });
    if (observation.coverage !== 'complete-in-domain') unknowns.push({ effect: '观察依赖覆盖开放', when: true });
    const frameWhen = negate(whenAny(...overlaps.map(({ when }) => when), ...unknowns.map(({ when }) => when)));
    const safe = [];
    const blocked = [];
    const blockedFields = new Set();
    const unresolved = new Set();
    for (let mask = 0; mask < 2 ** effect.atoms.length; mask++) {
      const valuation = Object.fromEntries(effect.atoms.map((name, i) => [name, Boolean(mask & (1 << i))]));
      if (!evalCondition(context, valuation) || !evalCondition(effect.guard, valuation)) continue;
      if (evalCondition(frameWhen, valuation)) {
        safe.push(valuation);
        continue;
      }
      blocked.push(valuation);
      for (const { fields, when } of overlaps) {
        if (evalCondition(when, valuation)) fields.filter((field) => dependencies.has(field))
          .forEach((field) => blockedFields.add(field));
      }
      for (const { effect: name, when } of unknowns) {
        if (evalCondition(when, valuation)) unresolved.add(name);
      }
    }
    const required = Object.fromEntries(effect.atoms.filter((name) => safe.length > 0
      && safe.every((value) => value[name] === safe[0][name])).map((name) => [name, safe[0][name]]));
    let verdict = 'no-valuation';
    if (safe.length) verdict = blocked.length ? 'partial-frame' : 'frame';
    else if (blocked.length) verdict = unresolved.size ? 'unknown' : 'needs-check';
    return {
      action: effect.action, observation: observation.id, verdict,
      ...(safe.length ? { theorem: 'SBS.Transfer.frame_finite' } : {}),
      basis: 'conditional-on-effect-and-observation',
      context, guard: effect.guard,
      frameWhen,
      requiredAtoms: required,
      cases: { safe: safe.length, blocked: blocked.length, exampleSafe: safe[0] ?? null, exampleBlocked: blocked[0] ?? null },
      overlaps: [...blockedFields].sort(),
      unresolved: [...unresolved].sort(),
      premises: {
        effect: { ...effect.source, coverage: effect.coverage },
        observation: { ...observation.source, coverage: observation.coverage },
        observationDependencies: observation.dependencies,
      },
    };
  } catch (error) {
    return { verdict: 'refused', obligations: [error.message] };
  }
}
