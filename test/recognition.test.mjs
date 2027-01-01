import assert from 'node:assert/strict';
import test from 'node:test';
import { defaults, inputs, issue, summary, validate, changes } from '../experiments/recognition/pipeline.mjs';
import { jsonDigest } from '../src/transfer/challenge.mjs';
import { confront } from '../experiments/recognition/confront.mjs';
import { verify as cross } from '../experiments/recognition/cross/index.mjs';

const { records } = await inputs();
const contract = defaults();
const bundle = issue(records, contract);
const snapshot = value => JSON.parse(JSON.stringify(value));

test('only records and formulas create the qualification bundle, never the manual table or execution scores', () => {
  assert(validate(snapshot(records), defaults(), snapshot(bundle)));
  assert.equal(bundle.certificates.length, 6);
  const total = records.filter(r => r.sites).reduce((sum, r) => sum + r.sites.length, 0);
  assert.equal(total, 40);
  assert.deepEqual(bundle.inputs.records, records.map(jsonDigest));
  const proposed = summary(records, bundle).changes;
  assert.deepEqual(proposed.map(c => [c.from, c.to]), [['book0', 'book1'], ['book1', 'book2']]);
});

test('a different source, requirement or program cannot silently inherit an old bundle', () => {
  const edited = snapshot(records);
  edited[0].revision = '1'.repeat(40);
  assert.throws(() => validate(edited, contract, bundle));
  const conditional = snapshot(records);
  conditional[0].context.assumptions.pop();
  assert.throws(() => validate(conditional, contract, bundle));
  assert.throws(() => validate([...records].reverse(), contract, bundle));
  const narrower = { ...contract, views: contract.views.slice(0, 1) };
  assert.throws(() => validate(records, narrower, bundle));
  const rebound = issue(records, narrower);
  assert.notEqual(rebound.seal, bundle.seal);
  assert(validate(records, narrower, rebound));
  function resign({ seal, ...rest }) { return { ...rest, seal: jsonDigest(rest) }; }
  const damaged = snapshot(bundle);
  damaged.certificates[0].sites[0].verdict = 'QUALIFIED';
  damaged.certificates[0].sites[0].line += 1;
  assert.throws(() => validate(records, contract, resign(damaged)));
  const foreign = snapshot(bundle);
  foreign.inputs.rules = '0'.repeat(64);
  assert.throws(() => validate(records, contract, resign(foreign)));
  const omitted = snapshot(bundle);
  omitted.certificates.pop();
  assert.throws(() => validate(records, contract, resign(omitted)));
  const suppressed = snapshot(bundle);
  const related = suppressed.related[records.findIndex(r => r.id === 'book2')];
  const site = related.find(row => row.line === 918);
  assert.equal(site.global, 'UNKNOWN');
  site.global = 'PROVED';
  assert.throws(() => validate(records, contract, resign(suppressed)), /其他访问/);
});

test('uniqueness of the alignment anchor is required even on an identical-looking recheck', () => {
  const [first, second] = records;
  const [left, right] = bundle.certificates;
  const cases = changes([first, second], [left, right])[0];
  const aligned = cases.comparisons.find(row => row.status === 'rechecked');
  assert(aligned);
  const other = snapshot(second), proof = snapshot(right);
  const i = other.sites.findIndex(site => site.owner === aligned.owner);
  other.sites.push({ ...snapshot(other.sites[i]), line: 12345 });
  proof.sites.push({ ...snapshot(proof.sites[i]), line: 12345 });
  const proposed = changes([first, other], [left, proof])[0];
  const collision = proposed.comparisons.find(row => row.owner === aligned.owner);
  assert.equal(collision.status, 'UNKNOWN');
  assert(!Object.hasOwn(collision, 'identity'));
});

test('an approximate identity cannot authorize an exact equivalence theorem', () => {
  const fuzzy = snapshot(contract);
  fuzzy.environment.keys = 'within-one-pixel';
  assert.throws(() => issue(records, fuzzy));
});

test('shared lexical storage only schedules conditional probes, checked against the other original callback', () => {
  const i = records.findIndex(r => r.id === 'book2');
  const at = pack => pack.related[i].find(site => site.line === 918);
  const planned = at(bundle);
  assert.equal(planned.global, 'UNKNOWN');
  assert.deepEqual(planned.unqualifiedRegistrations.map(row => row.write.line), [1456]);
  assert.deepEqual(planned.probes.flatMap(plan => plan.controls.map(probe => probe.mode)),
    ['reentry-before-registration', 'throw-before-try']);
  const receipt = cross();
  const result = confront(records, bundle, receipt);
  assert.equal(result.reachable, 'UNKNOWN');
  assert.equal(result.externalEffects, 'UNKNOWN');
  assert.equal(result.beforeTry.forecast.canEnter, false);
  assert.equal(result.insideTry.forecast.canEnter, true);
  assert.equal(result.simultaneous, 2);
  const changed = snapshot(receipt);
  changed.probes.beforeTry.afterBaseline.keys.length = 0;
  assert.throws(() => confront(records, bundle, changed), /条件推论/);
  const stale = snapshot(receipt);
  stale.source.anchors.pending.line++;
  assert.throws(() => confront(records, bundle, stale), /注入位置/);

  const edited = snapshot(records);
  const other = edited[i].sites.find(site => site.line === 1424);
  other.protection.blockers = [];
  other.protection.gap = 'clear';
  assert.deepEqual(at(issue(edited, contract)).probes[0].controls.map(probe => probe.mode),
    ['reentry-before-registration']);
  other.writeKey.keyDependencies.find(item => item.role === 'tuple-helper').line++;
  assert.deepEqual(at(issue(edited, contract)).probes, []);
});

test('cross-workspace requests require opposite directions of the two identity implications', () => {
  const proof = bundle.certificates.find(record => record.id === 'book2');
  const view = (line, id) => proof.sites.find(site => site.line === line).views.find(entry => entry.id === id);
  const enqueue = view(692, 'workspace-target');
  const promote = view(918, 'target');
  assert.equal(enqueue.observationImpliesKey.verdict, 'PROVED');
  assert.equal(enqueue.keyImpliesObservation.verdict, 'COUNTEREXAMPLE');
  assert.deepEqual(enqueue.keyImpliesObservation.missing, ['job.workspaceId']);
  assert.equal(promote.keyImpliesObservation.verdict, 'PROVED');
  assert.equal(promote.observationImpliesKey.verdict, 'COUNTEREXAMPLE');
  assert.deepEqual(promote.observationImpliesKey.missing, ['job.workspaceId']);
});
