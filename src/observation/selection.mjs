import { random } from '../discovery/search.mjs';

export function shuffle(values, seed) {
  const xs = [...values],
    pick = random(seed);
  for (let i = xs.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
  return xs;
}

// This stage accepts only precomputed input tokens. Ties keep the shuffled order.
export function cover(pool, tokens, covered, budget) {
  const known = new Set(covered),
    candidates = [...pool],
    chosen = [];
  while (chosen.length < budget && candidates.length) {
    let winner = 0,
      best = -1;
    for (const [i, id] of candidates.entries()) {
      let gain = 0;
      for (const t of tokens[id]) if (!known.has(t)) gain++;
      if (gain > best) {
        best = gain;
        winner = i;
      }
    }
    const [id] = candidates.splice(winner, 1);
    chosen.push(id);
    for (const t of tokens[id]) known.add(t);
  }
  return chosen;
}

// One token per subset of k fixed positions in a binary image. Order is spatial.
export function positionalTokens(bits, width, k) {
  const result = [];
  for (let mask = 1; mask < 2 ** width; mask++) {
    let n = 0;
    for (let i = mask; i; i &= i - 1) n++;
    if (n === k) result.push(mask * 2 ** width + (bits & mask));
  }
  return result;
}
