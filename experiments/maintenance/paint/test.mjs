import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { models, policyFacts, verify } from './adapter.mjs';
import { publicationFacts, paths } from './source.mjs';

const sealed = () => JSON.parse(readFileSync(new URL('./evidence.json', import.meta.url), 'utf8'));

test('replays the controlled observations and the fixed publication policy pair', () => {
  const evidence = sealed();
  const result = verify(evidence);
  assert.equal(result.scripts, 71);
  assert.equal(result.guardChecks, 25);
  assert.deepEqual(result.witness.earliestWriteBefore, [true, false]);
  assert.deepEqual(result.witness.earliestWriteLatest, [true, true]);
  assert.equal(result.publishedAfterFailedFirstWrite, true);
  assert.deepEqual(policyFacts(evidence).map(({ seen, truth }) => [seen.ok, truth]), [
    [false, false], [false, true], [true, true],
  ]);
  const [first, , , native, last, , , unknown] = models(evidence);
  assert.equal(first.facts.checksSnapshot.expr, true);
  assert.equal(last.facts.checksSnapshot.expr, false);
  assert.equal(unknown.facts.mayEnterWrite.expr, null);
  assert.equal(native.files[paths.recovery], last.files[paths.recovery]);
});

test('rejects changes to a real fact expression, source line, and method effect', () => {
  for (const corrupt of [
    real => { real.facts.requiresActive.expr = false; },
    real => { real.facts.requiresActive.line++; },
    real => { real.effects['ProjectRecovery.persist'].line++; },
  ]) {
    const evidence = sealed();
    corrupt(evidence.versions[0]);
    assert.throws(() => verify(evidence), /AST 与来源摘要/);
  }
  const wrongParent = sealed();
  wrongParent.ancestor[0].reverse();
  assert.throws(() => verify(wrongParent), /AST 与来源摘要/);
});

test('rejects falsified native readback and a forged TS clear', () => {
  const fake = sealed();
  fake.publication.targets[1].rows[2].present = false;
  assert.throws(() => verify(fake));
  const fakeClear = sealed();
  fakeClear.bridge[2].run.steps[2].events.push(['clearRequested', 'fixture-A-v0']);
  assert.throws(() => verify(fakeClear));
});

test('Rust anchors compose execution order independently of function definition order', () => {
  const publish = [
    '    fn publish(&self, root: &Path, directory: &Path) {',
    '        file.persist(root.join(HEAD))?;',
    '        sync_directory(root)?;',
    '    }',
  ];
  const commit = [
    '    pub fn commit(self, legacy: &Path) {',
    '        let index_bytes = self.index.publish(&self.root, &self.directory)?;',
    '        if remove_file(legacy)? {',
    '        }',
    '    }',
  ];
  const ordered = publicationFacts([...publish, ...commit].join('\n'));
  const reordered = publicationFacts([...commit, ...publish].join('\n'));
  assert.equal(ordered.headBeforeLegacyCleanup.expr, true);
  assert.equal(reordered.headBeforeLegacyCleanup.expr, true);
  assert.notEqual(ordered.headBeforeLegacyCleanup.line, reordered.headBeforeLegacyCleanup.line);
  [commit[1], commit[2]] = [commit[2], commit[1]];
  assert.equal(publicationFacts([...publish, ...commit].join('\n')).headBeforeLegacyCleanup.expr, false);
});
