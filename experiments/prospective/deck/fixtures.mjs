const grid = (columns, rows) => ({ columns, rows });
const fit = (paper, columns, rows, extra = {}) => ({
  paper, columns, rows, marginMm: 6, gapMm: 2, offsetMm: 0.8, lengthMm: 1.2,
  strokeMm: 0.2, canvas: null, widthMm: 60, heightMm: 84, ...extra,
});
const card = (id, quantity) => ({ id, quantity });
const cards = [card('pear', 3), card('apple', 0), card('fig', 2)];
const copies = (content, capacity, extra = {}) => ({
  content, capacity, cards, cardId: null, copies: null, ...extra,
});
function named(unit, entries) {
  return entries.map(([label, input]) => ({ id: 'deck/' + unit + '/' + label, unit, kind: 'real', input }));
}

export const fixtures = [
  ...named('grid', [
    ['defaults', grid(null, null)],
    ['first', grid(1, 1)],
    ['eighth', grid(8, 8)],
    ['ninth', grid(9, 8)],
    ['half', grid(2, null)],
    ['zero', grid(0, 1)],
  ]),
  ...named('um', [
    ['integer', { mm: 1.234 }],
    ['next-micrometre', { mm: 1.235 }],
    ['outside-tolerance', { mm: 1.234001 }],
    ['near-integral', { mm: 1.2340000001 }],
    ['negative', { mm: -2.501 }],
    ['not-finite', { mm: 'positiveInfinity' }],
  ]),
  ...named('fit_grid', [
    ['a4-fallback', fit('A4', 2, 3)],
    ['letter-canvas', fit('Letter', 3, 2, { canvas: [1000, 2000] })],
    ['letter-gap-one-micrometre', fit('Letter', 3, 2, { canvas: [1000, 2000], gapMm: 2.001 })],
    ['measurement-refusal', fit('A4', 2, 3, { marginMm: 6.00001 })],
    ['conversion-refusal', fit('A4', 256, 1)],
  ]),
  ...named('select_copies', [
    ['authored-order', copies('Quantities', 3)],
    ['one-each', copies('OneEach', 2)],
    ['repeat-fills', copies('Repeat', 5, { cardId: 'fig' })],
    ['repeat-explicit', copies('Repeat', 3, { cardId: 'pear', copies: 4 })],
    ['repeat-missing', copies('Repeat', 3, { cardId: 'unknown' })],
    ['repeat-zero', copies('Repeat', 3, { cardId: 'pear', copies: 0 })],
    ['capacity-zero', copies('Quantities', 0)],
    ['pages-256', copies('Repeat', 1, { cardId: 'pear', copies: 256 })],
    ['pages-257', copies('Repeat', 1, { cardId: 'pear', copies: 257 })],
    ['copies-4096', copies('Repeat', 16, { cardId: 'pear', copies: 4096 })],
    ['copies-4097', copies('Repeat', 16, { cardId: 'pear', copies: 4097 })],
    ['empty', copies('Quantities', 1, { cards: [] })],
  ]),
  ...named('ProjectStage', [
    ['publish', { action: 'publish' }],
    ['conflict-after-new', { action: 'conflict' }],
    ['conflict-before-new', { action: 'already-there' }],
    ['abandon', { action: 'abandon' }],
  ]),
  { id: 'deck/ProjectStage/drop-no-cleanup', unit: 'ProjectStage', kind: 'control',
    input: { action: 'publish', mutation: 'omit-drop-cleanup' } },
  ...named('action', [['unavailable-shape-context', { scope: 'only-discover' }]]),
  ...named('plan', [['unavailable-shape-context', { scope: 'only-discover' }]]),
];
