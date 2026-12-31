import assert from 'node:assert/strict';
import { specs, depth } from './cases.mjs';

// Independently rebuild projections from old rows. No detect(), unpack(),
// table lookup or selected new paths are used in the audit.
export function indexOld(module, paths, { old, rules }) {
  const { fields, fixture, actions } = specs[module],
    names = fields.concat(fixture);
  const width = names.length;
  const queries = actions.map((q) =>
    fields.map((f, i) => {
      const id = q + '.' + f,
        rule = rules[id];
      const offsets = rule.features.map((name) => names.indexOf(name));
      assert.ok(offsets.every((x) => x >= 0));
      const key = (row, start) => JSON.stringify(offsets.map((h) => row[start + h]));
      return { id, i, key, entries: new Map() };
    }),
  );
  function visit(k, row, action) {
    assert.equal(row.length, width * (depth + 1));
    for (let j = 0; j < depth; j++) {
      for (const query of queries[Number(paths[k][j])]) {
        const cell = query.key(row, j * width);
        action(query, cell, row[(j + 1) * width + query.i], j + 1);
      }
    }
  }
  old.forEach((row, k) =>
    visit(k, row, ({ entries }, key, expected) => {
      if (entries.has(key)) assert.equal(entries.get(key), expected);
      entries.set(key, expected);
    }),
  );
  for (const { id, entries } of queries.flat())
    assert.deepEqual(Object.fromEntries(entries), rules[id].entries);
  return function inspect(rows) {
    assert.equal(rows.length, paths.length);
    const hits = [],
      unknowns = new Set(),
      cells = new Set(),
      broken = new Set(),
      raw = [],
      initial = new Set(),
      witnesses = {};
    let wrong = 0,
      unknown = 0;
    rows.forEach((row, k) => {
      const ids = new Set();
      for (let i = 0; i < fields.length; i++) if (row[i] !== old[k][i]) initial.add(fields[i]);
      if (row.some((value, i) => old[k][i] !== value)) raw.push(k);
      visit(k, row, ({ id, entries }, cell, value, step) => {
        if (!entries.has(cell)) {
          unknown++;
          unknowns.add(id);
          return;
        }
        const expected = entries.get(cell);
        if (expected === value) return;
        ids.add(id);
        broken.add(id);
        cells.add(id + cell);
        wrong++;
        witnesses[id] ??= { k, step, key: JSON.parse(cell), expected, actual: value };
      });
      hits.push([...ids]);
    });
    return {
      hits,
      summary: {
        witnesses,
        broken: [...broken].sort(),
        cells: cells.size,
        wrong,
        unknown,
        unknownIds: [...unknowns].sort(),
        rawPaths: raw.length,
        badPaths: hits.filter((h) => h.length).length,
        initial: [...initial].sort(),
      },
    };
  };
}
