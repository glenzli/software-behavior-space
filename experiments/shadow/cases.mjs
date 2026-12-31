// These are controlled worker results at WritingTemp, not fabricated catalog rows.
export const outcomes = ['ok', 'conflict', 'soft', 'hard', 'interrupt', 'stop'];
export const gaps = ['inspect', 'cancel', 'recover'];
export const queries = ['retry', 'cancel', 'recover'];
export const cases = [];
for (const a of outcomes)
  for (const b of outcomes)
    for (const slot of [0, 1])
      for (const from of [80, 92])
        for (const to of [80, 92])
          for (const gap of gaps)
            for (const query of queries) cases.push({ from, to, outcomes: [a, b], slot, gap, query });

export const diskIds = cases.flatMap((c, id) =>
  c.outcomes[1 - c.slot] === 'ok' && c.from === 80 && c.to === 92 && c.query === 'retry' ? [id] : [],
);

export function path(c) {
  const [a, b] = c.outcomes;
  return [
    'preset-' + c.from,
    'enqueue',
    'A-' + a,
    'B-' + b,
    'revise-' + c.to,
    'select-' + c.slot,
    c.gap,
    c.query,
  ];
}
export const ids = cases.map((_, id) => id);
export const target = (c) => c.outcomes[c.slot];
export const calls = 27; // Excludes opening SQLite. See protocol.md for the ledger.
