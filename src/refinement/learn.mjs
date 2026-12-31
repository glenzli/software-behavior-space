// All rows describe exactly one query. Features are computed before the last action.
// The outcome is only used for finding a contradiction or auditing a frozen partition.
const keyOf = (row, names) =>
  JSON.stringify([
    row.path.at(-1),
    row.state,
    ...names.map((n) => {
      if (!Object.hasOwn(row.features, n)) throw new Error('missing feature ' + n);
      return row.features[n];
    }),
  ]);
const order = (a, b) =>
  a.path.length - b.path.length ||
  (a.path.join(' ') < b.path.join(' ') ? -1 : a.path.join(' ') === b.path.join(' ') ? 0 : 1);
const view = ({ path, state, value }) => ({ path, state, value });

export function conflict(rows, names) {
  const groups = new Map();
  for (const row of rows) {
    const key = keyOf(row, names);
    const first = groups.get(key);
    if (!first) groups.set(key, row);
    else if (JSON.stringify(first.value) !== JSON.stringify(row.value)) return [first, row];
  }
  return null;
}

// Branch only on features that split an outstanding pair. Each leaf is a hitting set.
// All minimum solutions are retained for small, bounded grammars.
export function minimumSets(clauses) {
  if (clauses.some((c) => c.length === 0)) return [];
  const sorted = clauses.slice().sort((a, b) => a.length - b.length);
  let best = Infinity;
  const seen = new Set(),
    answers = [];
  function visit(choice, remaining) {
    if (choice.length > best) return;
    const key = JSON.stringify(choice);
    if (seen.has(key)) return;
    seen.add(key);
    if (!remaining.length) {
      if (choice.length < best) {
        best = choice.length;
        answers.length = 0;
      }
      answers.push(choice);
      return;
    }
    if (choice.length === best) return;
    for (const name of remaining[0])
      visit(
        [...choice, name].sort(),
        remaining.filter((c) => !c.includes(name)),
      );
  }
  visit([], sorted);
  return answers;
}

export function learn(data, candidates) {
  const rows = data.slice().sort(order);
  const clauses = [],
    steps = [];
  let selected = [];
  for (;;) {
    const pair = conflict(rows, selected);
    if (!pair) break;
    const [a, b] = pair;
    const split = candidates.filter((n) => a.features[n] !== b.features[n]);
    if (!split.length) return { selected, steps, unresolved: pair.map(view), alternatives: [] };
    clauses.push(split);
    const sets = minimumSets(clauses);
    selected = sets[0];
    steps.push({ pair: pair.map(view), split, selected });
  }
  // Any other optimum for the full sample must also satisfy the collected clauses.
  const alternatives = minimumSets(clauses).filter((names) => !conflict(rows, names));
  return { selected, steps, unresolved: null, alternatives };
}

export function partition(rows, names) {
  const groups = new Map();
  let pairs = 0,
    conflicts = 0,
    wrong = 0;
  for (const row of rows) {
    const k = keyOf(row, names),
      v = JSON.stringify(row.value);
    if (!groups.has(k)) groups.set(k, { size: 0, hist: new Map(), first: v });
    const group = groups.get(k),
      same = group.hist.get(v) ?? 0;
    pairs += group.size;
    conflicts += group.size - same;
    wrong += Number(group.first !== v);
    group.size++;
    group.hist.set(v, same + 1);
  }
  const all = [...groups.values()];
  return {
    rows: rows.length,
    groups: groups.size,
    mixed: all.filter((g) => g.hist.size > 1).length,
    singletons: all.filter((g) => g.size === 1).length,
    pairs,
    conflicts,
    wrong,
  };
}

// Predict only for observed keys. Never use the test label as a fallback.
export function predict(train, test, names) {
  const table = new Map();
  for (const row of train.slice().sort(order)) {
    const k = keyOf(row, names);
    if (!table.has(k)) table.set(k, JSON.stringify(row.value));
  }
  let unknown = 0,
    wrong = 0,
    firstError = null;
  for (const row of test) {
    const predicted = table.get(keyOf(row, names));
    if (predicted === undefined) unknown++;
    else if (predicted !== JSON.stringify(row.value)) {
      wrong++;
      firstError ??= { ...view(row), predicted: JSON.parse(predicted) };
    }
  }
  return { rows: test.length, known: test.length - unknown, unknown, wrong, firstError };
}
