import { isDeepStrictEqual as same } from 'node:util';
import { challenge, fit } from './challenge.mjs';
import { calibration, held, paths, words } from './cases.mjs';
import { contracts, expand } from './external.mjs';
import { update } from './update.mjs';

export function online(meta, previous, run) {
  const reuse = previous && same(previous.graph.meta.files, meta.files);
  const training = reuse ? previous.training : challenge(calibration, run);
  const model = fit(training, meta);
  const graph = update(meta, model, previous?.graph, run);
  // Rebuild in isolation. No observations from this group feed the rolling model.
  const full = previous ? update(meta, model, null, run) : graph;
  return { reuse: !!reuse, training, model, graph, full };
}
export function audit(run, plain, graph) {
  const jobs = paths.map((ops) => ({ ops }));
  const scripts = contracts.map((c) => ({ ops: expand(c).ops }));
  return {
    continuous: plain(jobs),
    original: plain(scripts),
    inspected: run(jobs),
    mapped: run(scripts),
    root: run(graph.paid.map((id) => ({ ops: words[id] }))),
    trials: challenge(held, run),
  };
}
