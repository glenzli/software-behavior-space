const empty = () => ({
  first: [0, 'unflagged', 0],
  second: [0, 'unflagged', 0],
  events: [],
  albums: 0,
  memberships: 0,
});

function append(state, photo, expected, flag, rating, { front = true, sql = true } = {}) {
  const [head, oldFlag, oldRating] = state[photo];
  if (expected[0] !== head && (front || (sql && head > 0))) return 'head-mismatch';
  if (expected[1] !== oldFlag || expected[2] !== oldRating) return 'before-mismatch';
  const sequence = state.events.length + 1;
  state.events.push([sequence, expected[0]]);
  state[photo] = [sequence, flag, rating];
  return 'accepted';
}

function aba(state, photo) {
  const prior = state[photo];
  append(state, photo, prior, 'unflagged', 2);
  append(state, photo, state[photo], prior[1], prior[2]);
}

function scheduled(id) {
  let old;
  const state = empty();
  if (id.startsWith('single') || id.startsWith('apply')) {
    const hasBatch = id.startsWith('apply');
    append(state, 'second', state.second, 'picked', 3);
    old = state.second;
    if (id.endsWith('-aba')) aba(state, 'second');
    const before = structuredClone(state);
    if (id.endsWith('-busy')) return { id, before, outcome: 'database-busy', after: state };
    if (hasBatch) {
      state.albums = 1;
      state.memberships = 2;
      append(state, 'first', state.first, 'picked', 5);
    }
    const outcome = append(state, 'second', old, hasBatch ? 'rejected' : 'picked', hasBatch ? 0 : 4);
    return { id, before, outcome, after: outcome === 'accepted' ? state : before };
  }
  if (id.startsWith('initial')) {
    append(state, 'first', state.first, 'picked', 1);
    const before = structuredClone(state);
    const outcome = append(state, 'second', [state.first[0], 'unflagged', 0], 'picked', 2,
      { front: id === 'initial-wrong-head' });
    return { id, before, outcome, after: state };
  }
  state.albums = 1;
  state.memberships = 2;
  append(state, 'first', state.first, 'rejected', 0);
  append(state, 'second', state.second, 'picked', 5);
  const receipt = [state.first, state.second];
  if (!['undo-clean', 'undo-album-changed'].includes(id)) aba(state, 'second');
  const before = structuredClone(state);
  if (id === 'undo-album-changed') return { id, before, outcome: 'album-changed', after: state };
  state.albums = 0;
  state.memberships = 0;
  append(state, 'first', receipt[0], 'unflagged', 0);
  const next = append(state, 'second', receipt[1], 'unflagged', 0, {
    front: !['undo-no-front', 'undo-no-both'].includes(id),
    sql: id !== 'undo-no-both',
  });
  const outcome = next === 'accepted' ? 'undone' : 'decisions-changed';
  return { id, before, outcome, after: outcome === 'undone' || id === 'undo-early-commit' ? state : before };
}

export function expectedRows(index) {
  const ids = ['single-clean', 'single-aba'];
  if (index >= 1) ids.push('apply-clean', 'apply-aba', 'apply-busy');
  if (index >= 3) ids.push('undo-clean', 'undo-aba', 'undo-album-changed');
  if (index >= 4) ids.push('undo-no-front', 'undo-no-both', 'undo-early-commit',
    'initial-wrong-head', 'initial-wrong-head-no-front');
  return ids.map(scheduled);
}

const not = expr => ['not', expr];
const and = (...exprs) => ['and', ...exprs];
const or = (...exprs) => ['or', ...exprs];

export function effectModel(id, version, kind, shape) {
  const facts = Object.fromEntries(Object.entries(shape).map(([name, { value, file, line }]) =>
    [name, { expr: value, file, line }]));
  facts.allowsHead = {
    expr: and(
      or('$headEqual', not('@frontHead')),
      or('$headEqual', not('$hasCurrentRow'), not('@sqlHead'), not('@rowsChecked')),
    ),
    file: shape.frontHead.file,
    line: shape.frontHead.line,
    derived: true,
  };
  const headInputs = ['headEqual', 'hasCurrentRow'];
  const claims = [
    {
      id: 'stale-head-rejected',
      atoms: ['valid', ...headInputs],
      when: and('$valid', not('$headEqual')),
      ensure: not('@allowsHead'),
    },
    {
      id: 'before-state-mismatch-rejected',
      atoms: ['valid', 'headEqual', 'beforeEqual'],
      when: and('$valid', '$headEqual', not('$beforeEqual')),
      ensure: '@beforeValues',
    },
    {
      id: 'single-immediate-commit-on-success',
      atoms: ['valid', 'headEqual', 'beforeEqual', 'hasCurrentRow'],
      when: and('$valid', '$beforeEqual', '@allowsHead'),
      ensure: and('@singleImmediate', '@singleCommitOnce'),
    },
  ];
  if (shape.applyImmediate) {
    claims.push(
      {
        id: 'late-apply-conflict-preserves-staged-effects',
        atoms: ['valid', 'hasAlbum', ...headInputs],
        when: and('$valid', not('$headEqual')),
        ensure: and(not('@allowsHead'), '@applyImmediate', '@applyAbortBeforeCommit',
          or(not('$hasAlbum'), and('@applyShared', '@membershipWrite'))),
      },
      {
        id: 'client-stale-mark-blocked',
        atoms: ['otherwiseEligible', 'hasOutdatedMark'],
        when: and('$otherwiseEligible', '$hasOutdatedMark'),
        ensure: '@clientChecksOutdatedMark',
      },
    );
  }
  if (shape.undoImmediate) {
    claims.push(
      {
        id: 'changed-album-blocks-undo',
        atoms: ['hasAlbum', 'albumUnchanged'],
        when: and('$hasAlbum', not('$albumUnchanged')),
        ensure: and('@undoImmediate', '@undoChecksAlbum'),
      },
      {
        id: 'undo-decision-conflict-rolls-back',
        atoms: ['valid', 'hasAlbum', 'albumUnchanged', ...headInputs],
        when: and('$valid', or(not('$hasAlbum'), '$albumUnchanged'), not('$headEqual')),
        ensure: and(not('@allowsHead'), '@undoImmediate', '@undoAlbumAndInverseShared',
          '@undoLateRejectBeforeCommit'),
      },
      {
        id: 'undo-existing-current-conflict-rolls-back',
        atoms: ['valid', 'hasAlbum', 'albumUnchanged', ...headInputs],
        when: and('$valid', '$hasCurrentRow', or(not('$hasAlbum'), '$albumUnchanged'), not('$headEqual')),
        ensure: and(not('@allowsHead'), '@undoImmediate', '@undoAlbumAndInverseShared',
          '@undoLateRejectBeforeCommit'),
      },
    );
  }
  return { id, revision: version.revision, kind, files: version.files, facts, claims };
}
