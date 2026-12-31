// Additional native run after seeing the primary results. No use of audit
// labels to seed tests. Check each batch only after the entire update.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { digest } from '../blind/ledger.mjs';
import { prepare } from './shadow.mjs';
import { initialize } from './run.mjs';
import { saved } from './study.mjs';
import { finish } from './replay.mjs';
import { create } from './record.mjs';

export function confirm(study) {
  const { frozen, entries } = study;
  const bins = new Map(),
    agents = {},
    records = [];
  for (const [m, g] of Object.entries(frozen.groups)) agents[m] = initialize(m, frozen.paths, g.old);
  try {
    for (const { module, t, ref, source, data } of entries) {
      const item = prepare(module, ref);
      assert.equal(item.source, source);
      if (!bins.has(source)) {
        const bin = item.build();
        bins.set(source, bin);
        bin.run([frozen.paths[0]]);
      }
      const bin = bins.get(source),
        batches = [];
      let nativeMs = 0;
      const start = performance.now();
      const report = finish(frozen, module, t, 'sbs', agents[module], (ids) => {
        const before = performance.now();
        const { rows } = bin.run(ids.map((i) => frozen.paths[i]));
        nativeMs += performance.now() - before;
        batches.push({ ids, rows });
        return rows;
      });
      const totalMs = performance.now() - start;
      for (const { ids, rows } of batches)
        assert.deepEqual(
          rows,
          ids.map((i) => data[i]),
        );
      records.push({
        module,
        t,
        source,
        paid: report.paid,
        batches: batches.length,
        nativeMs,
        totalMs,
        report: digest(report),
        responses: digest(batches.map((b) => b.rows)),
      });
      if (records.length % 50 === 0) console.log('Confirmed', records.length);
    }
    return records;
  } finally {
    for (const bin of bins.values()) bin.close();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = create(),
    rows = confirm(saved());
  writeFileSync(join(dir, 'confirmation.json'), JSON.stringify(rows, null, 2) + '\n', { flag: 'wx' });
  console.log('Confirmed full recheck', dir);
}
