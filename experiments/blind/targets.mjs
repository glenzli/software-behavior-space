import { base, end, modules, sources, history, hash } from './native.mjs';
import { shuffle } from '../../src/observation/selection.mjs';

// Extra stress test, never pooled with historical releases. Only edit one
// line in the baseline implementation. Every drawn case stays in the ledger.
export function mutations(module, src) {
  const lines = src.split('\n'),
    edits = [];
  const swaps = { '==': '!=', '!=': '==', '>=': '>', '<=': '<', '<': '<=', '>': '>=' };
  for (const [i, line] of lines.entries()) {
    if (/^\s*(?:\/\/|#)/.test(line)) continue;
    if (module === 'filter') {
      for (const hit of line.matchAll(/ (?<op>==|!=|>=|<=|<|>) /g)) {
        const op = hit.groups.op,
          start = hit.index + 1;
        edits.push({ line: i + 1, start, from: op, to: swaps[op] });
      }
    } else {
      const match = line.match(/^constexpr (?:int|qreal) \w+ = (\d+(?:\.\d+)?);/);
      if (match) {
        const from = match[1],
          start = line.indexOf(' = ') + 3;
        for (const factor of [0.5, 2])
          edits.push({ line: i + 1, start, from, to: String(Number(from) * factor) });
      }
    }
    if (
      /^\s*(?:(?:emit )?(?:filtersChanged|refreshRowsFilter|rebuild|layoutChanged|sourceModelChanged)\(\));\s*$/.test(
        line,
      )
    )
      edits.push({ line: i + 1, start: 0, from: line, to: ';' });
  }
  return edits;
}
export function select(seed) {
  const out = [];
  for (const module of Object.keys(modules)) {
    const file = modules[module] + '.cpp';
    let ordinal = 0;
    const add = (kind, ref, edit = null) => out.push({ module, kind, ref, edit, ordinal: ordinal++ });
    add('control', base);
    for (const ref of history(module)) add('history', ref);
    add('terminal', end);
    const edits = mutations(module, sources(module, base)[file]);
    for (const edit of shuffle(edits, seed ^ (module === 'layout' ? 391 : 715)).slice(0, 12))
      add('mutation', base, edit);
  }
  return shuffle(out, seed);
}
export function materialize({ module, ref, edit }) {
  const files = sources(module, ref);
  if (edit) {
    const file = modules[module] + '.cpp',
      lines = files[file].split('\n');
    const { line, start, from, to } = edit,
      src = lines[line - 1];
    if (src.slice(start, start + from.length) !== from) throw Error('invalid edit');
    lines[line - 1] = src.slice(0, start) + to + src.slice(start + from.length);
    files[file] = lines.join('\n');
  }
  return { files, sha: hash(JSON.stringify(files)) };
}
