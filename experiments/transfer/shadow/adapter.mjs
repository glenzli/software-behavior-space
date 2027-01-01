import assert from 'node:assert/strict';
import { captureNative, paths, versions } from './capture.mjs';
import { fixtures } from './fixtures.mjs';

export const spec = {
  id: 'shadow',
  repo: 'shadow',
  language: 'QML',
  before: 'a7edad8b9097d9f2e30fd0fe993d738239f03a11',
  after: '52aa1824b89c416f15a71337795b3bf52bbb1cbd',
  question: '只观察已有预览，能推断开始比较后的入场、双窗就绪和比较组成员吗？',
  observe: ['默认选择快照', '含等待成员的选择快照', '入口返回及比较模式', '双窗就绪和比较组成员'],
  actions: ['compareSelectedPhotos', 'refreshDisplayedGroupPreviews'],
  unknown: ['预览生产及异步信号调度', '图像解码、绘制和完整工作区交互', '未组合的复杂导航或外部状态变化'],
};

const revisions = { before: spec.before, after: spec.after };
const hashes = {
  before: [
    '63d21490aa14311f926840a692af344c525884d6fcdbbb01c1fe7f48b8e8a0db',
    'e42cfbbf0e64ac32d19b17ae711c4d01f945a31ecb48b6d4b37616e9a9b02548',
    '64bee4f7c44f403d4c351465b6a8fd1d0f68048d68f6c16752332f4e967415e1',
    'f2fb51d9f4a0aabe49584ff72de76499bdd8c8689f7aa8323c40a8bff480aa3a',
  ],
  after: [
    '27d2f3b001079f2eb3be88daa1ce5c752c8bc45226f33b8ad9e4cf53d30a55c1',
    '1457cd47dec616a144bcdc6397284bfa1df2e0035820f2cfb1c0810c290d42a4',
    '622e9bc45293cb8ba715a5a406550702b9cdf39bb023644496b20ceb4771cfff',
    'f2fb51d9f4a0aabe49584ff72de76499bdd8c8689f7aa8323c40a8bff480aa3a',
  ],
};
const entryHashes = {
  before: 'becd086e850372e127fd4c9fbd08e27906f8038272b392984352b6f1bd1f7d0f',
  after: '5bd2403be87c4e9b1b44faecd4420c3c37325c13055b446abf54bb2dc55ff128',
};

export async function capture(options) {
  return { format: 'sbs.shadow-comparison/1', revisions, ...await captureNative(spec, options) };
}

const identity = item => [item.photoId, item.representationId];
const key = item => JSON.stringify(identity(item));
const project = item => ({
  photoId: item.photoId,
  representationId: item.representationId,
  ready: Boolean(item.visualSource),
});

function state(version, accepted, snapshots) {
  const panes = accepted ? snapshots.slice(0, 2) : [null, null];
  const group = version === 'after' && accepted ? snapshots : [];
  return {
    compareMode: accepted,
    comparisonReady: panes.every(item => item?.ready),
    groupCount: group.length,
    panes,
    group,
    ...(version === 'after' && { showingGroup: group.length > 2 }),
  };
}

function compare(version, fixture) {
  const targetMap = new Map(fixture.entries.map((entry, index) =>
    [fixture.duplicateInjection ? index : key(entry), entry]));
  const selected = [...targetMap.values()].filter(item => item.photoId && item.representationId).map(project);
  const readyOnly = selected.filter(item => item.ready);
  const includeWaiting = version === 'after' ? { status: 'observed', snapshots: selected }
    : { status: 'unsupported' };
  const selectedPhotoCount = targetMap.size;
  const pre = { selectedPhotoCount, readyOnly, includeWaiting };
  const seen = new Set();
  const unique = selected.filter(item => {
    const token = key(item);
    if (seen.has(token)) return false;
    seen.add(token);
    return true;
  });
  const eligibleOld = selectedPhotoCount === 2 && readyOnly.length === 2 && key(readyOnly[0]) !== key(readyOnly[1]);
  const eligibleNew = selectedPhotoCount >= 2 && unique.length >= 2;
  const eligible = version === 'before' ? eligibleOld : eligibleNew;
  const accepted = !fixture.arena && eligible;
  const post = state(version, accepted, version === 'before' ? readyOnly : unique);
  const repeat = fixture.repeat ? { accepted: false, post } : null;

  let refresh = null;
  if (fixture.previewAnswers) {
    if (version === 'before') {
      refresh = { status: 'unsupported' };
    } else {
      const lookups = post.group.filter(item => !item.ready).map(item => [...identity(item), 0, 0]);
      const updated = post.group.map(item => {
        if (item.ready) return item;
        const { answer } = fixture.previewAnswers.find(reply =>
          reply.ask[0] === item.photoId && reply.ask[1] === item.representationId) ?? {};
        return answer?.visualSource && key(answer) === key(item) ? project(answer) : item;
      });
      refresh = { status: 'observed', lookups, post: state(version, accepted, updated) };
    }
  }
  return { id: fixture.id, pre, accepted, post, repeat, refresh };
}

const challengedFixtures = [
  'single-ready', 'waiting-pair', 'ready-pair', 'ready-pair-plus-waiting', 'arena-guard',
];

function challengeRows(evidence) {
  return versions.flatMap(version => challengedFixtures.map(id => {
    const fixture = evidence.fixtures.find(input => input.id === id);
    const record = evidence.captures[version].records.find(row => row.id === id);
    const waitingIdentities = fixture.entries.filter(item => !item.visualSource).map(identity);
    const { compareMode, comparisonReady, groupCount } = record.post;
    return {
      id: 'shadow/' + version + '/' + id,
      scope: revisions[version] + '/comparison-admission',
      prefix: '载入选择 ' + fixture.entries.map(item => identity(item).join('/')).join(', ')
        + (fixture.arena ? ' 并进入 culling arena' : ''),
      coarse: record.pre.readyOnly,
      facets: { selectedPhotoCount: record.pre.selectedPhotoCount, waitingIdentities, arenaActive: Boolean(fixture.arena) },
      continuation: 'compareSelectedPhotos()',
      status: record.accepted ? 'observed' : 'rejected',
      answer: { entered: compareMode, comparisonReady, groupCount },
      post: record.post,
    };
  }));
}

export function challenges(evidence) {
  verify(evidence);
  return challengeRows(evidence);
}

export function verify(evidence) {
  assert.equal(evidence.format, 'sbs.shadow-comparison/1');
  assert.deepEqual(evidence.revisions, revisions);
  assert.deepEqual(evidence.fixtures, fixtures);
  assert.match(evidence.toolchain.qt, /^6\.[0-9]+\.[0-9]+$/);
  assert.match(evidence.toolchain.compiler, /(?:clang|GCC|g\+\+|c\+\+)/i);
  for (const version of versions) {
    const captured = evidence.captures[version];
    assert.deepEqual(captured.originals,
      Object.fromEntries(paths.map((path, index) => ['apps/desktop/' + path, hashes[version][index]])));
    assert.equal(captured.projection.compareSelectedPhotos, entryHashes[version]);
    assert.match(captured.projection.scaffold, /^[0-9a-f]{64}$/);
    assert.deepEqual(captured.sourceTest, { path: 'apps/desktop/' + paths[3], result: 'passed' });
    assert.deepEqual(captured.records, fixtures.map(fixture => compare(version, fixture)));
  }
  const rows = challengeRows(evidence);
  const challenge = (version, id) => rows.find(row => row.id === 'shadow/' + version + '/' + id);
  for (const version of versions) {
    const single = challenge(version, 'single-ready');
    const waiting = challenge(version, 'waiting-pair');
    assert.deepEqual(single.coarse, waiting.coarse);
    assert.equal(single.continuation, waiting.continuation);
    assert.deepEqual(challenge(version, 'ready-pair').coarse, challenge(version, 'ready-pair-plus-waiting').coarse);
  }
  assert.deepEqual(challenge('before', 'single-ready').answer, challenge('before', 'waiting-pair').answer);
  const pending = challenge('after', 'waiting-pair');
  assert.deepEqual(pending.answer, { entered: true, comparisonReady: false, groupCount: 2 });
  const refreshed = evidence.captures.after.records.find(row => row.id === 'waiting-pair').refresh;
  assert.equal(refreshed.post.comparisonReady, true);
  return {
    summary: '新版按身份保留等待预览的成员，允许比较先入场。双窗就绪仍要求两个窗格都有可用预览。',
    fixtures: fixtures.length,
    nativeEntries: 2 * fixtures.length,
    sourceTests: versions.length,
    oldAccepted: evidence.captures.before.records.filter(row => row.accepted).length,
    newAccepted: evidence.captures.after.records.filter(row => row.accepted).length,
    waitingCounterexample: { coarse: pending.coarse, outputs: [challenge('after', 'single-ready').answer, pending.answer] },
    refreshResults: evidence.captures.after.records.filter(row => row.refresh)
      .map(row => ({ id: row.id, comparisonReady: row.refresh.post.comparisonReady })),
    unknown: spec.unknown,
  };
}
