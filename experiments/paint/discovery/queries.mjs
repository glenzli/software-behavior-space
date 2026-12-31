import { fit, totals } from '../../../src/discovery/rules.mjs';

export const panel = '编辑蒙版/添加蒙版',
  rowButton = '编辑蒙版';
export const family = (id) => id.replace(/#\d+$/, '');
export function question(row, id, kind, withTarget = true) {
  const { pre, effects } = row;
  const key = pre.keys[id] ?? pre.selected;
  const facts = withTarget && pre.keys[id] ? pre.records[key] : {};
  const value =
    kind === 'access'
      ? pre.enabled.includes(id)
        ? 'enabled'
        : pre.disabled.includes(id)
          ? 'disabled'
          : 'absent'
      : kind === 'write'
        ? effects[id].layers
        : effects[id].finish && effects[id].active && effects[id].mask && effects[id].targetAfter === key;
  const features = { ...pre.atoms, ...facts };
  for (const k of Object.keys(features)) if (/Disabled$|\.can[A-Z]/.test(k)) delete features[k];
  return { path: [...row.path, family(id)], state: null, features, value };
}
export function samples(v, label, kind, train, withTarget = true) {
  const rows = [];
  for (const r of v.rows) {
    if (r.train !== train) continue;
    if (kind === 'access') rows.push(question(r, label, kind, false));
    else
      for (const id of r.pre.enabled)
        if (family(id) === label && (kind !== 'enter' || !r.pre.active)) {
          const q = question(r, id, kind, withTarget);
          q.subject = id;
          rows.push(q);
        }
  }
  return rows;
}
export function study(v, kind) {
  const labels = new Set(
    v.rows
      .filter((r) => r.train)
      .flatMap((r) =>
        (kind === 'access' ? [...r.pre.enabled, ...r.pre.disabled] : r.pre.enabled).map(family),
      ),
  );
  const rules = {};
  for (const label of labels) {
    const train = samples(v, label, kind, true),
      test = samples(v, label, kind, false);
    rules[label] = fit(train, test);
  }
  const values = Object.values(rules);
  const variable = values.filter((x) => Object.keys(x.labels).length > 1);
  const extra = [
    ...new Set(
      v.rows.filter((r) => !r.train).flatMap((r) => [...r.pre.enabled, ...r.pre.disabled].map(family)),
    ),
  ].filter((k) => !labels.has(k));
  return {
    labels: labels.size,
    extra,
    variable: variable.length,
    unresolved: Object.keys(rules).filter((label) => !rules[label].table),
    scores: totals(values),
    varying: totals(variable),
    rules,
  };
}
export function entries(v) {
  const result = {};
  for (const name of [panel, rowButton]) {
    const train = samples(v, name, 'enter', true),
      test = samples(v, name, 'enter', false);
    if (!train.length) continue;
    const summarize = (rows) => ({
      offered: rows.length,
      failed: rows.filter((q) => !q.value).length,
      example:
        rows
          .filter((q) => !q.value)
          .map((q) => [...q.path.slice(0, -1), q.subject])
          .sort((a, b) => a.length - b.length)[0] ?? null,
    });
    result[name] = {
      train: summarize(train),
      audit: summarize(test),
      fit: fit(train, test),
      withoutTarget: fit(samples(v, name, 'enter', true, false), samples(v, name, 'enter', false, false)),
    };
  }
  return result;
}
