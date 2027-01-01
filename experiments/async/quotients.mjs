import assert from 'node:assert/strict';
import { quotient, reachable, sameBehavior } from '../../src/contracts/quotient.mjs';
import { postcondition, sufficient } from '../../src/contracts/conditions.mjs';
import { decide, assignments } from '../../src/contracts/decision.mjs';
import { design } from './contract.mjs';
import { read, evidence, get } from './archive.mjs';
import { records } from './mixed.mjs';
import { certify, prediction } from './check-law.mjs';

const open = (row) => Object.hasOwn(row.edges, '!');
const publication = ([busy, results, query]) => (busy || results !== !!query ? '?' : query || '.');
export function view(machine, scope) {
  const { rows } = machine;
  if (machine.missing.length) throw Error('partial machine');
  const atomic = scope === 'transaction';
  return reachable(machine.initial, (i) => {
    const r = rows[i];
    const edges = {};
    for (const [op, j] of Object.entries(r.edges)) {
      let to = j,
        out = null;
      if (atomic) {
        if (op === '!') throw Error('expected closed boundary');
        to = rows[j].edges['!'];
        out = publication(rows[to].output);
      } else if (op === '!') {
        const output = rows[to].output;
        if (scope === 'finished') out = !output[0];
        else if (scope === 'results') out = [!output[0], output[1]];
        else out = publication(output);
      }
      edges[atomic ? op + '!' : op] = { out, to };
    }
    return { value: scope === 'public' ? r.output : null, edges };
  });
}

// Include exactly the specification memory needed by the property. The
// contract consumes the external action, never the scheduling bit.
export function monitor(machine, property = 'owner') {
  const contract = design();
  return reachable([machine.initial, contract.spec.initial], ([i, s]) => {
    const r = machine.rows[i];
    const edges = {};
    for (const op of 'AaBbXx!') {
      const expected = contract.edges.get(s).get(op.toUpperCase());
      const actual = r.edges[op];
      if (!expected) {
        assert.equal(actual, undefined);
        continue;
      }
      assert.notEqual(actual, undefined);
      edges[op] = { to: [actual, expected.to], out: null };
    }
    const [busy, results, query] = r.output;
    const wanted = contract.spec.view(s);
    const correct =
      !busy &&
      (property === 'finished' ||
        (results === wanted.results && (property === 'results' || query === wanted.query)));
    return { value: contract.spec.owed(s) ? 'open' : correct ? 'pass' : 'fail', edges };
  });
}
export function checkLength(q, n, starts = [q.initial]) {
  return postcondition(
    q,
    n,
    (_, i) => starts.includes(i),
    (r) => r.value !== 'open',
    (r) => r.value === 'pass',
  );
}

const choices = ['*', '0', '1'];
function queryOptions(same, other, final) {
  const options = [];
  for (const diff of final ? ['0'] : choices) {
    for (const release of choices) {
      const symbols = diff === '*' ? [same, other] : [diff === '0' ? same : other];
      const actions = symbols.flatMap((c) =>
        release === '*' ? [c, c.toLowerCase()] : [release === '1' ? c.toLowerCase() : c],
      );
      options.push({ bits: final ? [release] : [diff, release], actions });
    }
  }
  return options;
}
// Bind the final request to A or B in turn. An earlier data bit selects
// same (0) or different (1) from the final parameter. Time bit 1 releases.
export function conflictPatterns(machine, count, final = 'A') {
  if (!Number.isInteger(count) || count < 1 || count > 8) throw Error('for >8 use compactConflict');
  const owner = quotient(view(machine, 'owner'));
  const actions = Array.from({ length: count }, (_, i) =>
    queryOptions(final, final === 'A' ? 'B' : 'A', i === count - 1),
  );
  // Acceptance of ! is an edge output. Use its inverse image as the target.
  return sufficient(
    owner,
    (r) => !open(r),
    actions,
    (r) => open(r) && r.edges['!'].out !== final,
  );
}
export function compactConflict(machine, count, final = 'A') {
  if (!Number.isInteger(count) || count < 1 || count > 1024) throw Error('expected 1..1024 queries');
  const q = quotient(view(machine, 'owner'));
  const other = final === 'A' ? 'B' : 'A';
  const stages = Array.from({ length: count }, (_, i) =>
    i === count - 1
      ? [final, final.toLowerCase()]
      : [final, final.toLowerCase(), other, other.toLowerCase()],
  );
  const graph = decide(q, stages, (row) => open(row) && row.edges['!'].out !== final);
  return { graph, ...assignments(graph) };
}

// Try to summarize an uninterrupted run of queries by the query that
// would be published now and a Boolean for accepting the next one.
// The candidate is certified by base and induction on the learned table.
export function derivePolicy(machine) {
  const q = quotient(view(machine, 'owner'));
  const roots = q.rows.flatMap((r, i) => (open(r) ? [] : [i]));
  const publishes = (i) => q.rows[i].edges['!']?.out;
  const letters = 'AaBb';
  const admitted = (i) => [...letters].every((a) => publishes(q.rows[i].edges[a].to) === a.toUpperCase());
  const seen = new Set(roots);
  const checks = [];
  for (const i of seen) {
    const before = publishes(i);
    if (!before && !admitted(i)) return null;
    for (const a of letters) {
      const target = q.rows[i].edges[a].to;
      const after = publishes(target);
      if (!after || after !== (admitted(i) ? a.toUpperCase() : before)) return null;
      seen.add(target);
      checks.push({ i, a, target, after, acceptNext: admitted(target) });
    }
  }
  const fits = checks.every((c) => c.acceptNext)
    ? 'always'
    : checks.every((c) => c.acceptNext === (c.a === c.a.toLowerCase()))
      ? 'after-release'
      : null;
  return fits && { fits, roots, checks };
}
function audit(model, policy, n, dir) {
  assert.ok(certify(model, policy.fits));
  const batches = read(dir, 'mixed-runs').batches.filter((t) => t.n === n);
  const rows = [];
  for (const { depth, hash } of batches) {
    const actual = records(depth, get(dir, 'mixed-' + n + '-' + depth, hash));
    const compact = compactConflict(model, depth);
    let tested = 0,
      failed = 0;
    for (const { word, observations } of actual) {
      if (!/^[AaBb]+!$/.test(word) || word.length !== depth + 1) continue;
      const submit = word.slice(0, -1);
      const expected = prediction(policy.fits, submit);
      assert.deepEqual(observations.at(-1), [false, true, expected]);
      const final = submit.at(-1).toUpperCase();
      const bits = [...submit]
        .map(
          (op, i) =>
            (i === depth - 1 ? '' : String(Number(op.toUpperCase() !== final))) +
            Number(op === op.toLowerCase()),
        )
        .join('');
      const bad = expected !== final;
      assert.equal(assignments(compact.graph, bits).matched, bad ? '1' : '0');
      tested++;
      if (bad) failed++;
    }
    assert.equal(tested, 4 ** depth);
    assert.equal(failed, Number(compact.matched) * 2);
    rows.push({ depth, tested, failed });
  }
  assert.equal(rows.length, 5);
  return rows;
}
export function study(dir = evidence) {
  const data = read(dir, 'mixed');
  const shared = {};
  const versions = data.map(({ n, fits }) => {
    const model = fits.active.model;
    const views = {};
    for (const scope of ['transaction', 'finished', 'results', 'owner', 'public']) {
      const source = view(model, scope);
      const q = quotient(source);
      views[scope] = { start: source.rows.length, sizes: q.sizes, classes: q.rows.length, certificate: q };
    }
    const claims = {};
    for (const property of ['finished', 'results', 'owner']) {
      const product = monitor(model, property);
      const q = quotient(product);
      const lengths = [0, 1, 2, 3, 4, 5, 1000000000000].map((k) => ({ k, ...checkLength(q, k) }));
      claims[property] = { states: product.rows.length, classes: q.rows.length, lengths, certificate: q };
    }
    const patterns = {};
    for (const count of [1, 2, 3, 4, 5, 8]) {
      const a = conflictPatterns(model, count);
      const b = conflictPatterns(model, count, 'B');
      assert.deepEqual(a.patterns, b.patterns);
      patterns[count] = a;
    }
    const decisions = {};
    for (const count of [3, 5, 20, 100]) {
      const a = compactConflict(model, count);
      const b = compactConflict(model, count, 'B');
      assert.deepEqual(a, b);
      decisions[count] = { nodes: a.graph.nodes.length - 2, total: a.total, failed: a.matched };
    }
    const policy = derivePolicy(model);
    return { n, views, claims, patterns, decisions, policy, audit: audit(model, policy, n, dir) };
  });
  for (const group of ['views', 'claims']) {
    shared[group] = Object.keys(versions[0][group]).filter((k) =>
      sameBehavior(...versions.map((v) => v[group][k].certificate)),
    );
  }
  return { versions, shared };
}
