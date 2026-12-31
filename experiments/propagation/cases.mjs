function card(photoId, i) {
  const remote = photoId === 'B';
  return {
    photoId,
    representationId: 'rep' + photoId,
    visualHandle: 'image' + photoId,
    locationId: 'album',
    title: photoId + '.jpg',
    sourcePath: '/photos/' + photoId,
    sourceAvailable: true,
    isRemote: remote,
    remoteOriginalCached: false,
    remoteConnectionId: remote ? 'cloud' : '',
    remotePreviewUnavailableReason: remote ? 'offline' : '',
    visualRole: 'preview',
    visualSource: photoId === 'D' ? '' : 'image://fixture/' + photoId,
    visualAutoTransform: i === 2,
    visualWidth: i === 2 ? 600 : 900,
    visualHeight: i === 2 ? 900 : 600,
    decisionHeadSequence: 1,
    decisionFlag: 'unflagged',
    decisionRating: i,
    liked: i === 1,
    colorLabel: 'none',
    hasMetadata: true,
    cameraMake: 'fixture',
    isoSpeed: 100 + i,
    rawWidth: 1800,
    rawHeight: 1200,
    imageWidth: 1800,
    imageHeight: 1200,
    hasOrientation: true,
    orientation: i === 2 ? 6 : 1,
  };
}
const ids = ['A', 'B', 'C', 'D'];
export const deck = Object.fromEntries(ids.map((id, i) => [id, card(id, i)]));
const select = (id) => 's.selectPhoto.' + id;
const toggle = 'd.toggleSelectedCandidate',
  quick = 'c.startQuickComparison',
  pick = 'd.selectTopResult';
const verdict = ['d.chooseLeft', 'd.chooseRight', 'd.chooseEqual', 'd.skipCurrent'];
const workflows = [];
function add(family, ops) {
  workflows.push({ family, ops });
}
for (const first of ids) {
  const other = first === 'A' ? 'B' : 'A';
  const pair = [select(first), select(other) + '.add'];
  for (const change of [
    select(other) + '.add',
    's.reconcileSelection.settled',
    's.reconcileSelection.scan',
    's.reconcileSelection.busy',
    's.applyDecisionChanged.' + other,
    's.applySourceAvailabilityChanged.' + other,
    's.applyRemoteInspectionChanged.' + other,
  ]) {
    const start = [...pair, change];
    add('primary', [
      ...start,
      quick,
      'c.navigatePane.1.1',
      'c.swapPanes',
      'c.exitComparison',
      toggle,
      's.clearSelection',
      'c.clearComparisonSlots',
    ]);
    add('pair', [
      ...start,
      'c.startSelectedComparison',
      'c.navigatePane.0.-1',
      'c.exitComparison',
      toggle,
      select(first),
      toggle,
      'd.startArena',
      verdict[0],
      pick,
      quick,
    ]);
  }
  add('panes', [
    select(first),
    'c.setSelectedAsLeft',
    select(other),
    'c.setSelectedAsRight',
    'c.enterComparison',
    'c.swapPanes',
    's.clearSelection',
    'c.navigatePane.1.1',
    'c.clearComparisonSlots',
  ]);
  for (const last of ['C', 'D']) {
    for (const change of [
      's.reconcileSelection.scan',
      's.reconcileSelection.settled',
      select(other) + '.add',
      's.applyDecisionChanged.' + last,
    ]) {
      const group = [...pair, select(last) + '.add', change];
      add('group', [
        ...group,
        'c.startGroupComparison',
        'c.selectGroupPhoto.1',
        'c.applyDecision.' + other,
        'c.showGroupPair',
        'c.navigatePane.0.1',
        'c.showGroupOverview',
        'c.exitComparison',
        quick,
      ]);
      add('group-arena', [
        ...group,
        'd.openGroupArena',
        verdict[1],
        verdict[0],
        pick,
        'c.setSelectedAsRight',
        quick,
      ]);
    }
  }
  add('range', [
    select(first),
    select('D') + '.range',
    'c.startGroupComparison',
    'c.navigatePane.1.-1',
    toggle,
    's.clearSelection',
    quick,
  ]);
}
for (const order of ['ABC', 'CBA', 'BAC', 'ABD']) {
  for (const direct of [false, true]) {
    const setup = [...order].flatMap((id) => (direct ? ['d.addCandidate.' + id] : [select(id), toggle]));
    for (const a of verdict)
      for (const b of verdict) {
        add(direct ? 'direct-arena' : 'selection-arena', [
          ...setup,
          'd.startArena',
          a,
          b,
          'd.undoLastChoice',
          verdict[1],
          verdict[0],
          pick,
          quick,
          'c.swapPanes',
          'd.clearCandidates',
        ]);
      }
  }
}
export const paths = workflows;
// An edge belongs to one exact history. Do not merge different histories
// just because their visible projections happen to match.
export function trie(input = paths) {
  const nodes = [{ parent: null, depth: 0 }];
  const keys = new Map();
  const routes = input.map(({ ops }) => {
    let parent = 0;
    return ops.map((op) => {
      const key = parent + '/' + op;
      if (!keys.has(key)) {
        keys.set(key, nodes.length);
        nodes.push({ parent, op, depth: nodes[parent].depth + 1 });
      }
      return (parent = keys.get(key));
    });
  });
  return { nodes, routes };
}
