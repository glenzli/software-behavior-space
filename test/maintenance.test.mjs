import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { benchmarkTransition, checkCertificate, maintainSeries, refreshFromCertificate } from '../src/maintenance/maintain.mjs';
import { verifyProof } from '../experiments/maintenance/proof.mjs';
import { maintenanceIds, readMaintenance } from '../experiments/maintenance/registry.mjs';

const file = 'src/demo.ts';
const model = (version, { flag = true, opaque = false, line = 1, contract, sameBytes, kind = 'real' } = {}) => ({
  id: 'fixture-' + version,
  revision: version.repeat(40),
  kind,
  files: { [file]: (sameBytes ?? version).repeat(64) },
  facts: {
    entry: { expr: ['or', '$short', '@fallthrough'], file, line },
    fallthrough: { expr: opaque ? null : flag, file, line: line + 1 },
  },
  claims: [{
    id: 'valid', atoms: ['short'], when: true, ensure: '@entry',
    ...(contract === undefined ? {} : { contract }),
  }],
});

test('short-circuit reuse rebinds provenance while changed read cells are recomputed', () => {
  const a = model('a');
  const b = model('b', { flag: false, line: 90 });
  const { versions } = maintainSeries([a, b]);
  const [, next] = versions;
  assert.equal(next.work.cold.evaluated, 2);
  assert.equal(next.work.file.evaluated, 2);
  assert.equal(next.work.static.evaluated, 2);
  assert.equal(next.work.dynamic.evaluated, 1);
  assert.equal(next.work.dynamic.reused, 1);
  assert.equal(next.work.blocks.evaluated, 1);
  assert.equal(next.work.blocks.wholeBlocks, 0);
  assert.deepEqual(next.certificate.rows[1].reads.map(({ name, line }) => [name, line]), [['entry', 90]]);
  assert.equal(next.claims[0].verdict, 'model-counterexample');
  assert.equal(next.transition.type, 'semantic-change');
  checkCertificate(b, next.certificate);
});

test('zero semantic change, changed claim contract and closed/open outcomes stay distinct', () => {
  const a = model('a', { contract: { scope: 'v1' } });
  const b = model('b', { line: 4, contract: { scope: 'v1' } });
  const c = model('c', { contract: { scope: 'v2' }, opaque: true });
  const [, unchanged, changed] = maintainSeries([a, b, c]).versions;
  assert.equal(unchanged.transition.type, 'no-semantic-change');
  assert.equal(unchanged.work.dynamic.reused, 2);
  assert.equal(unchanged.work.static.reused, 2);
  assert.equal(unchanged.work.file.reused, 0);
  assert.equal(unchanged.work.blocks.wholeBlocks, 1);
  assert.equal(unchanged.work.blocks.wholeBlockRows, 2);
  assert.equal(unchanged.work.blocks.sourceReboundRows, 2);
  assert.equal(unchanged.work.blocks.retainedSourceRows, 0);
  assert.equal(changed.work.dynamic.invalidated['query-changed'], 2);
  assert.equal(changed.claims[0].verdict, 'unknown');
  assert.deepEqual(changed.claims[0].cells, { outside: 0, safe: 1, bad: 0, 'unknown-post': 1, 'unknown-domain': 0 });
});

test('paired benchmark validates both reuse plans even when their timings fluctuate', () => {
  const result = benchmarkTransition(model('a'), model('b', { line: 80 }), { pairs: 3, warmups: 2 });
  assert.equal(result.verificationWork.independentNext.evaluated, 2);
  for (const comparison of Object.values(result.comparisons)) {
    assert.equal(comparison.samples.noReuse.length, 3);
    assert.equal(comparison.samples.reuse.length, 3);
    assert.equal(comparison.work.noReuse.evaluated, 2);
    assert.equal(comparison.work.reuse.evaluated, 0);
  }
  assert.equal(result.comparisons.blocks.work.reuse.sourceReboundRows, 2);
});

test('new inputs are evaluated and retired cells disappear while control evidence is isolated', () => {
  const before = model('a');
  const control = model('c', { flag: false, kind: 'control' });
  const after = model('d');
  after.claims = [{ id: 'new', atoms: ['short'], when: false, ensure: '@entry' }];
  const { versions, controls } = maintainSeries([before, control, after]);
  assert.equal(controls[0].claims[0].verdict, 'model-counterexample');
  assert.equal(versions[1].transition.from, before.revision);
  assert.equal(versions[1].claims[0].verdict, 'no-available-assignment');
  assert.equal(versions[1].work.dynamic.added, 2);
  assert.equal(versions[1].work.dynamic.retired, 2);
});

test('Kleene and/or can settle after an unknown and unknown when does not read its ensure', () => {
  const unknowns = model('a');
  unknowns.facts.fallthrough.expr = null;
  unknowns.claims = [
    { id: 'unknown-domain', atoms: [], when: '@fallthrough', ensure: '@fallthrough' },
    { id: 'blocked', atoms: [], when: ['and', '@fallthrough', false], ensure: false },
    { id: 'admitted', atoms: [], when: ['or', '@fallthrough', true], ensure: ['not', false] },
  ];
  const [{ claims, certificate }] = maintainSeries([unknowns]).versions;
  assert.deepEqual(claims.map(({ verdict }) => verdict), ['unknown', 'no-available-assignment', 'nonempty-model-pass']);
  assert.deepEqual(claims.map(({ exists }) => exists), ['unknown', 'no', 'yes']);
  assert.equal(certificate.rows[0].reads.length, 1);
});

test('certificate replay rejects an omitted read, polluted outcome, and stale source identity', () => {
  const before = model('a');
  const after = model('b', { flag: false });
  const original = maintainSeries([before]).versions[0].certificate;
  const refresh = refreshFromCertificate(before, original, after);
  assert.equal(refresh.repair.reused, 1);
  assert.equal(refresh.importReplay.evaluated, 2);
  assert.equal(refresh.finalCold.evaluated, 2);
  for (const mutate of [
    (cert) => { cert.rows[0].reads.pop(); },
    (cert) => { cert.rows[0].outcome = 'bad'; },
    (cert) => { cert.rows[0].reads[0].fileSha256 = 'b'.repeat(64); },
    (cert) => { cert.interpreter.sha256 = 'b'.repeat(64); },
  ]) {
    const poisoned = structuredClone(original);
    mutate(poisoned);
    assert.throws(() => refreshFromCertificate(before, poisoned, after), /证书/);
  }
});

test('malformed models fail closed and a file match cannot mask changed extraction', () => {
  const before = model('a');
  const after = model('b', { flag: false, sameBytes: 'a' });
  assert.equal(maintainSeries([before, after]).versions[1].work.file.evaluated, 2);
  after.facts.fallthrough.expr = '@entry';
  assert.throws(() => maintainSeries([after]), /循环/);
  after.facts.fallthrough.expr = '@absent';
  assert.throws(() => maintainSeries([after]), /缺少命名事实/);
  after.facts.fallthrough.expr = '$undeclared';
  assert.throws(() => maintainSeries([after]), /未声明/);
});

test('archived theorem names and negative controls are bound to the current proof files', () => {
  const result = verifyProof();
  assert(Object.hasOwn(result.sources[0].claims, 'SBS.Maintenance.refresh_eq_cold_on_new_domain'));
  assert.deepEqual(result.sources[0].claims['SBS.Maintenance.read_agreement_reuses'], []);
  assert.equal(result.sources[0].controls[0].verdict, 'rejected-type-error');
});

test('sealed measurement work, outcomes, and quartiles agree with the three model archives and raw samples', async () => {
  const directory = new URL('../experiments/maintenance/', import.meta.url);
  const report = JSON.parse(await readFile(new URL('measurements.json', directory), 'utf8'));
  assert.deepEqual(Object.keys(report.cases).sort(), [...maintenanceIds].sort());
  const blank = () => ({
    inside: { total: 0, evaluated: 0, reused: 0 }, outside: { total: 0, evaluated: 0, reused: 0 },
    unknownDomain: { total: 0, evaluated: 0, reused: 0 },
    evaluatedReasons: { newCells: 0, changedExistingOutcome: 0, unchangedExistingOutcome: 0 },
  });
  const all = blank();
  const changedOnly = blank();
  const verdicts = (claims) => Object.fromEntries(claims.map(({ id, verdict }) => [id, verdict]));
  const key = ({ claim, inputs }) => JSON.stringify([claim, Object.entries(inputs).sort()]);
  const reads = ({ reads: trace }) => trace.map(({ name, fingerprint }) => [name, fingerprint]);
  const quartiles = (samples) => {
    const ranked = samples.toSorted((left, right) => left - right);
    const position = (percentile) => ranked[Math.round(percentile * (ranked.length - 1))];
    return { q1: position(0.25), median: position(0.5), q3: position(0.75) };
  };
  const addCounts = (to, from) => {
    for (const [group, counters] of Object.entries(from)) {
      for (const [key, value] of Object.entries(counters)) to[group][key] += value;
    }
  };
  for (const [id, recorded] of Object.entries(report.cases)) {
    const bytes = await readFile(new URL(id + '/evidence.json', directory));
    assert.equal(recorded.archiveSha256, createHash('sha256').update(bytes).digest('hex'));
    const { models } = await readMaintenance(id);
    const { interpreter, versions, controls } = maintainSeries(models);
    const first = versions[0];
    assert.deepEqual(recorded.interpreter, interpreter);
    assert.deepEqual(recorded.initial, { revision: first.revision, work: first.work, claimVerdicts: verdicts(first.claims) });
    assert.deepEqual(recorded.controls, controls.map(({ id, revision, claims }) =>
      ({ id, revision, claimVerdicts: verdicts(claims) })));
    assert.equal(recorded.transitions.length, versions.length - 1);
    for (const [i, stage] of recorded.transitions.entries()) {
      const prior = versions[i];
      const current = versions[i + 1];
      const timing = stage.timing;
      assert.deepEqual(stage.transition, current.transition);
      assert.deepEqual(timing.transition, current.transition);
      assert.deepEqual(stage.work, current.work);
      assert.deepEqual(stage.claimVerdicts, verdicts(current.claims));
      assert.deepEqual(timing.verificationWork, { importCold: prior.work.cold, independentNext: current.work.cold });
      for (const [strategy, comparison] of Object.entries(timing.comparisons)) {
        const { noReuse, reuse } = comparison.samples;
        assert.equal(noReuse.length, 21);
        assert.equal(reuse.length, 21);
        assert.deepEqual(comparison.intervals, { noReuse: quartiles(noReuse), reuse: quartiles(reuse),
          pairedReuseMinusNoReuse: quartiles(reuse.map((value, j) => value - noReuse[j])) });
        assert.deepEqual(comparison.work.reuse, current.work[strategy]);
        assert.equal(comparison.work.noReuse.evaluated, current.work.cold.evaluated);
      }
      const input = new Map(prior.certificate.rows.map((row) => [key(row), row]));
      const partition = blank();
      for (const row of current.certificate.rows) {
        const before = input.get(key(row));
        const reused = before?.query === row.query && JSON.stringify(reads(before)) === JSON.stringify(reads(row));
        const scope = row.domain === true ? 'inside' : row.domain === false ? 'outside' : 'unknownDomain';
        partition[scope].total++;
        partition[scope][reused ? 'reused' : 'evaluated']++;
        if (!reused) {
          const change = !before ? 'newCells'
            : before.outcome === row.outcome ? 'unchangedExistingOutcome' : 'changedExistingOutcome';
          partition.evaluatedReasons[change]++;
        }
      }
      assert.deepEqual(stage.dynamicByDomain, partition);
      assert.equal(stage.conclusions.changedCells, partition.evaluatedReasons.changedExistingOutcome);
      assert.equal(stage.conclusions.retainedCells, current.work.cold.evaluated - partition.evaluatedReasons.newCells);
      addCounts(all, partition);
      if (stage.transition.type !== 'no-semantic-change') addCounts(changedOnly, partition);
    }
  }
  assert.deepEqual(report.domainBreakdown.allTransitions, all);
  assert.deepEqual(report.domainBreakdown.withoutZeroSemanticChanges, changedOnly);
});
