import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { learn } from '../src/refinement/learn.mjs';
import { compileTable, lookup } from '../src/refinement/table.mjs';
import { train, certify } from '../src/versions/transfer.mjs';
import { contains } from '../src/sequences.mjs';
import { evidence, read, loadData } from '../experiments/paint/versions/storage.mjs';
import { revisions } from '../experiments/paint/versions/revisions.mjs';
import { describe, fields } from '../experiments/paint/versions/queries.mjs';
import { prepare, runPolicy } from '../experiments/paint/versions/policies.mjs';
import { schedule, word } from '../experiments/paint/versions/schedule.mjs';

const records = (i) => loadData(evidence, revisions[i].slice(0, 7));

test('a missing value is unknown, an unseen cell is not transferable', () => {
  const rows = ['a', 'b'].map((k, i) => ({ k, q: 'x', path: [k, 'x'], features: { index: i } }));
  const labels = { a: { y: true }, b: { y: false } };
  const rules = train(rows, labels, { x: ['y'] }).rules;
  const audit = certify([rows[0], { ...rows[1], features: { index: 2 } }], labels, { x: ['y'] }, rules)[
    'x.y'
  ];
  assert.equal(audit.unknown, 1);
  assert.equal(audit.reusedCells, 1);
  assert.equal(audit.absentCells, 1);
  assert.equal(audit.valid, false);
  const updated = train([rows[0]], labels, { x: ['y'] }, rules);
  assert.equal(updated.rules['x.y'], rules['x.y']);
  assert.equal(train([], labels, { x: ['y'] }, rules).decisions['x.y'], 'untested');
});

test('the scheduler excludes blocked actions and the next undo is evaluated from before ok', () => {
  const serial = schedule({ busy: true, plans: false, style: false }, 5);
  const background = schedule({ busy: false, plans: true, style: false }, 5);
  const active = schedule({ busy: false, plans: true, style: true }, 5);
  const k = (p) => p.join(' ');
  assert.ok(!serial.queries.map(k).includes('start edit ok undo'));
  assert.ok(background.queries.map(k).includes('start edit ok undo'));
  assert.ok(!background.queries.map(k).includes('start edit style ok undo'));
  assert.ok(active.queries.map(k).includes('start edit style ok undo'));
  const r = describe(word('start edit style ok undo'));
  assert.deepEqual(r.features, describe(word('start edit style ok')).features);
  assert.equal(r.features['revision(-1)@start'], true);
  assert.equal(r.features['style-since-start'], true);
});

test('the exact old serial fit is ambiguous and the next version separates it', () => {
  const found = [];
  for (let i = 0; i < revisions.length - 1; i++) {
    const a = records(i),
      b = records(i + 1);
    const old = Object.groupBy(schedule(a.caps).queries.map(describe), (r) => r.q);
    const next = Object.groupBy(schedule(b.caps, 8).queries.map(describe), (r) => r.q);
    for (const [q, rows] of Object.entries(old))
      for (const f of fields[q]) {
        const train = rows.map((r) => ({ ...r, state: null, value: a.log[r.k][f] }));
        const fit = learn(train, Object.keys(rows[0].features));
        if (fit.alternatives.length < 2) continue;
        const misses = fit.alternatives.map((names) => {
          const table = compileTable(train, names);
          return [
            names.join(','),
            next[q].filter((r) => lookup(table, r.features).value !== b.log[r.k][f]).length,
          ];
        });
        found.push([i, q, f, misses]);
      }
  }
  assert.deepEqual(found, [
    [
      0,
      'ok',
      'layer',
      [
        ['layer', 0],
        ['layer@start', 0],
      ],
    ],
    [
      1,
      'ok',
      'layer',
      [
        ['layer', 2941],
        ['layer@start', 0],
      ],
    ],
  ]);
});

test('an unqueried behavioral change can survive the cheap check even when all representatives pass', () => {
  const old = records(0);
  const prepared = prepare(schedule(old.caps).queries.map(describe));
  const rules = read(resolve(evidence, 'rules.json'))[0].reference;
  const seen = new Set();
  const execute = (labels) =>
    runPolicy('incremental', prepared, {}, prepared, rules, (rows) =>
      Object.fromEntries(
        rows.map((r) => {
          assert.ok(r.path.length <= 7);
          seen.add(r.k);
          return [r.k, labels[r.k]];
        }),
      ),
    );
  const clean = execute(old.log);
  const hidden = [...prepared.index.values()].find((r) => r.q === 'ok' && !seen.has(r.k));
  const changed = { ...old.log, [hidden.k]: { ...old.log[hidden.k], dirty: true } };
  const blind = execute(changed);
  assert.deepEqual(clean.paths, blind.paths);
  assert.equal(blind.summary.extra.actions, 0);
  assert.equal(lookup(blind.fit.rules['ok.dirty'], hidden.features).value, false);
  assert.equal(certify([hidden], changed, { ok: ['dirty'] }, blind.fit.rules)['ok.dirty'].wrong, 1);
});

test('gapped quads cover the word without seeing its specific adjacent completion', () => {
  const saved = loadData(evidence, 'suites')['06ae83d'];
  const target = word('start edit ok undo');
  const paths = saved.quads.map(word).filter((p) => contains(p, target));
  assert.equal(paths.length, 3);
  assert.ok(paths.every((p) => !p.join(' ').includes('start edit ok undo')));
  assert.ok(saved.packed4.some((k) => k.includes('start edit ok undo')));
});

test('archived transitions separate common changes from failed extrapolations', () => {
  const summary = read(resolve(evidence, 'summary.json'));
  const { product: p } = summary.reuse;
  assert.equal(p.rules, p.retained + p.refits);
  assert.equal(p.cells, p.changed + p.absent + p.unchanged);
  assert.equal(p.sharedBroken, 5);
  assert.equal(p.refits, 14);
  assert.equal(summary.plans.incremental.productMiss, 0);
  assert.equal(summary.plans.incremental.alarms.product, summary.plans.packed4.alarms.product);
  assert.ok(summary.plans.packed4.productMiss > 0);
  for (const row of Object.values(summary.plans))
    assert.equal(row.actions, row.first + row.retest + row.followup);
});
