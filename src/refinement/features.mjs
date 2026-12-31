// A finite vocabulary. Values depend solely on the history before a query.
export function counters(alphabet, limit) {
  return alphabet.flatMap((action) =>
    Array.from({ length: limit }, (_, i) => ({
      name: 'count(' + action + ')>=' + (i + 1),
      action,
      threshold: i + 1,
    })),
  );
}

export function counted(history, vocabulary) {
  const counts = new Map();
  for (const a of history) counts.set(a, (counts.get(a) ?? 0) + 1);
  return Object.fromEntries(
    vocabulary.map(({ name, action, threshold }) => [name, (counts.get(action) ?? 0) >= threshold]),
  );
}

// 'views[i]' is the public observation immediately after history[i].
// The reversible role assignment is supplied, not inferred from the store.
export function bookmarks(history, views, alphabet, { push, back, forward }, fields, offsets = []) {
  if (history.length !== views.length) throw new Error('misaligned observations');
  const stack = [0],
    last = new Map(),
    tokens = [];
  let cursor = 0;
  for (const [i, a] of history.entries()) {
    if (a === push) {
      stack.length = ++cursor;
      stack.push(i + 1);
    }
    if (a === back) cursor--;
    if (a === forward) cursor++;
    if (cursor < 0 || cursor >= stack.length) throw new Error('invalid reversible history');
    tokens.push(stack[cursor]);
    last.set(a, i);
  }
  const values = {};
  for (const a of alphabet) {
    const j = last.get(a);
    for (const f of fields) values[f + '@' + a] = j === undefined ? null : views[j][f];
    for (const b of alphabet) if (b !== a) values[b + '-since-' + a] = j !== undefined && last.get(b) > j;
    values['same-revision@' + a] = j !== undefined && tokens[j] === stack[cursor];
    for (const offset of offsets)
      values['revision(' + offset + ')@' + a] = j !== undefined && tokens[j] === stack[cursor + offset];
  }
  return values;
}
