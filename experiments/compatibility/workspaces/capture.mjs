import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const parent = process.env.SBS_REPO_ROOT ?? fileURLToPath(new URL('../../../../', import.meta.url));
assert(isAbsolute(parent), 'SBS_REPO_ROOT 必须是绝对路径');
const repo = join(parent, 'storybook-co-editor');
const gitEnv = { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0',
  GIT_TERMINAL_PROMPT: '0' };
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

const root = 'app/src/';
const native = 'app/src-tauri/src/';
const files = {
  route: root + 'App.tsx',
  editor: root + 'EditorScreen.tsx',
  sidebar: root + 'components/RightSidebar.tsx',
  header: root + 'components/EditorHeader.tsx',
  welcome: root + 'WelcomeScreen.tsx',
  dock: root + 'components/studio/StudioDock.tsx',
  panel: root + 'components/studio/IllustrationPanel.tsx',
  queue: root + 'components/studio/useIllustrationQueue.ts',
  bridge: root + 'storyboard/useStudioBridge.ts',
  project: root + 'ProjectContext.tsx',
  instance: root + 'project/instance.ts',
  child: native + 'app_instance.rs',
  manager: native + 'project_manager.rs',
  promotion: native + 'codex_image_edit.rs',
  storage: native + 'project_storage.rs',
};

const revisions = [
  { id: 'book1', revision: '20acd8960ae4be26166aeda07c6f507dee2dc8bd', spans: [
    ['editorRoute', 'route', 6, 16, '<EditorScreen />'],
    ['closeButton', 'header', 259, 261, 'onClick={closeProject}'],
    ['welcomeOpen', 'welcome', 71, 79, 'onClick={openProject}'],
    ['bridgeProps', 'editor', 325, 339, 'workspaceId: activeWorkspaceId'],
    ['mount', 'editor', 1305, 1334, 'workspaceId={activeWorkspaceId}'],
    ['sidebarWidth', 'sidebar', 139, 142, 'isRightOpen ? width : 0'],
    ['sidebarTab', 'sidebar', 208, 212, '{conversation}'],
    ['sessionKey', 'dock', 45, 47, 'key={props.workspaceId}'],
    ['liveProps', 'dock', 80, 82, 'live.current = props'],
    ['queueHook', 'dock', 94, 100, 'useIllustrationQueue('],
    ['manualButton', 'panel', 188, 191, 'queue.accept(job)'],
    ['jobWorkspace', 'queue', 78, 96, 'workspaceId: context.workspaceId'],
    ['key', 'queue', 108, 110, 'JSON.stringify([job.page.id, job.region?.id])'],
    ['workspaceGuard', 'queue', 133, 139, 'context.workspaceId !== job.workspaceId'],
    ['snapshotGuard', 'queue', 153, 163, 'project?.workspace_id !== context.workspaceId'],
    ['promotionContinue', 'queue', 290, 316, 'const { live, context } = await verify()'],
    ['localStore', 'queue', 318, 331, 'useRef(new Set<string>())'],
    ['enqueue', 'queue', 375, 389, 'captureJob(current.project, current.context'],
    ['projectedCommit', 'queue', 500, 515, 'illustrationTargetMatches(job, actual)'],
    ['drawingCancel', 'queue', 556, 561, "current?.phase !== 'drawing'"],
    ['unmount', 'queue', 569, 575, 'mounted.current = false'],
    ['promote', 'queue', 581, 591, 'promoting.current.delete(key)'],
    ['autoAdmission', 'queue', 606, 631, 'inflight.current) return'],
    ['autoPromote', 'queue', 638, 650, 'await promote(job, candidate, true)'],
    ['manualPromote', 'queue', 735, 750, 'await promote(job, candidate)'],
    ['workspaceCheck', 'bridge', 38, 46, 'snapshot.workspace_id !== host.workspaceId'],
    ['bridgeContext', 'bridge', 232, 237, 'host.workspaceId ?? undefined'],
    ['bridgeApply', 'bridge', 255, 263, 'expectedLastModified'],
    ['install', 'project', 79, 99, 'setActiveWorkspaceId(info?.workspace_id ?? null)'],
    ['prepare', 'project', 148, 159, 'await synchronize(workspaceId)'],
    ['nativeSwitchCall', 'project', 203, 237, "await invoke<ProjectInfo>('open_project'"],
    ['close', 'project', 286, 290, 'installProject(null, null)'],
    ['nativeOpen', 'manager', 61, 84, 'active_workspace'],
    ['nativeClose', 'manager', 117, 124, 'active_workspace.send_replace(None)'],
    ['nativePromote', 'promotion', 2562, 2579, 'get_workspace_dir_for_active'],
    ['nativeWorkspace', 'storage', 20, 27, 'require_workspace'],
  ] },
  { id: 'book2', revision: '9e3353d39418f1577248dfe74d986099ebd4e16f', spans: [
    ['editorRoute', 'route', 12, 24, 'key={assets.workspaceId}'],
    ['closeButton', 'header', 245, 248, 'onClick={closeProject}'],
    ['welcomeOpen', 'welcome', 78, 90, 'onClick={openProject}'],
    ['bridgeProps', 'editor', 455, 469, 'workspaceId: activeWorkspaceId'],
    ['mount', 'editor', 1440, 1487, 'workspaceId={activeWorkspaceId}'],
    ['sidebarWidth', 'sidebar', 143, 147, 'isRightOpen ? width : 0'],
    ['sidebarTab', 'sidebar', 214, 218, '{conversation(modeControlHost)}'],
    ['sessionKey', 'dock', 88, 90, 'key={props.workspaceId}'],
    ['liveProps', 'dock', 132, 134, 'live.current = props'],
    ['queueHook', 'dock', 184, 197, 'useIllustrationQueue('],
    ['switchBusy', 'dock', 351, 367, "job.status === 'applying'"],
    ['pageChat', 'dock', 1168, 1172, 'enqueue={queue.enqueue}'],
    ['manualButton', 'panel', 808, 813, 'await queue.accept(job)'],
    ['attemptButton', 'panel', 615, 618, 'queue.acceptRenderedAttempt'],
    ['workspaceGuard', 'queue', 205, 209, 'job.workspaceId !== context.workspaceId'],
    ['jobWorkspace', 'queue', 211, 236, 'workspaceId: context.workspaceId'],
    ['key', 'queue', 271, 273, 'JSON.stringify([workspaceId, pageId, regionId])'],
    ['snapshotGuard', 'queue', 342, 352, 'project?.workspace_id !== context.workspaceId'],
    ['preparedContinue', 'queue', 525, 551, 'const current = getProps()'],
    ['promotionContinue', 'queue', 553, 591, "'storyboard_promote'"],
    ['localStore', 'queue', 593, 611, 'useRef(new Set<string>())'],
    ['enqueue', 'queue', 662, 683, 'captureForTarget('],
    ['projectedCommit', 'queue', 810, 825, 'drawingTargetMatches(job, actual, outstanding)'],
    ['drawingCancel', 'queue', 875, 885, "current.phase !== 'drawing'"],
    ['unmount', 'queue', 893, 899, 'mounted.current = false'],
    ['promote', 'queue', 916, 927, 'promoting.current.delete(key)'],
    ['autoAdmission', 'queue', 996, 1019, 'active.some(job => job.pageId === item.page.id'],
    ['autoContinue', 'queue', 1034, 1045, 'drawingTargetMatches(job, snapshot, liveJobs.current)'],
    ['autoPromote', 'queue', 1158, 1173, 'await promote(job, candidate, true)'],
    ['manualPromote', 'queue', 1319, 1345, 'await promote(job, candidate, false'],
    ['attemptPromote', 'queue', 1347, 1372, 'await promote(job, adoption, false'],
    ['baselineStore', 'queue', 1414, 1426, 'illustrationMutationKey(displayed.workspaceId'],
    ['baselineHold', 'queue', 1456, 1484, 'promoting.current.delete(key)'],
    ['workspaceCheck', 'bridge', 42, 51, 'snapshot.workspace_id !== host.assets.workspaceId'],
    ['bridgeContext', 'bridge', 247, 252, 'host.workspaceId ?? undefined'],
    ['bridgeApply', 'bridge', 264, 273, 'expectedLastModified'],
    ['flushRegistration', 'project', 100, 114, 'registration?.workspaceId === active.current?.workspaceId'],
    ['install', 'project', 121, 141, 'setActiveWorkspaceId(info?.workspace_id ?? null)'],
    ['prepare', 'project', 245, 257, 'changingWorkspace.current || snapshot?.workspace_id !== workspaceId'],
    ['nativeSwitchCall', 'project', 307, 336, "await flushConversation('switch')"],
    ['openWindow', 'project', 364, 394, 'if (inEditor) await openStorybookWindow(path)'],
    ['openRecent', 'project', 407, 415, 'if (active.current) await openStorybookWindow(path)'],
    ['close', 'project', 460, 470, 'installProject(null, null)'],
    ['windowBridge', 'instance', 45, 47, "'open_storybook_window'"],
    ['nativeChild', 'child', 530, 546, '.spawn()'],
    ['nativeLease', 'child', 501, 521, '.ok_or("PROJECT_ALREADY_OPEN")'],
    ['nativeOpen', 'manager', 103, 130, 'Uuid::new_v4()'],
    ['nativeClose', 'manager', 228, 246, 'active_workspace.send_replace(None)'],
    ['nativePromote', 'promotion', 3859, 3876, 'get_workspace_dir_for_active'],
    ['nativeWorkspace', 'storage', 21, 28, 'require_workspace'],
  ] },
];

function git(...args) {
  return execFileSync('git', ['--no-replace-objects', '-C', repo, ...args], { env: gitEnv,
    timeout: 5000, maxBuffer: 1_000_000, stdio: ['ignore', 'pipe', 'pipe'] });
}

function readBlob(revision, file) {
  const listing = git('ls-tree', '-z', '--full-tree', revision, '--', file).toString('utf8');
  const entry = /^100(?:644|755) blob ([a-f0-9]{40})\t([^\0]+)\0$/.exec(listing);
  assert(entry && entry[2] === file, '固定源不是指定的普通 Git blob');
  const blob = entry[1], bytes = git('cat-file', 'blob', blob), text = bytes.toString('utf8');
  assert(Buffer.from(text, 'utf8').equals(bytes), '固定源不是 UTF-8');
  return { file, blob, sha256: sha(bytes), text };
}

function mentions(text) {
  const rows = [];
  for (const [index, line] of text.split('\n').entries()) {
    if (!/\bpromoting\b/.test(line)) continue;
    const use = /\bpromoting\s*=\s*useRef\(/.test(line) ? 'initializer'
      : /\bpromoting\.current\.(has|add|delete)\(/.exec(line)?.[1] ?? 'unclassified';
    rows.push([index + 1, use]);
  }
  return rows;
}

function captureVersion({ id, revision, spans }) {
  const units = new Map([...new Set(spans.map(([, name]) => name))].map(name => [name, readBlob(revision, files[name])]));
  const anchors = Object.fromEntries(spans.map(([name, unit, from, to, marker]) => {
    const text = units.get(unit).text;
    const lines = text.split('\n');
    assert(from > 0 && to < lines.length, '片段行号超出固定源');
    const snippet = lines.slice(from - 1, to).join('\n') + '\n';
    assert(snippet.includes(marker), '固定源码锚不匹配 ' + id + '/' + name);
    return [name, { source: unit, from, to, sha256: sha(snippet) }];
  }));
  const queue = units.get('queue').text;
  const lexical = { promotingMentions: mentions(queue), awaitedPromote: queue.split('\n').flatMap((line, i) =>
    /\bawait\s+promote\(/.test(line) ? [i + 1] : []) };
  const sources = Object.fromEntries([...units].map(([name, { file, blob, sha256 }]) => [name, { file, blob, sha256 }]));
  return { id, revision, sources, anchors, lexical };
}

const data = {
  format: 'sbs.compatibility.workspaces/1', repo: 'storybook-co-editor',
  scope: 'fixed production source; no lifecycle or application execution',
  revisions: revisions.map(captureVersion),
};
const result = { ...data, seal: sha(JSON.stringify(data)) };
const args = process.argv.slice(2);
assert(args.length === 0 || args.length === 1 && args[0] === '--check', '使用 capture.mjs 或 capture.mjs --check');
if (args.length) {
  assert.deepEqual(result, JSON.parse(readFileSync(new URL('./facts.json', import.meta.url), 'utf8')));
  console.log(JSON.stringify({ seal: result.seal, revisions: result.revisions.map(row => ({
    id: row.id, files: Object.keys(row.sources).length, anchors: Object.keys(row.anchors).length,
  })) }));
} else {
  console.log(JSON.stringify(result, null, 2));
}
