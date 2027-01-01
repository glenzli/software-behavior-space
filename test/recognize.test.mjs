import assert from 'node:assert/strict';
import test from 'node:test';
import { check, qualify } from '../src/recognize/index.mjs';
import { neighbors } from '../src/recognize/neighbors.mjs';

const contract = {
  format: 'sbs.claim-scope/1',
  environment: { episode: 'single-store', inputs: 'immutable-data', keys: 'exact', isolation: 'no-outside-writers' },
  domain: [
    { path: 'row.left', type: 'string' }, { path: 'row.right?.id', type: 'optional-string' },
    { path: 'row.extra', type: 'string' },
  ],
  views: [
    { id: 'left', fields: ['row.left'] },
    { id: 'extra', fields: ['row.extra'] },
    { id: 'all', fields: ['row.left', 'row.right?.id', 'row.extra'] },
  ],
};

function record(overrides = {}) {
  return {
    id: 'sample', repo: 'synthetic', revision: '1'.repeat(40), file: 'module/input.ts', sha256: 'a'.repeat(64),
    context: { compiler: 'test', assumptions: ['plain-data'] },
    sites: [{ line: 12, guard: 'absent', test: { store: 'readAlias', key: 'left' },
      write: { line: 15, store: 'writeAlias', key: 'right', op: 'add' },
      receiver: 'same', operand: 'same', gap: 'clear', release: 'none',
      fields: ['row.left', 'row.right?.id'], encoding: 'json-tuple', ...overrides }],
  };
}

const site = (overrides, request = contract) => qualify(record(overrides), request).sites[0];

test('qualification needs an absence branch, an actual same-store/key write and a safe gap', () => {
  const row = site();
  assert.equal(row.verdict, 'QUALIFIED');
  assert(row.premises.every(p => p.status === 'established'));
  assert.equal(site({ guard: 'present' }).verdict, 'BLOCKED');
  for (const field of ['receiver', 'operand']) {
    const result = site({ [field]: 'different' });
    assert.equal(result.verdict, 'BLOCKED');
    assert(result.premises.some(p => p.status === 'contradicted' && p.at.line === 15));
    assert(result.views.every(view => view.observationImpliesKey.verdict === 'UNKNOWN'));
  }
  for (const edit of [{ guard: 'assert-absent' }, { guard: 'unknown' }, { write: null }, { gap: 'opaque' }, { gap: 'suspend' }]) {
    const result = site(edit);
    assert.equal(result.verdict, 'UNKNOWN');
    assert.equal(result.claims.whileHeld.verdict, 'UNKNOWN');
    assert.equal(result.identityDigest, null);
  }
});

test('identity directions carry all missing coordinates and one concrete same-view witness', () => {
  const [left, extra, all] = site().views;
  assert.equal(left.keyImpliesObservation.verdict, 'PROVED');
  assert.deepEqual(left.keyImpliesObservation.missing, []);
  assert.deepEqual(left.observationImpliesKey.missing, ['row.right?.id']);
  assert.deepEqual(left.observationImpliesKey.witness, { field: 'row.right?.id',
    left: { 'row.left': 'a', 'row.right?.id': null, 'row.extra': 'a' },
    right: { 'row.left': 'a', 'row.right?.id': 'b', 'row.extra': 'a' } });
  assert.deepEqual(extra.observationImpliesKey.missing, ['row.left', 'row.right?.id']);
  assert.deepEqual(extra.keyImpliesObservation.missing, ['row.extra']);
  assert.equal(all.observationImpliesKey.verdict, 'PROVED');
  assert.equal(all.keyImpliesObservation.verdict, 'COUNTEREXAMPLE');
  for (const unsupported of [{ encoding: 'display-text' }, { fields: ['other.value'] }, { fields: ['row.left', 'row.left'] },
    { keyParts: [{ path: 'row.left' }, { value: '' }] }]) {
    const result = site(unsupported);
    assert.equal(result.verdict, 'QUALIFIED');
    assert.equal(result.views[0].observationImpliesKey.verdict, 'UNKNOWN');
  }
});

test('local holding, lexical cleanup and effect or progress obligations have separate scopes', () => {
  const none = site().claims;
  const lexical = site({ release: 'finally' }).claims;
  const promise = site({ release: 'promise-finally' }).claims;
  assert.equal(none.cleanup.verdict, 'UNKNOWN');
  assert.equal(none.isolatedRetention.verdict, 'PROVED');
  assert.equal(lexical.cleanup.verdict, 'PROVED');
  assert.equal(promise.cleanup.verdict, 'PROVED');
  assert.notEqual(lexical.cleanup.scope, promise.cleanup.scope);
  for (const claims of [none, lexical, promise, site({ release: 'unknown' }).claims]) {
    for (const obligation of ['externalEffects', 'progress', 'permanentUniqueness']) {
      assert.equal(claims[obligation].verdict, 'UNKNOWN');
    }
  }
  assert.equal(site({ gap: 'opaque', release: 'finally' }).claims.cleanup.verdict, 'UNKNOWN');
});

test('full certificates rebind source and context while formula digests track their actual premises', () => {
  const old = record(), original = qualify(old, contract);
  assert.equal(check(old, contract, JSON.parse(JSON.stringify(original))), true);
  const renamed = record({ line: 500, test: { store: 'renamed', key: 'key' } });
  renamed.id = 'new';
  renamed.revision = '2'.repeat(40);
  renamed.context.compiler = 'different-frontend';
  const fresh = qualify(renamed, contract);
  assert.notEqual(fresh.recordDigest, original.recordDigest);
  assert.equal(fresh.sites[0].localDigest, original.sites[0].localDigest);
  assert.equal(fresh.sites[0].identityDigest, original.sites[0].identityDigest);
  const direct = site({ fields: ['row.left'], encoding: 'direct' });
  const tuple = site({ fields: ['row.left'], encoding: 'json-tuple' });
  assert.equal(direct.localDigest, tuple.localDigest);
  assert.notEqual(direct.identityDigest, tuple.identityDigest);
  assert.notEqual(site({ release: 'finally' }).localDigest, original.sites[0].localDigest);
  const narrower = { ...contract, views: [contract.views[0]] };
  assert.notEqual(site(undefined, narrower).identityDigest, original.sites[0].identityDigest);
  assert.throws(() => check(renamed, contract, original));
  const tampered = structuredClone(original);
  tampered.sites[0].views[0].observationImpliesKey.witness.right['row.right?.id'] = null;
  assert.throws(() => check(old, contract, tampered));
});

test('an undeclared or approximate domain cannot certify independent exact identity', () => {
  for (const invalid of [
    { ...contract, environment: { ...contract.environment, keys: 'approximate' } },
    { ...contract, domain: [...contract.domain, { path: 'row.right.id', type: 'string' }] },
    { ...contract, domain: [...contract.domain, { path: 'row.left.item', type: 'string' }] },
    { ...contract, views: [{ id: 'invalid', fields: ['row.missing'] }] },
    { ...contract, correlation: ['row.left', 'row.right?.id'] },
  ]) assert.throws(() => qualify(record(), invalid));
});

test('finite two-value cube cross-checks every pair of field projections by registration', () => {
  const axes = ['row.a', 'row.b', 'row.c'];
  const cube = Array.from({ length: 8 }, (_, bits) => Object.fromEntries(
    axes.map((name, i) => [name, bits & (1 << i) ? 'b' : 'a'])));
  const projections = Array.from({ length: 7 }, (_, i) => axes.filter((_, bit) => (i + 1) & (1 << bit)));
  const project = (row, fields) => JSON.stringify(fields.map(name => row[name]));
  function register(store, key) {
    if (store.has(key)) return false;
    store.add(key);
    return true;
  }
  function secondAllowed(keyFor, first, second) {
    const store = new Set();
    assert.equal(register(store, keyFor(first)), true);
    return register(store, keyFor(second));
  }
  const counts = { both: 0, observationOnly: 0, keyOnly: 0, neither: 0 };
  let pairs = 0;
  for (const keys of projections) {
    for (const fields of projections) {
      const keyFor = row => project(row, keys);
      const viewFor = row => 'observed:' + project(row, fields.toReversed());
      let observationImpliesKey = true, keyImpliesObservation = true;
      for (const first of cube) {
        for (const second of cube) {
          const keyAllows = secondAllowed(keyFor, first, second);
          const viewAllows = secondAllowed(viewFor, first, second);
          if (!viewAllows && keyAllows) observationImpliesKey = false;
          if (!keyAllows && viewAllows) keyImpliesObservation = false;
          pairs++;
        }
      }
      const request = { ...contract, domain: axes.map(path => ({ path, type: 'string' })), views: [{ id: 'view', fields }] };
      const [proof] = site({ fields: keys }, request).views;
      for (const [direction, holds, antecedent, consequent] of [
        ['observationImpliesKey', observationImpliesKey, viewFor, keyFor],
        ['keyImpliesObservation', keyImpliesObservation, keyFor, viewFor],
      ]) {
        const result = proof[direction];
        assert.equal(result.verdict, holds ? 'PROVED' : 'COUNTEREXAMPLE', `${keys} / ${fields} / ${direction}`);
        if (holds) {
          assert.equal(result.witness, null);
        } else {
          const { left, right } = result.witness;
          for (const point of [left, right]) assert(cube.some(row => axes.every(name => row[name] === point[name])));
          assert.equal(secondAllowed(antecedent, left, right), false);
          assert.equal(secondAllowed(consequent, left, right), true);
        }
      }
      if (observationImpliesKey && keyImpliesObservation) {
        counts.both++;
        const rename = new Map(cube.map(row => [keyFor(row), viewFor(row)]));
        assert.equal(rename.size, new Set(rename.values()).size);
        assert(cube.every(row => rename.get(keyFor(row)) === viewFor(row)));
        for (const first of cube) {
          for (const second of cube) {
            const keyStore = new Set(), viewStore = new Set();
            const retained = keyFor(first) === keyFor(second) ? [] : [second];
            for (const [operation, row, expected] of [[register, first], [register, second],
              [release, first, retained], [register, second], [release, second]]) {
              assert.equal(operation(keyStore, keyFor(row)), operation(viewStore, viewFor(row)));
              assert.deepEqual(new Set([...keyStore].map(key => rename.get(key))), viewStore);
              if (expected !== undefined) {
                assert.deepEqual(keyStore, new Set(expected.map(keyFor)));
                assert.deepEqual(viewStore, new Set(expected.map(viewFor)));
              }
            }
          }
        }
      } else if (observationImpliesKey) counts.observationOnly++;
      else if (keyImpliesObservation) counts.keyOnly++;
      else counts.neither++;
    }
  }
  assert.equal(pairs, 49 * 64);
  assert.deepEqual(counts, { both: 7, observationOnly: 12, keyOnly: 12, neither: 18 });

  function release(store, key) { return store.delete(key); }
  const first = cube[0], second = cube[2];
  assert.equal(project(first, [axes[0]]), project(second, [axes[0]]));
  const keyFor = row => project(row, axes.slice(0, 2));
  assert.deepEqual([secondAllowed(keyFor, first, first), secondAllowed(keyFor, second, first)], [false, true]);
  assert.deepEqual([first, second].map(row => release(new Set([keyFor(row)]), keyFor(first))), [true, false]);
});

test('neighborhood aligns lexical origins and exposes unqualified writers with their separate evidence', () => {
  const source = record();
  const origin = { family: 'set', mode: 'react-ref', origin: { line: 2, column: 15 },
    binding: { line: 2, column: 4 }, import: { line: 1, column: 10 }, outer: null };
  const alias = { ...origin, binding: { line: 26, column: 3 } };
  const namesake = { ...origin, origin: { line: 2, column: 30 } };
  const helper = [{ role: 'tuple-helper', line: 3, column: 1 }];
  const otherHelper = [{ role: 'tuple-helper', line: 4, column: 1 }];
  const base = source.sites[0];
  const start = { ...base, column: 7, write: { ...base.write, column: 5 },
    testStorage: origin, writeStorage: origin, keyDependencies: helper, writeKey: { keyDependencies: helper } };
  const at = (line, data) => ({ ...start, line, write: { ...start.write, line: line + 1, column: 5 }, ...data });
  const protection = { kind: 'unknown', at: { line: 24, column: 7 } };
  source.sites = [start,
    at(20, { gap: 'opaque', testStorage: alias, writeStorage: alias, reason: 'intervening-evaluation',
      blockers: [{ line: 20, column: 14, kind: 'call' }], protection,
      release: 'unknown', releaseAt: { line: 24, column: 7 }, writeKey: { keyDependencies: helper } }),
    at(30, { testStorage: namesake, writeStorage: namesake }),
    at(40, { testStorage: namesake, writeStorage: origin, receiver: 'different', writeKey: { keyDependencies: otherHelper } }),
    at(50, { testStorage: null, writeStorage: null }),
  ];
  const certificate = qualify(source, contract);
  const result = neighbors(source, certificate);
  assert.deepEqual(result.map(row => row.line), [12, 20, 30, 40, 50]);
  assert(result.every(row => row.global === 'UNKNOWN'));
  const [first] = result;
  assert.deepEqual(first.checks.map(row => [row.line, row.sameKeyHelper]), [[20, 'same']]);
  assert.deepEqual(first.registrations.map(row => [row.check.line, row.check.verdict, row.sameKeyHelper]),
    [[20, 'UNKNOWN', 'same'], [40, 'BLOCKED', 'different']]);
  assert.deepEqual(first.unqualifiedRegistrations, first.registrations);
  assert.deepEqual(first.registrations[0].release, { kind: 'unknown', at: { line: 24, column: 7 }, chain: null });
  assert.deepEqual(first.registrations[0].blockers, [{ line: 20, column: 14, kind: 'call' }]);
  assert.deepEqual(first.registrations[0].protection, protection);
  assert.deepEqual(result[1].registrations.map(row => row.check.line), [12, 40]);
  assert.deepEqual(result[1].unqualifiedRegistrations.map(row => row.check.line), [40]);
  assert.equal(result.at(-1).coverage, 'no-storage-origin');
  assert.deepEqual(result.at(-1).registrations, []);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
  assert.throws(() => neighbors({ ...source, revision: '2'.repeat(40) }, certificate), /来源绑定不同/);
});
