// Offline checks take the archived IR as a premise. --live re-extracts and runs
// the reviewed original, with no application services or external requests.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { sha256 } from '../recognition/judge/slices.mjs';
import { canonicalJSON, jsonDigest } from '../../src/transfer/challenge.mjs';
import { check } from '../../src/closure/certificate.mjs';
import { compare, occurrence, support } from '../../src/closure/compare.mjs';
import { original } from '../../src/closure/source.mjs';
import { project } from '../../src/closure/project.mjs';
import { modes, domains } from '../../src/closure/domain.mjs';
import { plan } from './probe.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const load = name => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
const { values: args } = parseArgs({ options: { live: { type: 'boolean' }, check: { type: 'boolean' } } });
assert(args.check || args.live, 'Producing a new observation archive requires --live');
const saved = args.check ? load('evidence.json') : null;
const docs = ['book1', 'book2'].map(name => load('receipts/' + name + '.json'));

function evaluate(design, names) {
  const requests = names.flatMap(name => ['--request', 'experiments/closure/requests/' + name + '.json']);
  const receipt = JSON.parse(execFileSync('python3', ['-I', '-S', '-B', 'scripts/evaluate.py', '--design', '-', ...requests],
    { cwd: root, input: canonicalJSON(design), timeout: 12000 }));
  assert.equal(receipt.designRef, jsonDigest(design));
  const { status, seal, proof } = receipt;
  let witness = null;
  if (status === 'UNSAT') {
    const obstruction = proof.obstruction.find(r => design.initial.includes(r.stateId));
    const row = design.rows.find(r => r.stateId === obstruction.stateId);
    const branch = row.options[0].branches[obstruction.replies[0].branch];
    witness = { stateId: row.stateId, branch };
  }
  return { requirements: names, status, seal, witness };
}

function observed(row) {
  return { events: row.events, result: row.result, held: row.held };
}

function lookup(rows, input) {
  const matching = rows.filter(r => Object.entries(r.when).every(([k, v]) => input[k] === v));
  assert.equal(matching.length, 1);
  return observed(matching[0]);
}

function inputs(rows, paired) {
  const defaults = Object.fromEntries(Object.entries(domains).map(([key, values]) => [key, values[0]]));
  const reps = rows.map(r => ({ ...defaults, ...r.when }));
  return [...reps, ...paired];
}

const delta = Object.fromEntries(modes.map(mode => [mode, compare(docs[0].tables[mode], docs[1].tables[mode])]));
const changed = delta.controlled.changes;
// Same concrete test input for both versions. Keep state, result and trace questions distinct.
const paired = [
  changed.find(c => c.different.includes('Held') && c.input.automatic && !c.input.hasCurrent),
  changed.find(c => c.different.includes('Result') && c.input.delivery === 'fulfill' && c.input.current === 'throw' && !c.input.automatic),
  changed.find(c => c.different.length === 1 && c.different[0] === 'Trace' && c.input.delivery === 'fulfill' && !c.input.automatic),
].map(c => c.input);

async function audit(doc) {
  const version = doc.ir.version;
  const raw = args.live ? original(version) : null;
  const ir = args.live ? (await import('../../src/closure/frontend.mjs')).extract(raw) : doc.ir;
  check(ir, doc);
  const table = doc.tables.controlled;
  const design = project(ir, table.contract, table.rows);
  const partial = doc.tables['opaque-current'];
  const region = project(ir, partial.contract, partial.rows, { hasCurrent: false });
  const regional = evaluate(region, ['release', 'preserve', 'no-current-error']);
  assert.equal(regional.status, 'SAT');
  const rules = [evaluate(design, ['release', 'preserve']), evaluate(design, ['always-free']),
    evaluate(design, ['no-current-error'])];
  assert.deepEqual(rules.map(r => r.status), ['SAT', 'UNSAT', version === 'book1' ? 'SAT' : 'UNSAT']);
  assert.equal(rules[1].witness.branch.outcome.result, 'pending');
  for (const t of Object.values(doc.tables)) {
    if (t.summary.open) assert.throws(() => project(ir, t.contract, t.rows), /OPEN_RESPONSE_SET/);
  }
  const run = args.live ? (await import('./native.mjs')).prepare(raw) : null;
  const points = inputs(table.rows, paired);
  const records = [];
  for (const [i, input] of points.entries()) {
    const actual = args.live ? await run(input) : saved[version].records[i].actual;
    assert.deepEqual(actual, lookup(table.rows, input));
    records.push({ input, actual });
  }
  return { seal: doc.seal, designRef: jsonDigest(design), rules, records,
    noCallback: { guard: region.actions[0].choices.entryGuard, designRef: jsonDigest(region), regional },
    support: Object.fromEntries(modes.map(mode => [mode, support(doc.tables[mode])])),
    occurrence: Object.fromEntries(modes.map(mode => [mode, Object.fromEntries(
      ['invoke', 'current', 'delete'].map(event => [event, occurrence(doc.tables[mode], event)]))])),
    branches: design.rows.reduce((n, row) => n + row.options[0].branches.length, 0),
    representatives: table.rows.length, paired: paired.length };
}

function probes(doc) {
  const { seal, ...body } = load('receipts/probe.json');
  assert.equal(jsonDigest(body), seal);
  assert.equal(body.coverageRef, doc.seal);
  assert.equal(body.mode, 'opaque-current');
  const candidates = plan(doc, body.mode);
  assert.equal(body.candidates, candidates.length);
  assert.equal(body.originalOpenAfter, doc.tables[body.mode].summary.open);
  assert.equal(body.budget, 4);
  assert.equal(body.records.length, 4);
  assert.equal(body.planRef, jsonDigest(candidates.slice(0, body.budget)));
  for (const [i, { observed: actual, ...proposal }] of body.records.entries()) {
    assert.deepEqual(proposal, candidates[i]);
    assert.deepEqual(actual, proposal.expected);
    assert.equal(proposal.input.automatic, false);
  }
  return { seal, candidates: candidates.length, probes: body.records.length };
}

const [first, second] = docs;
assert.throws(() => check(second.ir, first), /STALE_OR_DIFFERENT_SOURCE/);
const book1 = await audit(first);
const book2 = await audit(second);
const selected = probes(second);
if (args.live) {
  const fresh = await (await import('./probe.mjs')).probe(original('book2'), second, 'opaque-current', 4);
  assert.equal(fresh.seal, selected.seal);
}
const tools = Object.fromEntries(['../../src/closure/compare.mjs', 'replay.mjs', 'native.mjs', 'probe.mjs']
  .map(name => [name, sha256(readFileSync(new URL(name, import.meta.url)))]));
const report = { format: 'sbs.response-cover-replay/1', tools, paired, delta, book1, book2,
  probes: selected, liveRuntime: 'UNKNOWN', staleSourceRejected: true };
const seal = jsonDigest(report);
if (args.check) {
  assert.deepEqual(saved, { ...report, seal });
  console.log(canonicalJSON({ checked: true, requalifiedAndReplayed: Boolean(args.live), seal, probes: selected,
    counts: delta.controlled.counts, liveRuntime: 'UNKNOWN' }));
} else {
  console.log(canonicalJSON({ ...report, seal }));
}
