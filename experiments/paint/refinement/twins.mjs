import { triplesIn } from '../../../src/refinement/greedy.mjs';
import { partition, conflict } from '../../../src/refinement/learn.mjs';

// Compare every pair of words with the same complete set of ordered triples,
// action histogram and public precondition. No new tuple increases coverage
// when switching between those words. Multiplicity is a stronger control.
export function twins(views, undo, suffix) {
  const keys = Object.keys(suffix === 'ok' ? views : undo).filter((k) => k.endsWith(suffix));
  const rows = keys
    .map((k) => {
      const path = k.split(' ');
      const pre = path.slice(0, -suffix.split(' ').length);
      const { file, view } = views[[...pre, 'ok'].join(' ')];
      const triples = triplesIn(path).sort();
      const state = {
        before: views[pre.join(' ')].view,
        actions: path.slice().sort(),
        triples: [...new Set(triples)],
      };
      const value =
        suffix === 'ok'
          ? { ...file, dirty: view.dirty }
          : { ...file, dirty: view.dirty, afterUndo: undo[k] };
      return {
        path,
        state,
        value,
        features: {
          multiplicity: JSON.stringify(triples),
          earlier: JSON.stringify(suffix === 'ok' ? file : { ...file, dirty: view.dirty }),
        },
      };
    })
    .sort((a, b) => a.path.length - b.path.length);
  function describe(data) {
    const clean = ({ path, state, value }) => ({
      path,
      before: state.before,
      value,
      distinctTriples: state.triples.length,
    });
    return {
      set: partition(data, []),
      multiplicity: partition(data, ['multiplicity']),
      sameEarlierOutputs: partition(data, ['earlier']),
      example: conflict(data, [])?.map(clean) ?? null,
      isolated: conflict(data, ['earlier'])?.map(clean) ?? null,
    };
  }
  return { throughEight: describe(rows.filter((r) => r.path.length <= 8)), throughNine: describe(rows) };
}
