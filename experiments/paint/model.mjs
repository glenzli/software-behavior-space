// Contract for one saved document with a single layer. No imports from Paint.
export const base = 'Base';
const initial = { line: [base], cursor: 0, edits: 0, saved: base, pending: null, draft: null };
export const current = (s) => s.line[s.cursor];
export const dirty = (s) => current(s) !== s.saved;
export const editName = (n) => 'L' + n;
const change = (s, patch, output = null) => ({ state: { ...s, ...patch }, output });

const rules = {
  edit(s) {
    const edits = s.edits + 1;
    return change(s, {
      edits,
      cursor: s.cursor + 1,
      line: [...s.line.slice(0, s.cursor + 1), editName(edits)],
    });
  },
  undo: (s) => change(s, { cursor: s.cursor - 1 }),
  redo: (s) => change(s, { cursor: s.cursor + 1 }),
  start: (s) => change(s, { pending: current(s) }),
  ok: (s) =>
    change(
      s,
      { saved: s.pending, pending: null, draft: current(s) === s.pending ? null : s.draft },
      s.pending,
    ),
  fail: (s) => change(s, { pending: null }, 'write-failed'),
  flush: (s) => change(s, { draft: current(s) }, current(s)),
  interrupt: (s) => change(s, {}, s.draft),
};

export const designs = ['serial', 'background', 'recovery'];
export function design(name) {
  if (!designs.includes(name)) throw new Error('unknown design: ' + name);
  const recovery = name === 'recovery';
  return {
    name,
    initial,
    rules,
    enabled(s) {
      if (name === 'serial' && s.pending !== null) return ['ok'];
      const actions = ['edit'];
      if (s.cursor > 0) actions.push('undo');
      if (s.cursor + 1 < s.line.length) actions.push('redo');
      if (s.pending === null) actions.push('start');
      else {
        actions.push('ok');
        if (recovery) actions.push('fail');
      }
      if (recovery && dirty(s) && s.draft !== current(s)) {
        actions.push('flush');
        if (s.draft !== null) actions.push('interrupt');
      }
      return actions;
    },
  };
}

export const full = {
  state: (s) => ({
    layer: current(s),
    dirty: dirty(s),
    undo: s.cursor > 0,
    redo: s.cursor + 1 < s.line.length,
    pending: s.pending !== null,
    draft: s.draft,
  }),
  output: (edge) => edge.output,
};
export const flag = { state: dirty, output: () => null };
export const proposals = {
  omit: ({ pending, ...rest }) => rest,
  bit: (s) => [proposals.omit(s), s.pending === current(s)],
  snapshot: (s) => s,
};
