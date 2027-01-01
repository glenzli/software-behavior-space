import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isDeepStrictEqual } from 'node:util';
import { compiler, sha256 } from '../../retry/storybook/source.mjs';
import { extract, modelFor, readSource, run, versions } from './adapter.mjs';
import { fixture } from './fixtures.mjs';

const found = (result, id) => result.cases.find(row => row.id === id);
const facts = (result, id) => found(result, id).predicted.facts;

test('the source lens distinguishes content equality from enumeration order', async () => {
  const versionsExtracted = [];
  for (const version of versions) versionsExtracted.push(await extract(version));
  const [old, next, current] = versionsExtracted;
  assert(versionsExtracted.every(item => item.cases.length === 30 && item.cases.every(row => row.predicted)));
  assert.deepEqual(versionsExtracted.map(item => item.ir.comparator.strategy), ['serialization', 'recursive-json', 'recursive-json']);
  assert.equal(next.sources[0].sha256, current.sources[0].sha256);
  assert.deepEqual(next.cases, current.cases);
  for (const id of ['rewound-keys-after', 'rewound-nested-keys-after']) {
    assert.equal(facts(old, id).redoValue, 'none');
    assert.equal(facts(next, id).redoValue, 'future');
    assert.deepEqual(found(old, id).predicted.events, ['clone-notice']);
    assert.deepEqual(found(next, id).predicted.events, ['clone-notice']);
    assert.notEqual(found(old, id).deps.compareClosure, found(next, id).deps.compareClosure);
  }
  for (const version of versionsExtracted) {
    assert.equal(facts(version, 'rewound-metadata-before').redoValue, 'future');
    assert.equal(facts(version, 'rewound-edit-before').redoValue, 'none');
  }
});

function altered(version, modify) {
  const { repo, source } = readSource(version);
  const text = modify(source.text);
  assert.notEqual(text, source.text);
  return modelFor(compiler(repo), { ...source, text, sha256: sha256(text) }, version);
}

test('moving the slice after a captured clone changes the failure residue', () => {
  const slice = 'this.entries = this.entries.slice(0, this.index + 1);';
  const append = 'this.entries.push(this.clone(value));';
  const control = altered(versions[1], text => text.replace(slice + '\n    ' + append,
    'const copied = this.clone(value);\n    ' + slice + '\n    this.entries.push(copied);'));
  assert.equal(facts(control, 'rewound-edit-before').redoValue, 'future');
  assert.equal(facts(control, 'rewound-edit-before').canRedoAfterPush, true);
  assert.equal(facts(control, 'rewound-edit-ok').currentValue, 'edited');
});

test('all ninety cases obey the independent immediate-redo condition', async () => {
  const strip = ({ project_name, last_modified, ...content }) => content;
  const actual = [];
  for (const [index, revision] of versions.entries()) {
    const { cases } = await extract(revision);
    actual.push(cases.map(row => {
      const { history, draft, rewind } = fixture(row.input);
      const current = strip(history[rewind ? 1 : 2]), next = strip(draft);
      const equivalent = index === 0 ? JSON.stringify(current) === JSON.stringify(next) : isDeepStrictEqual(current, next);
      const { beforeCanRedo, canRedoAfterPush } = row.predicted.facts;
      assert.equal(beforeCanRedo, rewind);
      assert.equal(canRedoAfterPush, rewind && equivalent, '源模型违反独立有限验收条件 ' + row.id);
      return { id: row.id, rewind, equivalent, canRedoAfterPush };
    }));
  }
  assert.equal(actual.flat().length, 90);
  const differences = actual[0].filter((row, i) => {
    const next = actual[1][i];
    assert.equal(row.id, next.id);
    const changed = row.canRedoAfterPush !== next.canRedoAfterPush;
    assert.equal(changed, row.rewind && row.equivalent !== next.equivalent);
    return changed;
  });
  assert.equal(differences.length, 6);
});

test('new calls and unknown recursive helper trees do not produce predictions', () => {
  const unknown = altered(versions[1], text => text.replace('this.entries.push(this.clone(value));',
    'unregisteredCall();\n    this.entries.push(this.clone(value));'));
  const helper = altered(versions[1], text => text.replace('left.length === right.length', 'left.length !== right.length'));
  for (const result of [unknown, helper]) {
    assert.equal(result.ir.supported, false);
    assert(result.cases.every(row => row.predicted === null && row.deps.source === result.sources[0].sha256));
  }
});

test('a mechanically derived projection cannot certify an unbuilt prefix', () => {
  const changed = altered(versions[0], text => text.replaceAll('project_name: undefined', 'global_script: undefined'));
  assert.deepEqual(changed.ir.comparator.ignoresTopLevel, ['global_script', 'last_modified']);
  assert(changed.cases.every(row => row.predicted === null && /前缀/.test(row.reason)));
});

test('empty and invalid requests stop before native execution', async () => {
  assert.deepEqual(await run('unused', []), []);
  await assert.rejects(run(versions[0], ['not-a-registered-input']), /登记候选/);
  await assert.rejects(run(versions[0], ['tip-same-ok', 'tip-same-ok']), /重复/);
});
