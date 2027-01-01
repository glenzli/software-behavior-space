import assert from 'node:assert/strict';
import { canonicalJSON, jsonDigest } from '../../../src/transfer/challenge.mjs';
import { conforms, evaluate, pack, unpack } from '../typescript/evaluate.mjs';

const same = (left, right) => canonicalJSON(left) === canonicalJSON(right);
const scalars = new Set(['string', 'number', 'boolean']);
const byIndex = (left, right) => left.index - right.index;

function family(params) {
  if (params.length !== 1) return null;
  const domain = params[0].domain.filter(([tag]) => tag !== 'undefined');
  const types = new Set(domain.map(([tag, literal]) => tag === 'literal' ? typeof literal : tag));
  const [type] = types;
  return types.size === 1 && scalars.has(type) ? type : null;
}

function literal(node) {
  if (node[0] === 'literal' && scalars.has(typeof node[1])) return node[1];
  if (node[0] === 'unary' && node[1] === '-' && node[2][0] === 'literal'
      && typeof node[2][1] === 'number') return -node[2][1];
  return undefined;
}

function parameterChain(node, aliases, type) {
  if (node[0] === 'local') return aliases.get(node[1]) ?? null;
  if (node[0] === 'method' && node[2] === 'trim' && node[3].length === 0 && type === 'string') {
    const previous = parameterChain(node[1], aliases, type);
    return previous ? [...previous, ['trim']] : null;
  }
  if (node[0] === 'binary' && node[1] === '||') {
    const previous = parameterChain(node[2], aliases, type);
    const fallback = literal(node[3]);
    return previous && typeof fallback === type ? [...previous, ['or-default', pack(fallback)]] : null;
  }
  return null;
}

export function normalize(value, chain) {
  return chain.reduce((current, op) => {
    if (op[0] === 'or-default') return current || unpack(op[1]);
    assert.deepEqual(op, ['trim']);
    assert.equal(typeof current, 'string');
    return current.trim();
  }, value);
}

function equalGuard(statement, aliases, type) {
  const [tag, condition, body, otherwise] = statement;
  if (tag !== 'if' || condition[0] !== 'binary' || condition[1] !== '===') return null;
  const [, , left, right] = condition;
  const pairs = [[left, right], [right, left]];
  for (const [key, constant] of pairs) {
    const value = literal(constant);
    if (typeof value !== type) continue;
    const chain = parameterChain(key, aliases, type);
    if (!chain) continue;
    const atom = pack(value === 0 ? 0 : value);
    const immediateReturn = body[0] === 'return' || (body[0] === 'block'
      && body[1].length === 1 && body[1][0][0] === 'return');
    return { key: canonicalJSON([chain, atom]), normalizedBy: chain, literal: atom,
      insertionEligible: otherwise === null && immediateReturn, statement: jsonDigest(statement) };
  }
  return null;
}

function scan(entry, name) {
  const root = entry.units[name];
  const type = family(root.params);
  if (!type) return { type: null };
  const aliases = new Map([[root.params[0].name, []]]);
  const guards = [];
  const refused = {};
  const reject = (reason) => { refused[reason] = (refused[reason] ?? 0) + 1; };
  for (const [index, statement] of root.body.entries()) {
    const [kind, child] = statement;
    if (kind === 'locals') {
      for (const [name, expression] of child) aliases.set(name, parameterChain(expression, aliases, type));
    } else if (kind === 'if') {
      const match = equalGuard(statement, aliases, type);
      if (match) guards.push({ ...match, index });
      else reject('nonliteral-or-unverified-top-level-guard');
    }
  }
  return { type, guards, refused, root };
}

function unmatched(left, right) {
  const remaining = new Map();
  for (const { key } of right) remaining.set(key, (remaining.get(key) ?? 0) + 1);
  return left.filter(({ key }) => {
    const count = remaining.get(key) ?? 0;
    if (!count) return true;
    remaining.set(key, count - 1);
    return false;
  });
}

function closureShape(entry, name) {
  const root = entry.units[name];
  const { body, ...head } = root;
  const helpers = Object.fromEntries(Object.entries(entry.units).filter(([unit]) => unit !== name));
  return { head: jsonDigest(head), helpers: jsonDigest(helpers), body: body.map(jsonDigest) };
}

function insertion(before, after, name, added, removed) {
  const onlyAdd = added.length && !removed.length;
  const onlyRemove = removed.length && !added.length;
  if (!onlyAdd && !onlyRemove) return null;
  const delta = onlyAdd ? added : removed;
  if (!delta.every((guard) => guard.insertionEligible && same(guard.normalizedBy, delta[0].normalizedBy))) return null;
  const sides = { before: closureShape(before, name), after: closureShape(after, name) };
  const long = onlyAdd ? sides.after : sides.before;
  const short = onlyAdd ? sides.before : sides.after;
  const dropped = new Set(delta.map(({ index }) => index));
  if (long.head !== short.head || long.helpers !== short.helpers
      || !same(long.body.filter((_, idx) => !dropped.has(idx)), short.body)) return null;
  return { form: onlyAdd ? 'guard-insertion' : 'guard-deletion', ...sides,
    guards: [...delta].sort(byIndex).map(({ index, statement, literal, normalizedBy }) =>
      ({ index, statement, literal, normalizedBy })) };
}

export function guardDifference(before, after, name) {
  const old = scan(before, name);
  const next = scan(after, name);
  if (!old.type || old.type !== next.type) return { refused: 'requires-one-parameter-of-the-same-scalar-family' };
  const added = unmatched(next.guards, old.guards).map((guard) => ({ ...guard, side: 'target' }));
  const removed = unmatched(old.guards, next.guards).map((guard) => ({ ...guard, side: 'base' }));
  return { family: old.type, added, removed,
    beforeGuards: old.guards.length, afterGuards: next.guards.length,
    refusedGuards: { base: old.refused, target: next.refused },
    certificate: insertion(before, after, name, added, removed) };
}

function stopWithFalse(statement) {
  const [kind, a, b, c] = statement;
  if (kind === 'return') return ['return', ['literal', false]];
  if (kind === 'block') return ['block', a.map(stopWithFalse)];
  if (kind === 'if') return ['if', a, stopWithFalse(b), c ? stopWithFalse(c) : null];
  return statement;
}

export function reachesMatch(entry, name, guard, input) {
  const root = entry.units[name];
  const statements = root.body.map((statement, index) => index === guard.index
    ? ['return', statement[1]] : stopWithFalse(statement));
  const definition = { ...entry.units, [name]: { ...root, body: statements } };
  return evaluate(definition, name, input).predicted.return.value === true;
}

function observations(before, after, name, input) {
  const first = evaluate(before.units, name, input);
  const second = evaluate(after.units, name, input);
  return {
    before: first.predicted, after: second.predicted,
    changed: !same(first.predicted, second.predicted),
    trace: { before: jsonDigest(first.path), after: jsonDigest(second.path) },
  };
}

function sharedInput(pair, input) {
  return conforms(input, pair.before.params) && conforms(input, pair.after.params);
}

function minimal(guard, pair, type) {
  const key = unpack(guard.literal);
  const restricted = [pair.before.params[0], pair.after.params[0]].find(({ domain }) =>
    !domain.some(([tag]) => tag === type));
  const values = restricted ? restricted.domain.filter(([tag]) => tag === 'literal').map(([, value]) => value)
    : type === 'string' ? ['', ' ', key] : [type === 'number' ? 0 : false, key];
  const size = (value) => String(value).length;
  values.sort((a, b) => size(a) - size(b) || (String(a) < String(b) ? -1 : Number(String(a) > String(b))));
  for (const value of values) {
    const input = { args: [pack(value)] };
    if (typeof value === type && sharedInput(pair, input) && normalize(value, guard.normalizedBy) === key) return input;
  }
  return null;
}

function covers(entry, name, guard, input) {
  if (!conforms(input, entry.params)) return false;
  try {
    return reachesMatch(entry, name, guard, input);
  } catch {
    return false;
  }
}

function representative(certificate, type, oldSeeds, pair, name) {
  if (!certificate) return null;
  const options = type === 'string' ? ['', ...Array.from({ length: 95 }, (_, index) => String.fromCharCode(32 + index))]
    : type === 'boolean' ? [false, true] : [0, 1, -1, 2, -2];
  const chain = certificate.guards[0].normalizedBy;
  const excluded = certificate.guards.map(({ literal }) => unpack(literal));
  for (const value of options) {
    const input = { args: [pack(value)] };
    if (excluded.includes(normalize(value, chain)) || oldSeeds.some((seed) => same(seed, input))
        || !conforms(input, pair.before.params) || !conforms(input, pair.after.params)) continue;
    try {
      const predicted = observations(pair.before, pair.after, name, input);
      return { input, predicted, role: 'nonmatching-control' };
    } catch {
      // This value lacks an observation in the frozen subset. Try the next fixed representative.
    }
  }
  return null;
}

export function deriveFrontier(pair, name, oldSeeds) {
  const delta = guardDifference(pair.before, pair.after, name);
  if (delta.refused) return { ...delta, guards: [], frontier: [] };
  const guards = [];
  const frontier = [];
  for (const guard of [...delta.added, ...delta.removed]) {
    const owner = guard.side === 'target' ? pair.after : pair.before;
    const input = minimal(guard, pair, delta.family);
    if (!input) {
      guards.push({ ...guard, verdict: 'normalization-has-no-certified-minimal-preimage' });
      continue;
    }
    if (!conforms(input, pair.before.params) || !conforms(input, pair.after.params)) {
      guards.push({ ...guard, verdict: 'literal-outside-shared-type-domain' });
      continue;
    }
    try {
      if (oldSeeds.some((seed) => covers(owner, name, guard, seed))) {
        guards.push({ ...guard, verdict: 'already-covered-by-old-seeds' });
        continue;
      }
      if (!reachesMatch(owner, name, guard, input)) {
        guards.push({ ...guard, verdict: 'minimal-input-does-not-reach-guard' });
        continue;
      }
      const predicted = observations(pair.before, pair.after, name, input);
      const verdict = oldSeeds.some((seed) => same(seed, input)) ? 'raw-seed-already-present' : 'uncovered-match';
      guards.push({ ...guard, verdict });
      if (verdict === 'uncovered-match' && !frontier.some((probe) => same(probe.input, input))) {
        frontier.push({ input, predicted, role: 'matching-frontier', guard: { side: guard.side, index: guard.index } });
      }
    } catch {
      guards.push({ ...guard, verdict: 'static-observation-unavailable' });
    }
  }
  const outside = frontier.length ? representative(delta.certificate, delta.family, oldSeeds, pair, name) : null;
  assert(!outside?.predicted.changed, 'nonmatching closed-insertion certificate contradicted by the model');
  return { ...delta, guards, frontier, outside };
}

export function verifyInsertion(certificate) {
  const { form, before, after, guards } = certificate;
  assert(['guard-insertion', 'guard-deletion'].includes(form));
  assert.equal(before.head, after.head);
  assert.equal(before.helpers, after.helpers);
  const long = form === 'guard-insertion' ? after : before;
  const short = form === 'guard-insertion' ? before : after;
  const dropped = new Set();
  assert(guards.length > 0);
  for (const guard of guards) {
    assert(Number.isSafeInteger(guard.index) && guard.index >= 0 && guard.index < long.body.length);
    assert(!dropped.has(guard.index) && long.body[guard.index] === guard.statement);
    assert(same(guard.normalizedBy, guards[0].normalizedBy));
    const type = typeof unpack(guard.literal);
    assert(guard.normalizedBy.every((op) => (same(op, ['trim']) && type === 'string')
      || (op[0] === 'or-default' && op.length === 2 && typeof unpack(op[1]) === type)));
    dropped.add(guard.index);
  }
  assert.deepEqual(long.body.filter((_, index) => !dropped.has(index)), short.body);
  return true;
}
