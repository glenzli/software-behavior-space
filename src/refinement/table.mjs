import { learn } from './learn.mjs';
// A finite observation contract for a fixed query only. Keys and outcomes are
// never extrapolated to unseen combinations.
export function lookup(table, features) {
  const key = JSON.stringify(
    table.features.map((f) => {
      if (!Object.hasOwn(features, f)) throw new Error('missing observation ' + f);
      return features[f];
    }),
  );
  return table.entries[key] === undefined ? { known: false } : { known: true, value: table.entries[key] };
}

export function compileTable(rows, names) {
  const table = { features: names, entries: {} };
  for (const row of rows) {
    const previous = lookup(table, row.features);
    if (previous.known && JSON.stringify(previous.value) !== JSON.stringify(row.value))
      throw new Error('contradictory outcomes');
    table.entries[JSON.stringify(names.map((n) => row.features[n]))] = row.value;
  }
  return table;
}

export function checkTable(table, rows) {
  let unknown = 0,
    wrong = 0;
  for (const r of rows) {
    const prediction = lookup(table, r.features);
    if (!prediction.known) unknown++;
    else if (JSON.stringify(prediction.value) !== JSON.stringify(r.value)) wrong++;
  }
  return { queries: rows.length, known: rows.length - unknown, wrong, unknown };
}

export function factor(rows, names) {
  const outputs = {};
  for (const field of Object.keys(rows[0].value)) {
    const train = rows.map((r) => ({ ...r, state: null, value: r.value[field] }));
    const fit = learn(train, names);
    if (fit.unresolved) throw new Error('no consistent table ' + field);
    outputs[field] = { alternatives: fit.alternatives, table: compileTable(train, fit.selected) };
  }
  return outputs;
}

export function checkFactors(outputs, rows) {
  let unknown = 0,
    wrong = 0;
  const fields = Object.keys(outputs);
  for (const { features, value } of rows) {
    const answers = fields.map((k) => lookup(outputs[k].table, features));
    if (answers.some((a) => !a.known)) unknown++;
    else if (answers.some((a, i) => a.value !== value[fields[i]])) wrong++;
  }
  return { queries: rows.length, known: rows.length - unknown, wrong, unknown };
}
