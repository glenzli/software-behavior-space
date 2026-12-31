import { random } from '../../src/discovery/search.mjs';

export const specs = {
  filter: {
    actions: ['pick', 'stars', 'red', 'edited', 'liked', 'month', 'clear', 'like', 'rate', 'reset'],
    fields: ['rows', 'ids', 'signals', 'active', 'picked', 'minimum', 'red', 'edited', 'liked', 'month'],
    fixture: ['sourceLiked', 'sourceRated'],
    features: [
      'picked',
      'minimum',
      'red',
      'edited',
      'liked',
      'month',
      'sourceLiked',
      'sourceRated',
      'ids',
      'active',
    ],
  },
  layout: {
    actions: ['narrow', 'compact', 'wide', 'tall', 'gap', 'turn', 'move', 'like', 'add', 'reset'],
    fields: [
      'rows',
      'firstCount',
      'firstHeight',
      'firstWidth',
      'firstX',
      'ids',
      'likes',
      'overflow',
      'resets',
      'updates',
      'width',
      'height',
      'spacing',
    ],
    fixture: ['sourceOrder', 'turned', 'sourceLiked'],
    features: [
      'width',
      'height',
      'spacing',
      'sourceOrder',
      'turned',
      'sourceLiked',
      'ids',
      'likes',
      'firstHeight',
      'firstWidth',
      'rows',
      'firstCount',
      'overflow',
    ],
  },
};
export const depth = 6;
export function population() {
  const pick = random(20261231),
    paths = new Set();
  while (paths.size < 4096) paths.add(Array.from({ length: depth }, () => pick(10)).join(''));
  return [...paths];
}
export function frame(module, trace, t) {
  const { fields, fixture } = specs[module],
    keys = fields.concat(fixture);
  return Object.fromEntries(keys.map((k, i) => [k, trace[t * keys.length + i]]));
}
export function unpack(module, path, trace) {
  const { actions, features } = specs[module];
  const rows = [];
  let before = frame(module, trace, 0);
  for (let j = 0; j < path.length; j++) {
    const after = frame(module, trace, j + 1);
    const q = actions[Number(path[j])];
    rows.push({ q, features: Object.fromEntries(features.map((k) => [k, before[k]])), after });
    before = after;
  }
  return rows;
}
export function queries(module) {
  const { actions, fields } = specs[module];
  return Object.fromEntries(actions.map((q) => [q, fields]));
}
