const snapshot = (photoId, representationId = 'primary', ready = true) => ({
  photoId,
  representationId,
  visualSource: ready ? 'image://fixture/' + photoId + '/' + representationId : '',
});
const a = snapshot('a');
const b = snapshot('b');
const waitingB = snapshot('b', 'primary', false);
const c = snapshot('c');
const waitingC = snapshot('c', 'primary', false);
const selection = (id, entries, extra = {}) => ({ id, entries, ...extra });

export const fixtures = [
  selection('single-ready', [a]),
  selection('waiting-pair', [a, waitingB], {
    previewAnswers: [{ ask: ['b', 'primary'], answer: b }],
  }),
  selection('wrong-preview-identity', [a, waitingB], {
    previewAnswers: [{ ask: ['b', 'primary'], answer: c }],
  }),
  selection('ready-pair', [a, b]),
  selection('ready-pair-plus-waiting', [a, b, waitingC]),
  selection('three-ready', [a, b, c]),
  selection('arena-guard', [a, b], { arena: true }),
  selection('active-compare-guard', [a, b], { repeat: true }),
  selection('duplicate-only', [a, a], { duplicateInjection: true }),
  selection('duplicate-plus-waiting', [a, a, waitingB], { duplicateInjection: true }),
  selection('same-photo-distinct-representation', [a, snapshot('a', 'alternate', false)]),
  selection('invalid-waiting-identity', [a, snapshot('b', '', false)], { duplicateInjection: true }),
];
