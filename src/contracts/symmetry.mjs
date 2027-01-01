// Permutations are only for the small finite symmetry check. Representatives
// themselves are generated directly, without expanding every concrete word.
export function permutations(symbols) {
  if (!symbols.length) return [[]];
  return symbols.flatMap((s, i) =>
    permutations(symbols.filter((_, j) => j !== i)).map((rest) => [s, ...rest]),
  );
}
export function renamings(symbols, preserves) {
  return permutations(symbols)
    .map((image) => Object.fromEntries(symbols.map((a, i) => [a, image[i]])))
    .filter(preserves);
}
export function pattern(word, classes) {
  const names = new Map(),
    used = new Map();
  let value = '';
  for (const c of word) {
    const type = classes.find((group) => group.includes(c));
    if (!type) {
      value += c;
      continue;
    }
    if (!names.has(c)) {
      const count = used.get(type) ?? 0;
      names.set(c, type[count]);
      used.set(type, count + 1);
    }
    value += names.get(c);
  }
  return { value, names };
}

export function canonicalChoices(prefix, classes) {
  const choices = [];
  for (const group of classes) {
    const existing = group.filter((c) => prefix.includes(c));
    for (const op of existing) choices.push({ op, weight: 1 });
    if (existing.length < group.length)
      choices.push({ op: group[existing.length], weight: group.length - existing.length });
  }
  return choices;
}
