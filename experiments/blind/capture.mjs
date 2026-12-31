import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { compile, environment, modules } from './native.mjs';
import { materialize, select } from './targets.mjs';
import { digest, put, storeTraces, openFreeze } from './ledger.mjs';
import { detect } from './detect.mjs';
import { methods } from './policies.mjs';
import { indexOld } from './oracle.mjs';
import { shuffle } from '../../src/observation/selection.mjs';

function failure(stage, e) {
  const msg = String(e.stderr ?? e.message);
  return {
    stage,
    status: e.status ?? e.signal ?? 'error',
    reason: msg.match(/(?:fatal )?error: (.*)/)?.[1]?.slice(0, 150) ?? stage,
  };
}

// No target IDs, commits, hints or edit information go to any policy or detector.
function predict(binary, module, { paths, groups }, order) {
  const { plans, rules, old } = groups[module],
    tests = {};
  for (const method of order) {
    const ids = plans[0][method];
    const start = performance.now();
    const { rows, ms } = binary.run(ids.map((k) => paths[k]));
    const result = detect(module, paths, ids, rows, rules, old);
    const totalMs = performance.now() - start;
    tests[method] = { ms, totalMs, result, digest: digest(rows) };
  }
  return tests;
}

export function capture(dir, freezeId, replaySeed = null) {
  const frozen = openFreeze(dir, freezeId);
  assert.ok(!existsSync(join(dir, 'draw.json.gz')), 'a draw already exists here');
  const seed = replaySeed ?? randomBytes(4).readUInt32BE();
  const targets = select(seed);
  const draw = put(dir, 'draw', {
    freezeId,
    seed,
    targets,
    environment: environment(),
    drawnAt: new Date().toISOString(),
    replay: replaySeed !== null,
  });
  console.log('Draw', draw, targets.length, 'targets');
  const binaries = new Map(),
    predictions = [],
    audits = [];
  try {
    for (const [i, spec] of targets.entries()) {
      const { module } = spec;
      const entry = { i };
      predictions.push(entry);
      let stage = 'read';
      try {
        const { files, sha } = materialize(spec);
        entry.source = sha;
        stage = 'compile';
        const bin = compile(module, files);
        binaries.set(i, bin);
        entry.buildMs = bin.buildMs;
        stage = 'predict';
        entry.tests = predict(bin, module, frozen, shuffle(methods, seed + 7919 * (i + 1)));
      } catch (e) {
        entry.failure = failure(stage, e);
      }
      if ((i + 1) % 10 === 0) console.log('Scheduled runs', i + 1, '/', targets.length);
    }
    const prediction = put(dir, 'predictions', {
      draw,
      predictions,
      completedAt: new Date().toISOString(),
    });
    console.log('Predictions', prediction);
    const inspect = Object.fromEntries(
      Object.keys(modules).map((m) => [m, indexOld(m, frozen.paths, frozen.groups[m])]),
    );
    for (const { i, failure: skip, tests } of predictions) {
      if (skip) {
        audits.push({ i, skipped: true });
        continue;
      }
      const { module } = targets[i];
      let run;
      try {
        run = binaries.get(i).run(frozen.paths);
      } catch (e) {
        audits.push({ i, failure: failure('audit', e) });
        continue;
      }
      const { rows, ms } = run;
      const traces = storeTraces(dir, rows);
      const unstable = methods.filter(
        (method) =>
          tests[method].digest !== digest(frozen.groups[module].plans[0][method].map((k) => rows[k])),
      );
      const { summary } = inspect[module](rows);
      audits.push({ i, traces, ms, unstable, summary });
    }
    const audit = put(dir, 'audit', { prediction, audits, completedAt: new Date().toISOString() });
    console.log('Audit', audit);
    return audit;
  } finally {
    for (const bin of binaries.values()) bin.close();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  capture(process.argv[2], process.argv[3]);
}
