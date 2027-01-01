import assert from 'node:assert/strict';
import { evaluate, exact, interval, singleton } from '../compile/ir.mjs';
import { actualJudgments, prepareContract } from './model.mjs';

function observedByRevision(plan, stages) {
  assert(Array.isArray(stages), '观察阶段须为列表');
  const domain = new Map(plan.versions.map(({ revision, cases }) => [revision, new Set(cases.map(({ id }) => id))]));
  const result = new Map();
  for (const { revision, rows } of stages) {
    assert(domain.has(revision) && !result.has(revision), '观察修订越出受控表或重复 ' + revision);
    assert(Array.isArray(rows), '观察行须为列表');
    const observations = new Map();
    for (const row of rows) {
      const { id } = row;
      assert(domain.get(revision).has(id) && !observations.has(id), '观察行越出受控表或重复 ' + id);
      observations.set(id, Object.hasOwn(row, 'observed') ? row.observed ?? null : null);
    }
    result.set(revision, observations);
  }
  return result;
}

function inputConjunctIsFalse(expr, inputs) {
  const [op, left, right] = expr;
  return op === 'and' ? inputConjunctIsFalse(left, inputs) || inputConjunctIsFalse(right, inputs)
    : singleton(evaluate(expr, inputs)) === false;
}

function completeUnknownFacts(when, input, types) {
  const facts = new Set();
  const strings = new Set([...input.values()].flatMap(value => value.type === 'string' ? value.values : []));
  function collect([op, ...args]) {
    if (op === 'var') {
      if (args[0].startsWith('fact.')) facts.add(args[0]);
    } else if (op === 'lit') {
      if (typeof args[0] === 'string') strings.add(args[0]);
    } else {
      args.forEach(collect);
    }
  }
  collect(when);
  // Strings have equality only. One fresh representative per missing string
  // variable covers every equality pattern besides the known string values.
  const fresh = [...facts].filter(name => types[name] === 'string').length;
  for (let i = 0, remaining = fresh; remaining > 0; i++) {
    const representative = '\u0000' + i;
    if (!strings.has(representative)) {
      strings.add(representative);
      remaining--;
    }
  }
  const domains = {
    bool: { type: 'bool', values: [false, true] },
    int: interval(Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER),
    string: { type: 'string', values: [...strings] },
  };
  return new Map([...input, ...[...facts].map(name => [name, domains[types[name]]])]);
}

function excludedByInputs(when, input, types) {
  const point = singleton(evaluate(when, input));
  if (point !== undefined) return point === false;
  if (when[0] !== 'and' || !inputConjunctIsFalse(when, input)) return false;
  // The false conjunct only rules out applicability if evaluating the whole
  // guard cannot stop earlier with an undefined result, such as overflow.
  return singleton(evaluate(when, completeUnknownFacts(when, input, types))) === false;
}

function tally(rule) {
  const lower = rule.violation.length;
  const upper = lower + rule.open.length;
  const status = lower ? 'refuted' : rule.open.length ? 'open' : rule.pass.length ? 'confirmed-in-table' : 'unexercised';
  return { ...rule, lower, upper, status };
}

/** Count possible violations in the verified plan's declared case table. */
export function bounds(plan, stages, { contract = plan.contract } = {}) {
  prepareContract(contract, plan.types);
  const observed = observedByRevision(plan, stages);
  return plan.versions.map(({ revision, cases }) => {
    const byID = observed.get(revision);
    const rules = contract.rules.map(({ id }) => ({
      id, pass: [], violation: [], inapplicable: [], open: [], excludedByInput: [],
    }));
    for (const { id, input } of cases) {
      const outcome = byID?.get(id) ?? null;
      if (outcome !== null) {
        const judged = actualJudgments(input, outcome, contract, plan.types);
        for (const [index, { status }] of judged.entries()) {
          const group = status === 'not-applicable' ? 'inapplicable' : status === 'unknown' ? 'open' : status;
          rules[index][group].push(id);
        }
      } else {
        const values = new Map(Object.entries(input).map(([name, value]) => ['input.' + name, exact(value)]));
        for (const [index, { when }] of contract.rules.entries()) {
          const rule = rules[index];
          if (excludedByInputs(when, values, plan.types)) {
            rule.inapplicable.push(id);
            rule.excludedByInput.push(id);
          } else rule.open.push(id);
        }
      }
    }
    return { revision, rules: rules.map(tally) };
  });
}
