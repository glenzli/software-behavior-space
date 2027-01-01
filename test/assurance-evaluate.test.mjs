import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { addCold, evaluateBudget, loadBudgetEvidence, loadColdEvidence } from '../experiments/assurance/evaluate.mjs';
import { readJSON } from '../experiments/assurance/engine.mjs';
import { jsonDigest } from '../src/transfer/challenge.mjs';

const cli = fileURLToPath(new URL('../scripts/evaluate.mjs', import.meta.url));
const replacementFile = fileURLToPath(new URL('../experiments/assurance/contracts/reconcile.json', import.meta.url));
const run = (...args) => JSON.parse(execFileSync(process.execPath, [cli, ...args, '--json'], { encoding: 'utf8' }));

test('budget loading reads the independently sealed task and stage files without consulting audit', () => {
  const reads = [];
  const bundle = loadBudgetEvidence('history', file => {
    const name = path.basename(file);
    assert.notEqual(name, 'audit.json');
    reads.push(name);
    return readJSON(file);
  });
  assert.deepEqual(reads, ['plan.json', 'run.json', ...bundle.run.stages.flatMap(stage => [
    `selection-${stage.revision}.json`, `stage-${stage.revision}.json`,
  ])]);
  assert.throws(() => loadColdEvidence(bundle, file => {
    assert.equal(path.basename(file), 'audit.json');
    throw Error('test cold archive unavailable');
  }), /cold archive unavailable/);
  assert.throws(() => loadBudgetEvidence('history', file => {
    const value = readJSON(file);
    if (path.basename(file).startsWith('selection-')) value.budget++;
    return value;
  }), /事前选测记录与增量批不同/);
});

test('a self-resealed run or audit cannot replace an externally anchored record', () => {
  const changed = name => file => {
    const value = readJSON(file);
    if (path.basename(file) !== name) return value;
    const { seal, ...body } = value;
    body.note = 'tampered';
    return { ...body, seal: jsonDigest(body) };
  };
  assert.throws(() => loadBudgetEvidence('writer', changed('run.json')), /独立公布的摘要不符/);
  assert.throws(() => loadColdEvidence(loadBudgetEvidence('writer'), changed('audit.json')), /独立公布的摘要不符/);
});

test('official CLI budget view reports actual intervals, sources, and scope independently of predictions', () => {
  const reports = run();
  assert.deepEqual(reports.map(item => item.track), ['history', 'writer']);
  const [history, writer] = reports;
  assert.deepEqual(history.totals, { initialOpen: 360, budgetOpen: 308, violations: { lower: 13, upper: 321 },
    refuted: 7, confirmedInTable: 0, open: 8, unexercised: 0 });
  assert.deepEqual(writer.totals, { initialOpen: 63, budgetOpen: 31, violations: { lower: 4, upper: 35 },
    refuted: 4, confirmedInTable: 2, open: 9, unexercised: 0 });
  for (const report of reports) {
    assert(!Object.hasOwn(report, 'audit'));
    for (const version of report.versions) {
      assert(version.boundary && version.sources.every(source => source.blob && source.sha256));
      assert(version.evidence.acquired.unmeasured.includes(version.next.id));
      const coverage = Math.max(...version.evidence.acquired.unmeasured.map(id =>
        version.rules.filter(rule => rule.open.includes(id)).length));
      assert.equal(version.next.maximumOpenCells, coverage);
    }
  }
  const latest = history.versions.at(-1);
  const rule = latest.rules.find(rule => rule.id === 'same_content_preserves_future');
  assert.equal(latest.model.rules.find(model => model.id === rule.id).status, 'pass');
  assert.deepEqual([rule.status, rule.lower, rule.upper], ['open', 0, 22]);
});

test('optional cold comparisons keep the six budget-selected probes and distinguish new witnesses', () => {
  const budget = run();
  const audited = run('--audit');
  for (const [index, report] of audited.entries()) {
    assert.equal(report.audit.withinBudget, true);
    assert.equal(report.totals.coldOpen, 0);
    assert.deepEqual(report.versions.map(version => version.next), budget[index].versions.map(version => version.next));
    for (const { rules, audit } of report.versions) {
      assert(rules.every(rule => rule.audit.withinBudget));
      assert.equal(audit.probe.resolved.length, 4);
      assert.deepEqual(audit.probe.firstRefutations, []);
    }
  }
  assert.deepEqual(audited[0].versions[0].audit.probe.newViolations, ['failed_push_preserves_future', 'failed_push_is_silent']);
});

test('a cold witness can first refute an as-yet unmeasured replacement requirement', () => {
  const contract = { format: 'sbs.assurance/1', observe: ['fact.reply'], rules: [{
    id: 'forbid_prior_head', weight: 100,
    when: ['and', ['eq', ['var', 'input.race'], ['lit', 'before-begin']], ['eq', ['var', 'input.fault'], ['lit', 'none']]],
    require: ['lit', false],
  }] };
  const bundle = loadBudgetEvidence('writer');
  const evaluated = evaluateBudget(bundle, { contract, contractBytes: jsonDigest(contract) });
  const checked = addCold(evaluated, bundle, loadColdEvidence(bundle));
  for (const version of checked.versions) {
    assert.equal(version.next.id, 'prior_head');
    assert.equal(version.rules[0].lower, 0);
    assert.deepEqual(version.audit.probe.firstRefutations, ['forbid_prior_head']);
  }
});

test('replacement contracts require one track and keep the acquired evidence and original contract byte binding', () => {
  const original = run('writer');
  const changed = run('writer', '--contract', replacementFile);
  assert.equal(changed.contract.replacement, true);
  assert.notEqual(changed.contract.sha256, original.contract.sha256);
  assert.equal(changed.run, original.run);
  assert.equal(changed.additionalOriginalRequests, 0);
  assert.deepEqual(changed.versions.map(version => version.evidence.acquired), original.versions.map(version => version.evidence.acquired));
  const rejected = spawnSync(process.execPath, [cli, '--contract', replacementFile], { encoding: 'utf8' });
  assert.equal(rejected.status, 1);
  assert.match(rejected.stderr, /必须指定一个轨道/);
});
