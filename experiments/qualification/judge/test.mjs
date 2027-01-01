import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { runNative } from './index.mjs';

const path = process.env.SBS_QUALIFICATION_TYPESCRIPT;
const ts = path ? createRequire(import.meta.url)(path) : null;
const requiresTs = { skip: !ts && 'set SBS_QUALIFICATION_TYPESCRIPT for the synthetic TS fixtures' };
const page = 'app/src/project/pageSettings.ts';
const story = 'app/src/project/storyboard.ts';

// These are synthetic fragments. Only their declaration names match the API.
const settings = `import {isStoryPlaceholder} from './storyboard';
const BLANK_PAGE_PREFIX = 'spacer:';
export function isStoryDraftPlaceholder(uri: string, section: string): boolean {
  return isStoryPlaceholder(uri) || (section === 'preface' && uri.startsWith(BLANK_PAGE_PREFIX));
}
export function canRepaginatePlaceholder(uri: string, section: string, sealed: boolean): boolean {
  return !sealed && section !== 'appendix' && isStoryDraftPlaceholder(uri, section);
}
export function unrelated(value: string): string { return value + '-decorative'; }
`;

function storyboard(method, prefix) {
  return `import {isProjectRecord} from './history';
const PLACEHOLDER_PREFIX = ${JSON.stringify(prefix)};
export function isStoryPlaceholder(text: string): boolean {
  return text.${method}(PLACEHOLDER_PREFIX);
}
export function unused(draft: unknown): boolean { return isProjectRecord(draft); }
`;
}

const synthetic = { [page]: settings, [story]: storyboard('startsWith', 'slot|') };
const row = (id, ...args) => ({ id, args });

test('the public API rejects typed or shaped input before requesting a compiler', () => {
  assert.throws(() => runNative(null, synthetic, [row('x', 'slot|m', 'index', 'false')]), /string, string, boolean/);
  assert.throws(() => runNative(null, { ...synthetic, ['third.ts']: 'const x = 1;' }, []), /源码字段/);
  const injected = { ...synthetic };
  Object.defineProperty(injected, story, { get() { throw Error('getter should never run'); } });
  assert.throws(() => runNative(null, injected, []), /源码字段/);
});

test('original synthetic functions execute in module order and count only entry calls', requiresTs, () => {
  const result = runNative(ts, synthetic, [row('a', 'slot|p', 'index', false), row('b', 'spacer:p', 'preface', false),
    row('c', 'slot|p', 'index', true), row('d', 'slot|p', 'appendix', false), row('e', 'desk', 'index', false)]);
  assert.deepEqual(result.observations, [true, true, false, false, false].map((value, i) => ({ id: 'abcde'[i], value })));
  assert.equal(result.calls, 5);
  assert(Number.isFinite(result.setupMs) && result.setupMs >= 0);
  assert(Number.isFinite(result.callMs) && result.callMs >= 0);
  assert.deepEqual(result.slices[0].bindings.map(binding => binding.name),
    ['./storyboard:isStoryPlaceholder', 'BLANK_PAGE_PREFIX', 'isStoryDraftPlaceholder', 'canRepaginatePlaceholder']);
  assert.deepEqual(result.slices[1].bindings.map(binding => binding.name), ['PLACEHOLDER_PREFIX', 'isStoryPlaceholder']);
  assert(result.slices.every(slice => /^[a-f0-9]{64}$/.test(slice.sourceSha256) && /^[a-f0-9]{64}$/.test(slice.sliceSha256)));
});

test('a synthetic endsWith body executes without the optional blank-page declaration', requiresTs, () => {
  const modules = {
    [page]: `import {isStoryPlaceholder} from './storyboard';
      export function isStoryDraftPlaceholder(uri: string, section: string): boolean {
        return section === 'index' && isStoryPlaceholder(uri);
      }
      export function canRepaginatePlaceholder(uri: string, section: string, sealed: boolean): boolean {
        return sealed || isStoryDraftPlaceholder(uri, section);
      }`,
    [story]: storyboard('endsWith', '|slot'),
  };
  const result = runNative(ts, modules, [row('at-end', 'desk|slot', 'index', false), row('at-front', '|slot-desk', 'index', false)]);
  assert.deepEqual(result.observations, [{ id: 'at-end', value: true }, { id: 'at-front', value: false }]);
  assert(!result.slices[0].bindings.some(binding => binding.name === 'BLANK_PAGE_PREFIX'));
});

test('unrelated declarations change only the full-source fingerprint', requiresTs, () => {
  const initial = runNative(ts, synthetic, []);
  const other = runNative(ts, { ...synthetic, [page]: settings + '\nexport const ANOTHER_DECORATION = 42;' }, []);
  assert.deepEqual(initial.observations, []);
  assert.equal(initial.calls, 0);
  assert.equal(initial.slices[0].sliceSha256, other.slices[0].sliceSha256);
  assert.notEqual(initial.slices[0].sourceSha256, other.slices[0].sourceSha256);
});

test('the judge refuses missing dependencies, ambient names and module setup effects', requiresTs, () => {
  const offModule = settings.replace("'./storyboard'", "'./missing'");
  assert.throws(() => runNative(ts, { ...synthetic, [page]: offModule }, []), /批准的依赖闭包/);
  const ambient = settings.replace('return !sealed', "return uri.startsWith(AMBIENT_MARK) && !sealed");
  assert.throws(() => runNative(ts, { ...synthetic, [page]: ambient }, []), /闭包之外的名称 AMBIENT_MARK/);
  const effect = settings + '\nconst INITIALIZED = unrelated("s");';
  assert.throws(() => runNative(ts, { ...synthetic, [page]: effect }, []), /顶层初始化作用/);
});

test('an untyped runtime result cannot enter the boolean observations', requiresTs, () => {
  const change = settings.replace("return !sealed && section !== 'appendix' && isStoryDraftPlaceholder(uri, section);", 'return 7;');
  assert.throws(() => runNative(ts, { ...synthetic, [page]: change }, [row('numeric', 'opaque', 'index', false)]),
    /未返回布尔值/);
});
