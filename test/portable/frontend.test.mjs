import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { qualify } from '../../src/feedback/typescript/frontend.mjs';

const root = process.env.SBS_REPO_ROOT ?? fileURLToPath(new URL('../../../', import.meta.url));
const file = 'app/src/components/studio/useIllustrationQueue.ts';
const fixtures = [
  { id: 'book0', revision: '4e02c4ba73f99f635909b29bf05b0863659f4d12',
    fields: ['pageId'], encoding: 'direct', lines: [427, 428, 430, 433], inventory: 6, helper: null },
  { id: 'book1', revision: '20acd8960ae4be26166aeda07c6f507dee2dc8bd',
    fields: ['pageId', 'regionId'], encoding: 'json-tuple', lines: [583, 584, 586, 589], inventory: 7, helper: 'targetKey' },
  { id: 'book2', revision: '9e3353d39418f1577248dfe74d986099ebd4e16f',
    fields: ['workspaceId', 'pageId', 'regionId'], encoding: 'json-tuple', lines: [918, 919, 921, 925],
    inventory: 18, helper: 'illustrationMutationKey' },
];
const gitEnv = { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1', GIT_OPTIONAL_LOCKS: '0',
  GIT_TERMINAL_PROMPT: '0' };

function gitSource(revision) {
  return execFileSync('git', ['--no-replace-objects', '-C', join(root, 'storybook-co-editor'),
    'show', revision + ':' + file], { env: gitEnv, maxBuffer: 200_000, timeout: 5000 });
}

const sources = fixtures.map(fixture => gitSource(fixture.revision));

test('the frontend requalifies three Git inputs with their own bindings and source anchors', () => {
  for (const [i, fixture] of fixtures.entries()) {
    const { ir, sourceReceipt, code, ts } = qualify(sources[i]);
    assert.equal(ts.version, '6.0.3');
    assert.equal(sourceReceipt.variant, fixture.id);
    assert.equal(sourceReceipt.origin.revision, fixture.revision);
    assert.deepEqual(ir.fields, fixture.fields);
    assert.equal(ir.encoding, fixture.encoding);
    assert.deepEqual(Object.values(ir.at).map(at => at.line), fixture.lines);
    assert(ir.at.guard.column > 0 && ir.at.guard.file === file);
    assert.deepEqual(ir.ops, [
      { op: 'has', onPresent: 'throw', tag: 'studio.alreadyQueued' },
      { op: 'add' },
      { op: 'await', capability: 'promoteStudioIllustration' },
      { op: 'delete', phase: 'finally' },
    ]);
    assert.equal(ir.sourceSHA, sourceReceipt.sourceSHA);
    assert.equal(jsonDigest(ir), sourceReceipt.irDigest);
    assert.deepEqual(sourceReceipt.coverage, { membershipCalls: fixture.inventory, admitted: 1, unhandled: fixture.inventory - 1 });
    assert.deepEqual(Object.keys(sourceReceipt.slices), ['promote', fixture.helper].filter(Boolean));
    assert.match(code.promote, /await promoteStudioIllustration\(/);
    assert.doesNotMatch(code.promote, /import.*from/);
    if (fixture.helper) assert.match(code[fixture.helper], /return JSON.stringify\(/);
  }
});

test('a terminal plain comment keeps the slice and rebinds the new input bytes', () => {
  const before = qualify(sources[2]);
  const extended = qualify(Buffer.concat([sources[2], Buffer.from('\n// SBS portability check 25.\n')]));
  assert.equal(extended.sourceReceipt.variant, 'book2');
  assert.equal(extended.sourceReceipt.origin.sha256, before.sourceReceipt.sourceSHA);
  assert.notEqual(extended.sourceReceipt.sourceSHA, before.sourceReceipt.sourceSHA);
  assert(extended.sourceReceipt.suffixBytes > 0);
  assert.deepEqual(extended.code, before.code);
  assert.deepEqual(extended.ir.at, before.ir.at);
  assert.deepEqual(extended.ir.ops, before.ir.ops);
  assert.notEqual(extended.sourceReceipt.irDigest, before.sourceReceipt.irDigest);
});

test('changes to the key helper, guard, or cleanup stay outside the source review', () => {
  const original = sources[2].toString('utf8');
  for (const [before, after] of [
    ['JSON.stringify([workspaceId, pageId, regionId])', 'JSON.stringify([workspaceId, regionId, pageId])'],
    ['if (promoting.current.has(key)) throw', 'if (!promoting.current.has(key)) throw'],
    ['promoting.current.delete(key);', 'promoting.current.clear();'],
  ]) {
    assert(original.includes(before));
    assert.throws(() => qualify(Buffer.from(original.replace(before, after))), { code: 'TS_UNREVIEWED_SOURCE' });
  }
});

test('executable additions, directive comments and invalid bytes fail closed', () => {
  for (const suffix of ['const unrelated = 0;\n', '// @ts-nocheck\n', '// ordinary\nlet extra;\n', '// ordinary\u2028let extra;\n']) {
    assert.throws(() => qualify(Buffer.concat([sources[0], Buffer.from(suffix)])), { code: 'TS_UNREVIEWED_SUFFIX' });
  }
  assert.throws(() => qualify(Buffer.concat([sources[0], Buffer.from([0xff])])), { code: 'TS_SOURCE_ENCODING' });
  assert.throws(() => qualify('source path'), { code: 'TS_SOURCE_BYTES' });
});
