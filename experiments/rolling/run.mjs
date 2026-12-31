import { codec, build } from '../../src/versions/space.mjs';
import { advance } from '../../src/versions/advance.mjs';
import { shuffle } from '../../src/observation/selection.mjs';
import { digest } from '../blind/ledger.mjs';
import { specs } from '../blind/cases.mjs';

export const main = ['sbs', 'triples', 'quads'];
export const secondary = ['fixed', 'frontier', 'triplesPlus', 'quadsPlus', 'randomPlus'];
export const limit = { frontierLimit: 512, reviewLimit: 512 };
const refill = {
  sbs: limit,
  frontier: { frontierLimit: 512 },
  triplesPlus: limit,
  quadsPlus: limit,
  randomPlus: limit,
};
export function initialize(module, paths, old) {
  const c = codec(specs[module]),
    space = build(c, paths, old);
  return {
    c,
    space,
    order: shuffle(
      paths.map((_, i) => i),
      module === 'layout' ? 42073 : 12821,
    ),
  };
}
export function seeds(method, t, plan, order, space) {
  if (method.startsWith('triples')) return plan.triples;
  if (method.startsWith('quads')) return plan.quads;
  const ids = new Set(method === 'randomPlus' ? [] : [...plan.sbs, ...space.remember]);
  const count = method === 'randomPlus' ? plan.sbs.length + 8 : 8;
  const want = ids.size + count;
  for (let j = 0; ids.size < want && j < order.length; j++)
    ids.add(order[((t - 1) * count + j) % order.length]);
  return [...ids];
}
export function update(frozen, module, t, method, agent, read) {
  const { paths, groups } = frozen;
  const { space, c, order } = agent;
  const seed = seeds(method, t, groups[module].plan, order, space);
  const { space: next, report } = advance(c, paths, space, seed, read, refill[method]);
  if (next.rules !== space.rules || !agent.hash)
    agent.hash = digest({ start: next.start, edges: [...next.edges.values()], rules: next.rules });
  agent.space = next;
  return { ...report, model: agent.hash };
}
