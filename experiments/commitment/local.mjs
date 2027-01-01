// Separate controlled continuation from the second preparation onwards.
// Use a fixed assignment as the synthetic batch. No DOM or application services.
import assert from 'node:assert/strict';
import { Script, createContext } from 'node:vm';
import { sha256 } from '../recognition/judge/slices.mjs';
import { loadTypeScript } from '../recognition/ts/index.mjs';
import { pin } from './boundary.mjs';

const injections = ['none', 'guard', 'clone', 'dispatch'];
const setup = String.raw`
async function reproduce(injection) {
  const useCallback = cb => cb;
  const active = { current: { workspaceId: 'w', state: { image: 'old', last_modified: 'r0', trashed_images: [] } } };
  const initial = active.current.state;
  const transferringArtwork = { current: null };
  const nextProjectRevision = () => 'r1';
  const normalizeArtworkTrash = state => state.trashed_images;
  const getArtworkTrashAfterChange = () => [];
  const getProjectLanguageTags = () => ['en'];
  const parseLocalStudioActions = a => a;
  const applyStudioBatch = (state, language, [action]) => ({
    state: { ...state, image: action.filename }, illustrations: [],
  });
  let dirty = false, published = false, attempts = 0, remaining = injection;
  function fail(point) {
    if (remaining !== point) return;
    remaining = 'none';
    throw new Error('STALE_PROJECT_STATE');
  }
  const setProjectState = state => { fail('dispatch'); published = state === active.current.state; };
  const setIsDirty = value => { dirty = value; };
  const refreshHistoryAvailability = () => {};
  const history = { current: new ProjectHistory(value => {
    if (value !== initial) fail('clone');
    return JSON.parse(JSON.stringify(value));
  }, 50, sameProjectContent) };
  history.current.reset(initial);
`;
const host = String.raw`
  const host = { workspaceId: 'w', assets: { workspaceId: 'w' }, language: 'en',
    getProjectSnapshot, updateProjectState };
  const latest = { current: host };
`;
const body = String.raw`
  const live = { apply };
  const readTarget = () => ({ context: { workspaceId: 'w', lastModified:
    remaining === 'guard' ? 'old-revision' : active.current.state.last_modified } });
  const trace = [];
  await withPreparedArtwork(() => live, readTarget, (target, fresh) => {
    attempts++;
    if (attempts > 2) throw new Error('unexpected third attempt');
    if (remaining === 'guard') remaining = 'none';
    try {
      target.apply([{ filename: 'new' }], fresh.context.lastModified);
      trace.push('return');
    } catch (error) {
      trace.push(error.message);
      throw error;
    }
  }, 'latest');
  return { injection, trace, active: active.current.state.image === 'new', undo: history.current.canUndo,
    published, dirty, consumed: remaining === 'none' };
}
reproduce(injection).then(JSON.stringify)
`;

export async function localProbe(bytes, spans) {
  const source = pin('book2');
  assert.equal(sha256(bytes), source.sourceSHA);
  const part = (file, key) => {
    const text = spans[file][key];
    assert.equal(sha256(text), source.files[file].spans[key][2]);
    return text;
  };
  const prepare = bytes.toString('utf8').split('\n').slice(524, 551).join('\n');
  assert.equal(sha256(prepare), 'ebddc64d31c9c39d9553cbe27962aeffe7524b4a785931239b411c796c086ba2');
  const { ts } = loadTypeScript();
  const rendered = ts.transpileModule([
    part('history', 'history').replace(/^export /gm, ''), prepare, setup, part('bridge', 'guard'),
    part('project', 'snapshot'), part('project', 'update'), host, part('bridge', 'apply'), body,
  ].join('\n'), { fileName: 'isolated-continuation.ts', reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
  assert(!rendered.diagnostics?.some(d => d.category === ts.DiagnosticCategory.Error), 'LOCAL_TRANSPILATION');
  const script = new Script(rendered.outputText);
  const rows = [];
  for (const injection of injections) {
    const vm = createContext({ injection }, { codeGeneration: { strings: false, wasm: false } });
    rows.push(JSON.parse(await script.runInContext(vm, { timeout: 1000 })));
  }
  return rows;
}

export function verifyLocal(rows) {
  assert.deepEqual(rows, injections.map(injection => ({
    injection, trace: injection === 'none' ? ['return'] : ['STALE_PROJECT_STATE', 'return'],
    active: true, undo: injection !== 'clone', published: ['none', 'guard'].includes(injection),
    dirty: ['none', 'guard'].includes(injection), consumed: true,
  })), 'LOCAL_EFFECT_DRIFT');
}
