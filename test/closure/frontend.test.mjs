import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { extract } from '../../src/closure/frontend.mjs';

const root = process.env.SBS_REPO_ROOT ?? fileURLToPath(new URL('../../../', import.meta.url));
const file = 'app/src/components/studio/useIllustrationQueue.ts';
const versions = {
  book0: '4e02c4ba73f99f635909b29bf05b0863659f4d12',
  book1: '20acd8960ae4be26166aeda07c6f507dee2dc8bd',
  book2: '9e3353d39418f1577248dfe74d986099ebd4e16f',
};
const gitEnv = { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };
const sources = Object.fromEntries(Object.entries(versions).map(([id, sha]) => [id, execFileSync('git', [
  '--no-replace-objects', '-C', join(root, 'storybook-co-editor'), 'show', `${sha}:${file}`,
], { env: gitEnv, maxBuffer: 200_000, timeout: 5000 })]));
const digest = value => createHash('sha256').update(value).digest('hex');
const ops = ['key', 'has', 'busyTranslate', 'busyThrow', 'add', 'staleTranslate', 'invoke', 'await', 'delete'];

const beforeCurrent = ['and', ['read', 'mounted'], ['or', ['not', ['read', 'automatic']], ['read', 'enabled']]];
const next = ['and', ['and', beforeCurrent, ['or', ['not', ['read', 'hasCurrent']], ['call', 'current']]],
  ['not', ['read', 'invalidated']]];

function paths(expr, base = []) {
  const [op, first, second] = expr;
  switch (op) {
    case 'and':
    case 'or': return [base, ...paths(first, [...base, 1]), ...paths(second, [...base, 2])];
    case 'not': return [base, ...paths(first, [...base, 1])];
    default: return [base];
  }
}

function checkAnchors(source, references) {
  const text = source.toString('utf8');
  const lineStarts = [0, ...[...text.matchAll(/\n/g)].map(match => match.index + 1)];
  for (const at of references) {
    assert.equal(at.file, file);
    const from = lineStarts[at.line - 1] + at.column - 1;
    const to = lineStarts[at.endLine - 1] + at.endColumn - 1;
    assert(to > from);
    assert.equal(at.sha256, digest(text.slice(from, to)));
  }
}

test('recovers exact short-circuit trees, operation order, and source spans in both fixed revisions', () => {
  for (const [version, predicate, lines] of [
    ['book1', beforeCurrent, [582, 583, 583, 583, 584, 587, 586, 586, 589]],
    ['book2', next, [917, 918, 918, 918, 919, 923, 921, 921, 925]],
  ]) {
    const result = extract(sources[version]);
    assert.equal(result.format, 'sbs.closure-ir/1');
    assert.equal(result.version, version);
    assert.equal(result.sourceSHA, digest(sources[version]));
    assert.equal(result.sourceReceipt.origin.revision, versions[version]);
    assert.equal(result.sourceReceipt.syntaxOnly, true);
    assert(!Object.hasOwn(result.sourceReceipt, 'assumptions'));
    assert.deepEqual(result.ops, ops);
    assert.deepEqual(result.predicate, predicate);
    assert.deepEqual(ops.map(op => result.anchors[op].line), lines);
    assert.deepEqual(result.predicateAnchors.map(at => at.path), paths(predicate));
    checkAnchors(sources[version], [...Object.values(result.anchors), ...Object.values(result.bindingAnchors), ...result.predicateAnchors]);
    assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
  }
});

test('new leaves bind to the optional lexical function and matching-job reference', () => {
  const one = extract(sources.book1);
  const two = extract(sources.book2);
  assert(!Object.hasOwn(one.bindingAnchors, 'current'));
  assert(!Object.hasOwn(one.bindingAnchors, 'liveJobs'));
  assert.deepEqual(one.inputs, { reads: ['mounted', 'automatic', 'enabled'], calls: {}, lookup: null });
  assert.equal(two.bindingAnchors.current.line, 916);
  assert.equal(two.bindingAnchors.liveJobs.line, 598);
  assert.deepEqual(two.inputs.calls, { current: { whenPresent: true, canThrow: true } });
  assert.equal(two.inputs.lookup.uniqueMatch, true);
  assert.equal(two.inputs.lookup.missingMeansFalse, true);
});

test('ordinary terminal comments preserve the predicate while rebinding raw source identity', () => {
  const original = extract(sources.book2);
  const supplied = Buffer.concat([sources.book2, Buffer.from('\n// Closure frontend source requalification.\n')]);
  const extended = extract(supplied);
  assert.equal(extended.sourceSHA, digest(supplied));
  assert.notEqual(extended.sourceSHA, original.sourceSHA);
  assert.equal(extended.sourceReceipt.origin.sha256, original.sourceSHA);
  assert.deepEqual(extended.predicate, original.predicate);
  assert.deepEqual(extended.predicateAnchors, original.predicateAnchors);
});

test('rejects the earlier cut, lexical substitutions, cleanup drift, and executable suffixes', () => {
  assert.throws(() => extract(sources.book0), { code: 'CLOSURE_UNREVIEWED_VERSION' });
  const original = sources.book2.toString('utf8');
  for (const [from, to] of [
    ['!isCurrent || isCurrent()', '!isCurrent || getProps()'],
    ['item => item.id === job.id)?.transferInvalidated', 'item => item.id === item.id)?.transferInvalidated'],
    [", t('studio.staleImage'));\n    } finally {", ", t('studio.alreadyQueued'));\n    } finally {"],
    ['promoting.current.delete(key);', 'promoting.current.clear();'],
  ]) {
    assert(original.includes(from));
    assert.throws(() => extract(Buffer.from(original.replace(from, to))), { code: 'TS_UNREVIEWED_SOURCE' });
  }
  assert.throws(() => extract(Buffer.concat([sources.book2, Buffer.from('\nlet injected = true;\n')])),
    { code: 'TS_UNREVIEWED_SUFFIX' });
});
