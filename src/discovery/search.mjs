export function random(seed) {
  let x = seed >>> 0;
  return (n) => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return Math.floor(((x >>> 0) / 4294967296) * n);
  };
}
// Keep short representatives for exploration only. Every child is really executed.
export function frontier(children, limit) {
  const distinct = new Set(),
    buckets = new Map();
  for (const child of children) {
    const { path, signature, tokens } = child;
    if (distinct.has(signature)) continue;
    distinct.add(signature);
    for (const key of tokens) {
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(path);
    }
  }
  const chosen = new Set(),
    queues = [...buckets.values()].sort((a, b) => a.length - b.length);
  while (chosen.size < Math.min(limit, distinct.size)) {
    const count = chosen.size;
    for (const q of queues) {
      while (q.length && chosen.has(q[0])) q.shift();
      if (q.length) chosen.add(q.shift());
      if (chosen.size === limit) break;
    }
    if (chosen.size === count) break;
  }
  return [...chosen];
}
