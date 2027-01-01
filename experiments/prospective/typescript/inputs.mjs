import { pack } from './evaluate.mjs';

const generic = {
  string: ['', 'a"b', 'x', 'A', 'a', '0', ' ', '\\\\', '\n', '文', '😀', 'a/b'],
  number: [0, 1, -1, 2, -2, 3, 7, 8, 10, 100, 1000, 0.5, -0.5, -0, Number.MAX_SAFE_INTEGER],
  boolean: [false, true],
  null: [null],
  undefined: [undefined],
};

function candidates({ domain }, hints, maximum) {
  const values = [];
  const seen = new Set();
  function push(value) {
    if (typeof value === 'string' && value.length > 96) return;
    const encoded = pack(value);
    const signature = JSON.stringify(encoded);
    if (!seen.has(signature)) {
      seen.add(signature);
      values.push(encoded);
    }
  }
  const present = new Set(domain.map(([kind]) => kind));
  if (present.has('undefined')) push(undefined);
  for (const [kind, literal] of domain) if (kind === 'literal') push(literal);
  for (const hint of hints) if (present.has(hint === null ? 'null' : typeof hint)) push(hint);
  for (const hint of hints) if (typeof hint === 'number' && present.has('number')) {
    push(hint - 1);
    push(hint + 1);
  }
  for (const [kind] of domain) if (kind !== 'literal') {
    for (const value of generic[kind]) push(value);
  }
  return values.slice(0, maximum);
}

export function inputs(params, hints, maximum) {
  if (!params) return [{ args: [], unavailable: true }];
  const options = params.map(parameter => candidates(parameter, hints, maximum));
  if (options.some(row => row.length === 0)) return [{ args: [], unavailable: true }];
  const result = [];
  const seen = new Set();
  function add(args) {
    const key = JSON.stringify(args);
    if (result.length < maximum && !seen.has(key)) {
      seen.add(key);
      result.push({ args });
    }
  }
  add(options.map(values => values[0]));
  for (let n = 1; n < maximum && result.length < maximum; n++) {
    if (options.length > 1) add(options.map(values => values[n % values.length]));
    for (let i = 0; i < options.length; i++) {
      if (!options[i][n]) continue;
      add(options.map((values, index) => values[index === i ? n : 0]));
    }
  }
  return result;
}
