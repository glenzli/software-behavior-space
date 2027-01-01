import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { captureNative } from './capture.mjs';
import { fixtures } from './fixtures.mjs';

export const spec = {
  id: 'storybook',
  repo: 'storybook-co-editor',
  language: 'Rust',
  before: 'a727e1289e886d6b09d2d1368a101c156bff1986',
  after: '9e3353d39418f1577248dfe74d986099ebd4e16f',
  question: '最近项目可以按文件实体合并状态吗，哪些操作仍然依赖存储路径的原始拼写？',
  observe: ['返回和落盘的最近项目列表', '解析和文件锁入口的顺序', '其他设置字段'],
  actions: ['remember', 'forget'],
  unknown: [
    'Tauri 命令的输入拒绝、时间默认值与异步调度',
    '真实离线卷、访问提示和耗时',
    '运行中路径重绑、多进程故障与崩溃恢复',
  ],
};

const versions = ['before', 'after'];
const revisions = { before: spec.before, after: spec.after };
const sources = [
  'app/src-tauri/src/recent_projects.rs',
  'app/src-tauri/src/app_instance.rs',
  'app/src-tauri/src/instance_lock.rs',
  'app/src-tauri/src/storyboard_jobs.rs',
  'app/src-tauri/Cargo.lock',
];
const originalHashes = {
  before: '373bc5197edf05819cb4647b747e21322b8af6b25af6ebd1d397132379e021c7',
  after: '4089ce72ac7526179a2a59008288f93711faf69cfd30fec3b9128b2249fbe3e6',
};
const sourceTests = [
  'after::tests::concurrent_recent_updates_preserve_other_books_and_settings',
  'after::tests::remembers_an_opened_alias_without_resolving_other_recent_paths',
  'before::tests::concurrent_recent_updates_preserve_other_books_and_settings',
  'instance_lock::tests::lease_conflicts_and_releases_without_removing_the_inode',
  'instance_lock::tests::lock_refuses_a_symlink',
];

export async function capture(options) {
  return { format: 'sbs.storybook/1', revisions, ...await captureNative(spec, options) };
}

function replay(version, fixture) {
  let projects = fixture.initial.recentProjects;
  return fixture.actions.map((action, step) => {
    const trace = [];
    const resolve = path => {
      trace.push({ kind: 'resolve', path });
      return fixture.aliases[path] ?? path;
    };
    const resolved = action.op === 'remember' ? resolve(action.path) : action.path;
    trace.push({ kind: 'lock', path: 'settings.json.lock' });
    if (version === 'before') {
      projects = projects.filter(({ path }) => path !== resolved && resolve(path) !== resolve(resolved));
    } else {
      projects = projects.filter(({ path }) => path !== action.path && path !== resolved);
    }
    if (action.op === 'remember') {
      const { name, lastOpened } = action;
      projects = [{ path: resolved, name, lastOpened }, ...projects].slice(0, 10);
    }
    return {
      fixture: fixture.id,
      step,
      trace,
      returned: projects,
      persisted: { ...fixture.initial, recentProjects: projects },
    };
  });
}

function challengeRows(evidence) {
  return versions.flatMap(version => ['book-history', 'alias-history'].map(fixtureId => {
    const fixture = evidence.fixtures.find(input => input.id === fixtureId);
    const [{ path }] = fixture.initial.recentProjects;
    const [action] = fixture.actions;
    const record = evidence.records[version].find(entry => entry.fixture === fixtureId && entry.step === 0);
    return {
      id: 'storybook/' + version + '/' + fixtureId,
      scope: revisions[version] + '/recent-projects/returned-paths',
      prefix: '载入仅含 ' + path + ' 的合成历史',
      coarse: [fixture.aliases[path] ?? path],
      facets: { storedPath: path },
      continuation: action.op + '(' + action.path + ')',
      answer: record.returned.map(project => project.path),
    };
  }));
}

export function challenges(evidence) {
  verify(evidence);
  return challengeRows(evidence);
}

const isHash = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

export function verify(evidence) {
  assert.equal(evidence.format, 'sbs.storybook/1');
  assert.deepEqual(evidence.revisions, revisions);
  assert.deepEqual(evidence.fixtures, fixtures);
  assert.deepEqual(evidence.nativeTests, sourceTests);
  assert.deepEqual(evidence.command,
    ['cargo', 'test', '--lib', '--offline', '-j', '1', '--', '--nocapture', '--test-threads=1']);
  assert.match(evidence.toolchain.rustc, /^rustc [0-9]/);
  assert.ok(['darwin', 'linux'].includes(evidence.toolchain.platform));
  assert.ok(isHash(evidence.cargoLock));
  assert.deepEqual(Object.keys(evidence.projection).sort(),
    ['after.rs', 'app_instance.rs', 'before.rs', 'instance_lock.rs', 'lib.rs', 'storyboard_jobs.rs']);
  assert.ok(Object.values(evidence.projection).every(isHash));
  for (const version of versions) {
    const originals = evidence.originals[version];
    assert.deepEqual(Object.keys(originals).sort(), [...sources].sort());
    assert.ok(Object.values(originals).every(isHash));
    assert.equal(originals[sources[0]], originalHashes[version]);
    assert.deepEqual(evidence.records[version], fixtures.flatMap(fixture => replay(version, fixture)));
  }
  for (const path of sources.slice(1)) {
    assert.equal(evidence.originals.before[path], evidence.originals.after[path]);
  }
  const [beforeTarget, beforeAlias, afterTarget, afterAlias] = challengeRows(evidence);
  assert.deepEqual(beforeTarget.answer, []);
  assert.deepEqual(beforeAlias.answer, beforeTarget.answer);
  assert.deepEqual(afterTarget.coarse, afterAlias.coarse);
  assert.equal(afterTarget.scope, afterAlias.scope);
  assert.equal(afterTarget.continuation, afterAlias.continuation);
  assert.deepEqual(afterTarget.answer, []);
  assert.deepEqual(afterAlias.answer, ['alias.scproj']);
  const { before, after } = evidence.records;
  const diverging = before.flatMap((record, index) =>
    isDeepStrictEqual(record.returned, after[index].returned)
      ? [] : [{ fixture: record.fixture, step: record.step }]);
  const resolveCalls = Object.fromEntries(versions.map(version => [
    version, evidence.records[version].flatMap(record => record.trace)
      .filter(event => event.kind === 'resolve').length,
  ]));
  return {
    summary: '新版 remember 只解析本次打开的路径，forget 按原始字符串匹配。同一文件的两种历史拼写在共同 forget 下可区分。',
    fixtures: fixtures.length,
    nativeTransitions: before.length + after.length,
    nativeSourceTests: sourceTests.length,
    resolveCalls,
    diverging,
    quotientCounterexample: { coarse: afterTarget.coarse, continuation: afterTarget.continuation,
      outputs: [afterTarget.answer, afterAlias.answer] },
    unknown: spec.unknown,
  };
}
