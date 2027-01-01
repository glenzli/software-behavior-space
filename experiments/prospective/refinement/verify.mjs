import assert from 'node:assert/strict';
import { fixtures } from '../deck/fixtures.mjs';
import { baseRevision, sha } from '../deck/source.mjs';
import { countFootprint, targetRevision } from './source.mjs';

const error = (code, message) => ({ status: 'error', code, message });
const ok = value => ({ status: 'ok', value });
const pageError = error('print_pages', 'card_print.page_limit: too many copies or pages');
const fixtureRows = fixtures.filter(entry => entry.kind === 'real'
  && ['grid', 'select_copies'].includes(entry.unit));

function grid(input) {
  const { columns, rows } = input;
  if (columns === null && rows === null) return ok(null);
  if ([columns, rows].every(value => Number.isInteger(value) && 1 <= value && value <= 8)) {
    return ok([columns, rows]);
  }
  return error('print_grid', 'deck.print.grid: choose 1 to 8 columns and rows');
}

function localCopies(input, old) {
  const { content, cards, capacity } = input;
  let choices;
  if (content === 'Repeat') {
    if (!cards.some(card => card.id === input.cardId)) {
      return error('print_card', 'deck.print.card: choose a card from this accepted version');
    }
    const count = input.copies ?? capacity;
    if (count < 1 || count > 4096) {
      return error('print_copies', 'card_print.quantity_limit: choose 1 to 4096 copies');
    }
    choices = [{ id: input.cardId, count }];
  } else {
    choices = cards.map(card => ({ id: card.id, count: content === 'OneEach' ? 1 : card.quantity }));
  }
  const values = choices.flatMap(({ id, count }) => Array.from({ length: count }, (_, i) => [id, i + 1]));
  if (capacity === 0 || values.length === 0 || values.length > 4096
    || (old && Math.ceil(values.length / capacity) > 256)) return pageError;
  return ok(values);
}

function aggregate(values) {
  const quantities = new Map();
  for (const [id] of values) quantities.set(id, (quantities.get(id) ?? 0) + 1);
  return Array.from(quantities).sort(([a], [b]) => a < b ? -1 : Number(a > b));
}

const limits = {
  'c1-256': [1, 256],
  'c1-257': [1, 257],
  'c2-512': [2, 512],
  'c2-513': [2, 513],
  'c15-3840': [15, 3840],
  'c15-3841': [15, 3841],
  'c16-4096': [16, 4096],
  'c16-4097': [16, 4097],
};

function expectedCross(id, current) {
  const mixed = id === 'mixed-order';
  const [capacity, copies] = mixed ? [4, null] : limits[id];
  const cards = mixed ? [{ id: 'pear', quantity: 3 }, { id: 'apple', quantity: 0 }, { id: 'fig', quantity: 2 }]
    : [{ id: 'pear', quantity: 1 }];
  const input = { content: mixed ? 'Quantities' : 'Repeat', cards, capacity, copies, cardId: 'pear' };
  const local = localCopies(input, !current);
  const observed = local.status === 'ok' && !mixed ? ok({
    count: local.value.length, first: local.value.slice(0, 1), last: local.value.slice(-1),
  }) : local;
  if (!current) return { capacity, local: observed };
  const aggregated = local.status === 'ok' ? ok(aggregate(local.value)) : local;
  const targetTail = local.status === 'ok' && Math.ceil(local.value.length / capacity) > 256 ? pageError : aggregated;
  return { capacity, local: observed, targetTail, controlNoGate: aggregated };
}

export function verify(evidence) {
  assert.equal(evidence.format, 'sbs.deck-refinement/1');
  assert.equal(evidence.stage, 'post-audit');
  assert.match(evidence.rustc, /^rustc [0-9]/);
  assert.deepEqual(evidence.source.versions.map(e => e.revision), [baseRevision, targetRevision]);
  assert.equal(sha(JSON.stringify(evidence.source)),
    '673279e753ad3c03ea454f5995ee1b8f8c240e59044a153ea2a6f8b5d714b9c4', 'source provenance differs');
  assert.deepEqual(evidence.source.addedFields, [
    'sides', 'flip_edge', 'back_offset_x_mm', 'back_offset_y_mm', 'back_bleed_mm',
  ]);
  assert.deepEqual(evidence.arithmetic, countFootprint());
  assert.deepEqual(evidence.corpus, fixtureRows.map(({ id, unit, input }) => ({ id, unit, input })));
  const crossIds = [...Object.keys(limits), 'mixed-order'];
  const asMap = result => Object.fromEntries(result.rows.map(row => [row.id, row.value]));
  const original = asMap(evidence.original);
  const target = asMap(evidence.target);

  for (const [actual, isTarget] of [[original, false], [target, true]]) {
    assert.deepEqual(Object.keys(actual), [...fixtureRows.map(entry => entry.id), ...crossIds]);
    for (const { id, unit, input } of fixtureRows) {
      const expected = unit === 'grid' ? grid(input) : localCopies(input, !isTarget);
      assert.deepEqual(actual[id], { return: expected, effects: [] }, id);
    }
    for (const id of crossIds) assert.deepEqual(actual[id], expectedCross(id, isTarget), id);
  }
  const localDivergences = fixtureRows.filter(({ id }) =>
    JSON.stringify(original[id]) !== JSON.stringify(target[id])).map(row => row.id);
  assert.deepEqual(localDivergences, ['deck/select_copies/pages-257']);
  assert.deepEqual(original['c1-257'].local, target['c1-257'].targetTail);
  assert.deepEqual(target['c1-257'].controlNoGate, ok([['pear', 257]]));
  return {
    cut: 'post-audit isolated Rust projection',
    localCasesCompared: fixtureRows.length,
    localDivergences,
    crossCasesCompared: crossIds.length,
    page256: target['c1-256'],
    page257: { before: original['c1-257'], after: target['c1-257'] },
    btree: target['mixed-order'],
    arithmetic: evidence.arithmetic,
  };
}
