import assert from 'node:assert/strict';
import { learn } from '../../../src/refinement/learn.mjs';
import { compileTable, lookup } from '../../../src/refinement/table.mjs';

const binaryFields = [
  'now',
  'clear',
  'brush',
  'undo',
  'redo',
  'undoClear',
  'undoBrush',
  'undoThenBrush',
  'restored',
  'restoredClear',
  'restoredBrush',
];
const keys = ['p', 'm', 'h'];
const band = (row, i) => Object.fromEntries(keys.map((k) => [k, (row[k] >> i) & 1]));
// Only eight spatially constant examples. Learn the per-location responses without
// reading the editor or using any of the analytic oracle's expected values.
export function localRules(rows) {
  const constant = (r) => keys.every((k) => r[k] === 0 || r[k] === 7);
  const train = rows.filter((r) => r.axis === 'x' && constant(r));
  assert.equal(train.length, 8);
  const out = {};
  for (const field of binaryFields) {
    const samples = train.map((r) => ({
      features: band(r, 0),
      value: r[field] & 1,
      state: null,
      path: [field],
    }));
    const fit = learn(samples, keys);
    assert.equal(fit.unresolved, null);
    out[field] = compileTable(samples, fit.selected);
  }
  const audit = rows.filter((r) => !constant(r));
  let failed = 0,
    wrongFields = 0,
    unknown = 0;
  for (const r of audit) {
    let valid = true;
    for (const field of binaryFields) {
      let value = 0;
      for (let i = 0; i < 3; i++) {
        const answer = lookup(out[field], band(r, i));
        if (!answer.known) {
          unknown++;
          valid = false;
          break;
        }
        value += answer.value << i;
      }
      if (value !== r[field]) {
        wrongFields++;
        valid = false;
      }
    }
    if (!valid) failed++;
  }
  return {
    train: train.length,
    tests: audit.length,
    fields: binaryFields.length,
    failed,
    wrongFields,
    unknown,
    tables: out,
  };
}

export function footprint(side, radius) {
  const masks = [];
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const positions = [];
      for (let j = Math.max(0, y - radius); j <= Math.min(side - 1, y + radius); j++)
        for (let i = Math.max(0, x - radius); i <= Math.min(side - 1, x + radius); i++)
          positions.push(j * side + i);
      masks.push(positions);
    }
  return masks;
}
export function context(base, n, i) {
  let sum = 0;
  for (const k of n[i]) sum += base[k] === 255 ? 1 : 0;
  return [Number(base[i] === 255), sum];
}
export function fitWindow(rows, windows, setting) {
  const table = new Map();
  for (const { samples } of rows)
    for (const [i, alpha] of samples[setting].entries()) {
      const key = context(samples[0], windows, i).join('/');
      if (table.has(key) && table.get(key) !== alpha) return null;
      table.set(key, alpha);
    }
  return table;
}

function checkGrid(test, setting, radius, windows, table) {
  let errors = 0,
    unknown = 0,
    localErrors = 0,
    maxDifference = 0,
    formulaErrors = 0,
    total = 0;
  let example = null;
  for (const row of test)
    for (const [i, alpha] of row.samples[setting].entries()) {
      total++;
      const [center, sum] = context(row.samples[0], windows, i);
      const prediction = table.get([center, sum].join('/'));
      if (prediction === undefined) unknown++;
      else if (prediction !== alpha) errors++;
      if (center * 255 !== alpha) {
        localErrors++;
        example ??= { bits: row.bits, index: i, unfeathered: center * 255, actual: alpha, sum };
      }
      // A separate, source-informed hypothesis. Missing lookup entries are NOT imputed.
      const density = sum / (2 * radius + 1) ** 2;
      const expected = Math.round(255 * center * Math.max(0, 2 * density - 1));
      const difference = Math.abs(expected - alpha);
      maxDifference = Math.max(maxDifference, difference);
      formulaErrors += Number(difference !== 0);
    }
  return {
    setting,
    radius,
    keys: table.size,
    total,
    errors,
    unknown,
    localErrors,
    example,
    formulaErrors,
    maxDifference,
  };
}

export function assessFeather(examples, side) {
  const train = examples.filter((r) => r.layout !== 'grid'),
    test = examples.filter((r) => r.layout === 'grid');
  assert.equal(train.length, 16);
  assert.equal(test.length, 512);
  assert.equal(new Set(examples.map((r) => r.layout + r.bits)).size, 528);
  for (const { samples, bits, layout } of examples) {
    assert.equal(samples.length, 4);
    for (const s of samples) assert.equal(s.length, side * side);
    for (let i = 0; i < side * side; i++) {
      const x = Math.floor((i % side) / (side / 3)),
        y = Math.floor(i / side / (side / 3));
      const k = layout === 'x' ? x : layout === 'y' ? y : 3 * y + x;
      assert.equal(samples[0][i], 255 * ((bits >> k) & 1));
    }
  }
  const windows = Array.from({ length: 5 }, (_, radius) => footprint(side, radius));
  return [0, 1, 2, 3].map((setting) => {
    for (const [radius, w] of windows.entries()) {
      const table = fitWindow(train, w, setting);
      if (table) return checkGrid(test, setting, radius, w, table);
    }
    return { setting, unresolved: true };
  });
}
