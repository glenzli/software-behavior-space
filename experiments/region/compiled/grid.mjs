import assert from 'node:assert/strict';
import { exact, interval, singleton } from '../../../src/compile/ir.mjs';

function axis(field, proof) {
  if (field.values) return { values: field.values.map(exact), labels: false };
  if (field.type === 'bool') return { values: [exact(false), exact(true)], labels: false };
  if (proof.method === 'finite-enumeration') {
    const count = field.max - field.min + 1;
    assert(count <= Number(proof.gridSize), '点格轴超过封存的网格范围');
    return { values: Array.from({ length: count }, (_, index) => exact(field.min + index)), labels: false };
  }
  assert.equal(proof.method, 'integer-cuts-with-conservative-intervals', '未知网格方法');
  const cuts = proof.cutStarts[field.name].filter(value => value > field.min && value <= field.max);
  const starts = [field.min, ...cuts];
  return { values: starts.map((min, index) => interval(min,
    index + 1 === starts.length ? field.max : starts[index + 1] - 1)), labels: true };
}

const coordinate = (domain, labels) => labels ? '[' + domain.min + ',' + domain.max + ']' : singleton(domain);
const weight = domain => domain.type === 'int' ? BigInt(domain.max) - BigInt(domain.min) + 1n : 1n;
const inBand = (domain, value) => domain.type === 'int'
  ? Number.isSafeInteger(value) && value >= domain.min && value <= domain.max : domain.values.includes(value);

export function frozenGrid(contract, proof) {
  const axes = [...contract.params, ...contract.state].map(([name, field]) => {
    const { values, labels } = axis(field, proof);
    assert.equal(values.length, proof.axes[name], '恢复的轴宽与封存不符 ' + name);
    return { name, values, labels, type: field.type, from: contract.params.has(name) ? 'parameter' : 'state' };
  });
  const gridSize = axes.reduce((size, axis) => size * BigInt(axis.values.length), 1n);
  const domainSize = axes.reduce((size, axis) => size * axis.values.reduce((sum, cell) => sum + weight(cell), 0n), 1n);
  assert.equal(gridSize.toString(), proof.gridSize, '恢复的网格数与封存不符');
  assert.equal(domainSize.toString(), proof.domainSize, '恢复的原始域大小与封存不符');

  function* build(index = 0, bindings = new Map(), fields = {}, cardinality = 1n) {
    if (index === axes.length) {
      yield { bindings: new Map(bindings), fields: { ...fields }, cardinality };
      return;
    }
    const { name, values, labels } = axes[index];
    for (const band of values) {
      bindings.set(name, band);
      fields[name] = coordinate(band, labels);
      yield* build(index + 1, bindings, fields, cardinality * weight(band));
    }
  }

  function locate(input) {
    let rank = 0;
    for (const { name, values } of axes) {
      const found = values.findIndex(band => inBand(band, input[name]));
      assert(found >= 0, '原件点不在封存网格内 ' + name);
      rank = rank * values.length + found;
    }
    return 'cell_' + (rank + 1);
  }

  return {
    gridSize: Number(gridSize), cells: build, locate,
    fields: axes.map(({ name, labels, type, from }) =>
      ({ name, type, from, representation: labels ? 'closed-interval-label' : 'literal' })),
  };
}
