import { trie } from '../propagation/cases.mjs';

// Finish a worker and dispatch its completion are intentionally different letters.
export const alphabet = {
  A: 'search A',
  B: 'search B',
  C: 'search C',
  D: 'search D (no matches)',
  X: 'clear',
  F: 'finish worker',
  P: 'dispatch Qt',
  T: 'retranslate',
  L: 'filter high',
};
export const suffix = 'PFPFP';
const letters = [...'ABXFP'];
export const calibration = [
  '',
  ...['A', 'B'].flatMap((a) => [a, ...letters.flatMap((b) => [a + b, ...letters.map((c) => a + b + c)])]),
];

const sequences = new Set();
for (const q of 'ABCD')
  for (const r of 'ABCD') {
    for (const start of [q, q + 'F', q + 'X', q + 'FX', q + 'FP', q + 'FPL']) {
      for (const tail of ['FPX', 'XPF', 'PFP']) {
        sequences.add(start + r + tail + 'TFPFP');
      }
      sequences.add(start + r + 'CFPFPXL');
    }
  }
// A different next action can expose the same latent state.
for (const q of 'CD')
  for (const r of 'ABCD')
    for (const timing of ['F', 'P', 'FP', 'PF']) {
      sequences.add(q + timing + r + 'FAXBFPFP');
    }
export const paths = [...sequences];
export const { nodes, routes } = trie(paths.map((p) => ({ ops: [...p] })));
export const words = [''];
export const levels = [];
for (let i = 1; i < nodes.length; i++) {
  const { parent, op, depth } = nodes[i];
  words.push(words[parent] + op);
  (levels[depth - 1] ??= []).push(i);
}
export const held = words.filter((w) => w.length > 3);
