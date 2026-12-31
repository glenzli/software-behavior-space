import assert from 'node:assert/strict';
import { explore } from '../../../src/graph.mjs';
import { allPaths, plan } from '../../../src/quotient.mjs';
import { orderedCover } from '../../../src/sequences.mjs';
import { design, full } from '../model.mjs';
import { mutations } from '../faults.mjs';
import { schedule, analyzeNormal, observeSchedule } from './normal.mjs';
import { fitCompletion, challenges, observeUndo, analyzeUndo, evaluateFrozen } from './horizon.mjs';
import { probeStudy } from './probes.mjs';
import { infer, repair, contrasts, trainTraces, audit, hitTable } from './controls.mjs';
import { selectSuites } from './suites.mjs';
import { catalog, scoreCatalog } from './catalog.mjs';
import { compactNormal, compactRecovery } from './packing.mjs';
import { twins } from './twins.mjs';

export async function normalStudy(acquire) {
  const schedule8 = schedule();
  const views = await acquire('views', (replay) => observeSchedule(schedule8, replay));
  const normal = analyzeNormal(schedule8, views);
  const one = fitCompletion(schedule8, views, normal.learned.selected);
  const paths = challenges(schedule8, views);
  const undo = await acquire('undo', (replay) => observeUndo(paths, views, replay));
  const two = analyzeUndo(paths, views, undo, one.fit.selected);
  const longer = schedule(9);
  const end = [...longer.base, ...longer.test].filter((p) => p.length === 9);
  const pair = challenges(schedule8, views, 9);
  const nine = await acquire('nine', async (replay) => ({
    completion: await observeSchedule({ triples: [], extra: [], test: end }, replay),
    undo: await observeUndo(pair, views, replay),
  }));
  for (const [k, v] of Object.entries(nine.completion)) if (views[k]) assert.deepEqual(views[k], v);
  const frozen = evaluateFrozen(end, pair, { ...views, ...nine.completion }, nine.undo, one, two);
  const all = { ...views, ...nine.completion },
    after = { ...undo, ...nine.undo };
  return {
    normal,
    twins: { completion: twins(all, after, 'ok'), undo: twins(all, after, 'ok undo') },
    horizon: { one, two, frozen },
    probes: probeStudy(schedule8, views),
    compactNormal: compactNormal(schedule8, views),
  };
}

export async function recoveryStudy(acquire, getMasks) {
  const g = explore(design('recovery'), 8);
  const tree = allPaths(g),
    orig = plan(g, full).paths;
  const { added: triples, feasible } = orderedCover(g, 3);
  const names = Object.keys(mutations);
  const logs = await acquire('logs', async (replay) => {
    const batches = [];
    for (const mutation of names)
      batches.push(await trainTraces(g, triples, (path) => replay(g, path, { mutation, log: true })));
    return batches;
  });
  const inferred = infer(g, triples, logs);
  const repaired = repair(g, inferred.guards);
  const contrastsForTests = contrasts(inferred.sites, orig);
  const suites = {
    triples,
    orig,
    repaired: repaired.paths,
    contrasts: contrastsForTests.paths,
    patched: [...orig, ...contrastsForTests.supplement],
  };
  const selection = selectSuites(g, tree, triples, inferred.guards);
  const masks = getMasks();
  const hits = hitTable(suites, masks, names);
  const auditLog = audit(g, inferred, masks, names, repaired);
  const fresh = catalog(g, masks, names.length);
  const transfer = scoreCatalog(g, tree, triples, suites, selection, fresh);
  const compactRecoveryResults = compactRecovery(tree, selection, masks, fresh);
  const checks = await acquire('checks', (replay) =>
    replayChecks(g, replay, contrastsForTests, hits, transfer, names, inferred),
  );
  return {
    controls: {
      names,
      feasible,
      sites: inferred.sites,
      guards: inferred.guards,
      product: repaired.summary,
      contrasts: contrastsForTests,
      hits,
      audit: auditLog,
      checks,
    },
    selection,
    cases: fresh.cases,
    transfer,
    compactRecovery: compactRecoveryResults,
  };
}

// Verify both members of the contrasting histories, including the passing
// member. For synthetic triggers only check the public precondition on real traces.
async function replayChecks(g, replay, contrasts, hits, transfer, names, inferred) {
  const examples = [];
  for (const [method, { hits: found }] of Object.entries(hits)) {
    for (const [mutation, path] of Object.entries(found)) {
      const { mismatch } = await replay(g, path, { mutation });
      assert.deepEqual(mismatch.path, path);
      examples.push({ method, mutation, path });
    }
  }
  let count = 0;
  const pairs = [];
  for (const [id, site] of Object.entries(inferred.sites))
    for (const { fit } of Object.values(site.fits)) {
      if (!fit.steps.length) continue;
      const pair = contrasts.pairs[count++];
      const mutation = names[id];
      for (const r of pair) {
        const { mismatch } = await replay(g, r.path, { mutation });
        assert.equal(!!mismatch, r.value);
        if (mismatch) assert.deepEqual(mismatch.path, r.path);
        pairs.push({ mutation, path: r.path, mismatch });
      }
    }
  const triggers = [];
  for (const result of Object.values(transfer.results))
    for (const cases of Object.values(result.examples))
      for (const c of cases) {
        const { mismatch, log } = await replay(g, c.path, { log: true });
        assert.equal(mismatch, null);
        const [kind, action, dirty, redo, x, y] = c.condition.split('/');
        const before = log.at(-2).actual.state;
        assert.equal(c.path.at(-1), action);
        assert.equal(Number(before.dirty), Number(dirty));
        assert.equal(Number(before.redo), Number(redo));
        if (kind === 'count') assert.ok(c.path.slice(0, -1).filter((a) => a === x).length >= Number(y));
        else assert.deepEqual(c.path.slice(-3, -1), [x, y]);
        triggers.push({ ...c, before });
      }
  return { examples, pairs, triggers };
}
