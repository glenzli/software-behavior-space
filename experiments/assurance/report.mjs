import { canonicalJSON, jsonDigest } from '../../src/transfer/challenge.mjs';
import { actualJudgments, assess, prepareContract, projection } from '../../src/assurance/model.mjs';

const statusNames = ['pass', 'violation', 'unknown', 'not-applicable'];
const tally = (items, values) => Object.fromEntries(values.map(name => [name, items.filter(value => value === name).length]));

function rules(rows, contract, channel) {
  return contract.rules.map(({ id }) => {
    const values = rows.map(row => row[channel]?.find(clause => clause.id === id)?.status ?? 'unmeasured');
    const counts = tally(values, [...statusNames, 'unmeasured']);
    const status = counts.violation ? 'violation' : counts.unknown || counts.unmeasured ? 'unknown'
      : counts.pass ? 'pass' : 'not-applicable';
    return { id, status, counts };
  });
}

function challenges(rows, contract, native = false) {
  const records = [];
  const view = native ? 'observedView' : 'observation';
  const channel = native ? 'observedJudgments' : 'judgments';
  for (const { id } of contract.rules) {
    const seen = new Map();
    for (const row of rows) {
      if (row[view] == null) continue;
      const status = row[channel]?.find(rule => rule.id === id)?.status;
      if (!['pass', 'violation'].includes(status)) continue;
      const key = canonicalJSON(row[view]);
      if (!seen.has(key)) seen.set(key, {});
      const pair = seen.get(key);
      pair[status] ??= row.id;
    }
    for (const [key, pair] of seen) if (pair.pass && pair.violation) {
      records.push({ rule: id, observation: JSON.parse(key), pass: pair.pass, violation: pair.violation });
    }
  }
  return records;
}

function summarizeRows(model, incremental, contract, types) {
  const newest = new Map((incremental?.rows ?? []).map(row => [row.id, row]));
  return model.rows.map(row => {
    const earlier = newest.get(row.id);
    const observed = earlier?.observed ?? null;
    return {
      id: row.id, input: row.input, predicted: row.predicted, judgments: row.judgments, observation: row.observation,
      status: earlier?.status ?? 'unmeasured', reading: earlier?.reading ?? 'unmeasured', observed,
      observedView: projection(contract, observed),
      observedJudgments: observed ? actualJudgments(row.input, observed, contract, types) : null,
    };
  });
}

function changes(rows, previous) {
  const old = new Map((previous ?? []).map(row => [row.id, row]));
  const changed = rows.filter(row => {
    const prior = old.get(row.id);
    return prior && canonicalJSON(prior.input) === canonicalJSON(row.input)
      && canonicalJSON(prior.predicted) !== canonicalJSON(row.predicted);
  });
  return Object.fromEntries(['new', 'reused', 'unmeasured'].map(kind => [
    kind, changed.filter(row => row.reading === kind).map(row => row.id),
  ]));
}

function violationRules(rows, ids) {
  return [...new Set(rows.filter(row => ids.includes(row.id)).flatMap(row => (row.observedJudgments ?? [])
    .filter(item => item.status === 'violation').map(item => item.id)))].sort();
}

function comparison(model, stage, rows, cold, archived, contract, types) {
  if (!stage || !cold) return null;
  const locked = summarizeRows(model, cold, contract, types);
  const { selected, fixedOrder } = stage.plan;
  return {
    matchedObservations: archived.counts,
    sameBudget: selected.length,
    riskSelected: { ids: selected, violations: violationRules(rows, selected) },
    fixedOrder: { ids: fixedOrder, violations: violationRules(locked, fixedOrder) },
    fullAudit: { cases: locked.length, observed: locked.filter(row => row.observed !== null).length,
      violatingCases: locked.filter(row => row.observedJudgments?.some(item => item.status === 'violation')).length },
  };
}

function phaseStatus(statuses, deviation) {
  if (deviation) return 'withdrawn-model-divergence';
  if (statuses.includes('violation')) return 'violated-in-finite-model';
  if (statuses.includes('unknown')) return 'undecided-in-finite-model';
  if (statuses.includes('not-applicable')) return 'unexercised-rule';
  return 'holds-in-declared-model';
}

export function report({ plan, run, audit }, replacement) {
  const contract = prepareContract(replacement?.contract ?? plan.contract, plan.types);
  const feedback = audit?.feedback ?? run?.feedback ?? null;
  const withheld = new Set((feedback?.withdrawn ?? []).map(row => row.revision + ':' + row.id));
  const cache = new Map();
  const entries = [];
  for (const [position, edition] of plan.versions.entries()) {
    const model = replacement ? assess(edition, contract, plan.types, cache) : plan.forecast[position];
    const original = run?.stages[position];
    const cold = audit?.stages[position];
    const rows = summarizeRows(model, original, contract, plan.types);
    for (const row of rows) if (withheld.has(edition.revision + ':' + row.id)) row.modelStatus = 'withdrawn';
    const modelRules = rules(rows, contract, 'judgments');
    const receipt = original?.plan;
    entries.push({
      revision: edition.revision, scope: rows.length,
      verdict: phaseStatus(modelRules.map(rule => rule.status), rows.some(row => row.modelStatus === 'withdrawn')),
      model: { work: model.work, rules: modelRules, pairs: challenges(rows, contract) },
      original: {
        requested: original?.requests ?? 0, distribution: tally(rows.map(row => row.reading), ['new', 'reused', 'unmeasured']),
        mismatch: rows.filter(row => row.status === 'mismatch').length,
        rules: rules(rows, contract, 'observedJudgments'), pairs: challenges(rows, contract, true),
      },
      risk: receipt ? {
        selection: receipt.seal, chosen: receipt.chosen, uncovered: receipt.tasks.filter(task => task.status === 'uncovered').length,
        requestedIDs: receipt.selected, reusedIDs: receipt.available,
      } : { preview: plan.forecast[position].preview.selected },
      changed: changes(rows, entries.at(-1)?.rows),
      comparison: comparison(model, original, rows, cold, audit?.comparison[position], contract, plan.types),
      timing: { extractionMs: plan.timing.extractionMs[position], originalMs: original?.timing.nativeMs ?? null, cold: cold?.timing ?? null },
      rows,
    });
  }
  return {
    track: plan.track, plan: plan.seal, run: run?.seal ?? null, audit: audit?.seal ?? null, budget: plan.budget,
    contract: replacement?.contractBytes ?? plan.contractBytes, judgment: jsonDigest(contract), observe: contract.observe,
    scope: 'declared-finite-model-and-isolated-fixtures',
    changedContract: Boolean(replacement), additionalOriginalRequests: 0,
    planCosts: plan.timing, runCosts: run?.timing ?? null,
    decision: feedback?.earliest ? 'withdrawn-model-divergence' : 'see-finite-rule-and-native-results',
    feedback, versions: entries,
  };
}
