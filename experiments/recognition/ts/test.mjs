import assert from 'node:assert/strict';
import test from 'node:test';
import { loadTypeScript } from './index.mjs';
import { scan } from './scan.mjs';

const { ts } = loadTypeScript();
function only(source) {
  const sites = scan(ts, 'control.ts', source);
  assert.equal(sites.length, 1);
  return sites[0];
}
const keyAndStore = 'const store = new Set<string>();';
const qualified = site => [site.guard, site.receiver, site.operand, site.gap, site.release];

test('a direct negated branch and an early throw bind the same operands', () => {
  const first = only('function use(entry) { const m = new Map(); if (!m.has(entry.id)) m.set(entry.id, 4); }');
  assert.deepEqual(qualified(first), ['absent', 'same', 'same', 'clear', 'none']);
  assert.deepEqual(first.fields, ['entry.id']);
  assert.equal(first.owner, 'use');
  const second = only('function use(id) {' + keyAndStore
    + 'const alias = id; if (store.has(alias)) throw Error(); store.add(id); }');
  assert.deepEqual(qualified(second), ['absent', 'same', 'same', 'clear', 'none']);
  assert.deepEqual(second.fields, ['id']);
  assert.equal(only(keyAndStore + 'if (store.has("x")) store.add("x");').guard, 'present');
});

test('distinct strings, separate stores, and same-spelling inner bindings are not matches', () => {
  assert.equal(only(keyAndStore + 'if (!store.has("left")) store.add("right");').operand, 'different');
  assert.equal(only(keyAndStore + 'if (!store.has("x")) { const store = new Set(); store.add("x"); }').receiver, 'different');
  const shadow = only(keyAndStore + 'function use(a, b) { const key = a.id; if (!store.has(key)) { const key = b.id; store.add(key); } }');
  assert.equal(shadow.operand, 'unknown');
  const alias = only(keyAndStore + 'const alias = store; if (!store.has("x")) alias.add("x");');
  assert.equal(alias.receiver, 'same');
  assert.equal(only('function use(store) { if (!store.has("x")) store.add("x"); }').receiver, 'unknown');
  const replaced = only('const record = { seen: new Set() }; const alias = record; alias.seen = other();'
    + 'if (!record.seen.has("x")) record.seen.add("x");');
  assert.equal(replaced.receiver, 'unknown');
});

test('suspension, unknown call evaluation, and explicit alias assignment block a clear gap', () => {
  const suspended = only(keyAndStore + 'async function use(k) { if (store.has(k)) return; await work(); store.add(k); try {} finally { store.delete(k); } }');
  assert.equal(suspended.gap, 'suspend');
  assert.equal(suspended.release, 'unknown');
  const rightCondition = only(keyAndStore + 'if (!store.has("x") && inspect()) store.add("x");');
  assert.equal(rightCondition.guard, 'absent');
  assert.equal(rightCondition.gap, 'opaque');
  assert.equal(only(keyAndStore + 'if (!store.has("x")) store.add(resolveKey());').gap, 'opaque');
  const explicit = only(keyAndStore + 'function use(entry) { if (!store.has(entry.id)) { entry.id = "new"; store.add(entry.id); } }');
  assert.deepEqual(qualified(explicit).slice(1, 4), ['unknown', 'unknown', 'opaque']);
  const oldSample = only(keyAndStore + 'function use(entry) { const sample = entry.id; entry.id = "new"; if (!store.has(sample)) store.add(entry.id); }');
  assert.equal(oldSample.operand, 'unknown');
});

test('helper dependencies are re-extracted with fixed callers and complex helpers stay unknown', () => {
  const caller = keyAndStore + 'function use(item) { const key = compose(item); if (store.has(key)) return; store.add(key); }';
  const old = only('function compose(v) { return JSON.stringify([v.page.id]); }' + caller);
  const changed = only('function compose(v) { return JSON.stringify([v.page.id, v.region?.id]); }' + caller);
  const opaque = only('function compose(v) { report(v); return JSON.stringify([v.page.id, v.region?.id]); }' + caller);
  assert.deepEqual(old.fields, ['item.page.id']);
  assert.deepEqual(changed.fields, ['item.page.id', 'item.region?.id']);
  assert.equal(changed.encoding, 'json-tuple');
  assert(changed.keyDependencies.some(dependency => dependency.role === 'tuple-helper'));
  assert.equal(opaque.fields, null);
  assert.equal(opaque.operand, 'same');
});

test('helper name shadowing and shadowed globals cannot qualify a tuple or constructor', () => {
  const shadow = only('function compose(v) { return JSON.stringify([v.page]); }' + keyAndStore
    + 'function use(item) { const compose = value => unknown(value); const k = compose(item); if (!store.has(k)) store.add(k); }');
  assert.equal(shadow.fields, null);
  assert.equal(shadow.operand, 'same');
  const json = only('const JSON = { stringify: x => x }; function compose(v) { return JSON.stringify([v.page]); }'
    + keyAndStore + 'function use(item) { const k = compose(item); if (!store.has(k)) store.add(k); }');
  assert.equal(json.fields, null);
  const ctor = only('function use(Set, item) { const local = new Set(); if (!local.has(item)) local.add(item); }');
  assert.equal(ctor.receiver, 'unknown');
});

test('optional and unresolved tests count without an inferred write', () => {
  const sites = scan(ts, 'controls.ts', keyAndStore
    + 'if (!store?.has("a")) store.add("a"); const ok = !store.has("b"); if (!store.has("c") || ok) store.add("c");');
  assert.equal(sites.length, 3);
  assert(sites.every(site => site.guard === 'unknown' && site.write === null));
});

test('cleanup is attached only through the supported finally and Promise chain shapes', () => {
  const prefix = keyAndStore + 'async function use(k) { if (store.has(k)) return; store.add(k); ';
  assert.equal(only(prefix + 'try { await task(); } finally { store.delete(k); } }').release, 'finally');
  assert.equal(only(prefix + 'try { await task(); } finally { store.delete("other"); } }').release, 'unknown');
  assert.equal(only(prefix + 'log(); try { await task(); } finally { store.delete(k); } }').release, 'unknown');
  assert.equal(only(prefix + 'try { store.clear(); await task(); } finally { store.delete(k); } }').release, 'unknown');
  const promise = only(prefix + 'void work().then(() => 1).finally(() => store.delete(k)); }');
  assert.equal(promise.release, 'promise-finally');
  assert.equal(only(prefix + 'void work().finally(() => store.delete(k)); }').release, 'unknown');
  assert.equal(only(prefix + 'if (needsCleanup) store.delete(k); }').release, 'unknown');
  assert.equal(only(keyAndStore + 'if (!store.has("x")) store.add("x"); store.clear();').release, 'unknown');
});

test('registration and try entry have distinct source locations with separate blockers', () => {
  const site = only([
    keyAndStore,
    'async function use(k) {',
    '  if (store.has(k)) return;',
    '  prepare();',
    '  store.add(k);',
    '  const deferred = () => workLater();',
    '  register(deferred);',
    '  await waiting;',
    '  try { work(); } finally {',
    '    store.delete(k);',
    '    noteCleaned();',
    '  }',
    '}',
  ].join('\n'));
  assert.deepEqual(site.blockers, [{ line: 4, column: 3, kind: 'call' }]);
  assert.deepEqual(site.protection, {
    writeAt: { line: 5, column: 3 },
    tryAt: { line: 9, column: 3 },
    statements: [6, 7, 8].map(line => ({ line, column: 3 })),
    gap: 'suspend',
    blockers: [{ line: 7, column: 3, kind: 'call' }, { line: 8, column: 3, kind: 'suspension' }],
    finallyFirstDelete: { at: { line: 10, column: 5 }, receiver: 'same', operand: 'same', candidate: true },
  });
  assert.equal(site.release, 'unknown');
});

test('the next direct try is a lexical boundary and establishes no new release guarantee', () => {
  const prefix = keyAndStore + 'function use(k) { if (store.has(k)) return; store.add(k); ';
  const adjacent = only(prefix + 'try { work(); } finally { store.delete(k); } }');
  assert.deepEqual(adjacent.protection.statements, []);
  assert.equal(adjacent.protection.gap, 'clear');
  assert.equal(adjacent.release, 'finally');
  const bypass = only(prefix + 'if (skip) return; try { work(); } finally { store.delete(k); } }');
  assert.equal(bypass.protection.gap, 'opaque');
  assert.deepEqual(bypass.protection.blockers.map(item => item.kind), ['unresolved-control-flow']);
  assert.equal(bypass.release, 'unknown');
  const nested = only(prefix + 'if (check) { try { work(); } finally { store.delete(k); } } }');
  assert.equal(nested.protection, undefined);
  const wrong = only(prefix + 'try { work(); } finally { store.delete("other"); } }');
  assert.equal(wrong.protection.finallyFirstDelete.candidate, false);
  assert.equal(wrong.release, 'unknown');
});

test('a get-or-create collection needs a locally closed Map value flow', () => {
  const initial = 'function use(id, entry) { const outer = new Map(); ';
  const body = 'const inner = outer.get(id) ?? new Map(); if (!inner.has(entry.id)) inner.set(entry.id, entry); outer.set(id, inner); }';
  assert.equal(only(initial + body).testStorage.mode, 'local-map-get-or-fresh');
  assert.equal(only(initial + 'expose(outer);' + body).receiver, 'unknown');
});
