// A and a submit the same query. Lower case also lets the worker finish,
// without delivering the event. ! is the original service window.
const actions = [...'AaBbXx!'];
export function mixed(depth) {
  const words = [];
  function extend(prefix, owed) {
    if (prefix.length === depth) {
      words.push(prefix + (owed ? '!' : ''));
      return;
    }
    for (const a of actions) if (a !== '!' || owed) extend(prefix + a, a !== '!');
  }
  extend('', false);
  return words;
}
export function requests(word) {
  return [...word].map((op) =>
    op === '!' ? 'PFPFP' : op.toUpperCase() + (op === op.toLowerCase() ? 'F' : ''),
  );
}
export function sample(word, frames) {
  let at = 0;
  const view = ({ ui }) => [ui.busy, ui.results, ui.query];
  const samples = [view(frames[0])];
  for (const step of requests(word)) {
    at += step.length;
    samples.push(view(frames[at]));
  }
  return samples;
}
export function records(depth, samples) {
  const words = mixed(depth);
  if (words.length !== samples.length) throw Error('sample count');
  return words.map((word, i) => ({ word, observations: samples[i] }));
}
