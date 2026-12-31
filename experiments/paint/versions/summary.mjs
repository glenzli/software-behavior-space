import { methods } from './policies.mjs';
import { kind } from './queries.mjs';

const sum = (items, f) => items.reduce((total, item) => total + f(item), 0);
function amounts(rows) {
  return Object.fromEntries(Object.keys(rows[0]).map((k) => [k, sum(rows, (r) => r[k])]));
}
const range = (values) => ({
  min: Math.min(...values),
  mean: sum(values, (v) => v) / values.length,
  max: Math.max(...values),
});
function breakdown(rows) {
  const distinct = new Map();
  for (const r of rows) {
    const k = r.id + '/' + r.name;
    if (!distinct.has(k) || r.group === 'common') distinct.set(k, r);
  }
  const list = [...distinct.values()];
  const count = (group, category) =>
    list.filter((t) => t.group === group && t.category === category).length;
  return {
    scoped: rows.length,
    unique: list.length,
    product: list.filter((t) => t.category === 'product').length,
    common: count('common', 'product'),
    newDomainOnly: list.filter((t) => !t.sharedExists && t.category === 'product').length,
    protocol: count('common', 'protocol') + count('extension', 'protocol'),
  };
}
function events(data, select) {
  const cases = [];
  for (const r of data.slice(1)) {
    for (const e of select(r)) {
      const item = r.changes.events[e];
      cases.push({ id: r.id, ...item, sharedExists: !!r.changes.events['common/' + item.name] });
    }
  }
  return breakdown(cases);
}

function compatibility(timeline) {
  const tags = Object.keys(timeline);
  const out = {};
  for (const [id, inputs] of Object.entries(timeline))
    for (const item of inputs) {
      const group =
        id === item.from ? 'self' : tags.indexOf(id) > tags.indexOf(item.from) ? 'oldToNew' : 'newToOld';
      const counts = (out[group] ??= {
        n: 0,
        accepted: 0,
        contentDrift: 0,
        identityDrift: 0,
        unstableId: 0,
      });
      counts.n++;
      if (item.accepted) {
        counts.accepted++;
        if (!item.same) counts.contentDrift++;
        if (item.identity === false) counts.identityDrift++;
        if (item.stableId === false) counts.unstableId++;
      }
    }
  return out;
}

export function summarize({ data, timeline }) {
  const transitions = data.slice(1);
  const plans = {};
  for (const name of methods) {
    const trials = data.map((r) => r.strategies[name]);
    const moves = trials.slice(1);
    const select = (r, prop) => r.strategies[name].detection[prop];
    const actions = sum(trials, (v) => v.cost.actions);
    plans[name] = {
      actions,
      includingCapabilityProbes: actions + data.length,
      first: trials[0].cost.actions,
      retest: sum(moves, (v) => v.cost.first.actions),
      followup: sum(moves, (v) => v.cost.extra.actions),
      paths: sum(trials, (v) => v.cost.paths),
      raceEdits: sum(trials, (v) => v.cost.extraEdits),
      oracle: events(data, (r) => select(r, 'reached')),
      alarms: events(data, (r) => select(r, 'detected')),
      sharedReplay: events(data, (r) => select(r, 'direct')),
      falseAlarmFields: sum(moves, (v) => v.detection.falseAlarms.length),
      productMiss: sum(trials, (v) => v.holdout.productMiss),
      anyMiss: sum(trials, (v) => v.holdout.miss),
      product: amounts(trials.map((v) => v.holdout.byKind.product)),
      protocol: amounts(trials.map((v) => v.holdout.byKind.protocol)),
    };
  }
  const reuse = {};
  for (const category of ['product', 'protocol']) {
    reuse[category] = {
      ...amounts(transitions.map((r) => r.audit.totals[category])),
      common: amounts(transitions.map((r) => r.changes.coverage.common[category])),
      extension: amounts(transitions.map((r) => r.changes.coverage.extension[category])),
      // Count whether a rule changed on shared inputs even if another change
      // shows up independently in an added context.
      sharedBroken: sum(
        transitions,
        (r) =>
          Object.values(r.changes.events).filter((e) => e.group === 'common' && e.category === category)
            .length,
      ),
      refits: sum(
        transitions,
        (r) =>
          Object.entries(r.strategies.incremental.decisions).filter(
            ([n, d]) => kind(n.split('.')[1]) === category && d === 'refit',
          ).length,
      ),
    };
  }
  const matched = {};
  for (const name of Object.keys(transitions[0].matched)) {
    const values = Array.from({ length: 16 }, (_, i) => events(data, (r) => r.matched[name][i]));
    matched[name] = Object.fromEntries(
      Object.keys(values[0]).map((k) => [k, range(values.map((v) => v[k]))]),
    );
  }
  return {
    reuse,
    changes: events(data, (r) => Object.keys(r.changes.events)),
    plans,
    matched,
    splits: { train: sum(data, (r) => r.queries.train), test: sum(data, (r) => r.queries.test) },
    census: amounts(data.map((r) => r.census)),
    backward: {
      shared: amounts(data.map((r) => r.backward.shared)),
      style: amounts(data.map((r) => r.backward.withStyle)),
    },
    compatibility: compatibility(timeline),
  };
}
