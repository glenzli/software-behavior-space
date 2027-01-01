import assert from 'node:assert/strict';
import { isDeepStrictEqual as same } from 'node:util';
import { read, get, digest, evidence } from './archive.mjs';
import { design, check } from './contract.mjs';
import { mixed, records } from './mixed.mjs';
import { learnContinuations, predict } from '../../src/contracts/continuations.mjs';
import { orders } from './orders.mjs';

export const enabled = (p) => [...(!p || p.endsWith('!') ? 'AaBbXx' : 'AaBbXx!')];
const fixed = (w) => !/[ABX]/.test(w) || !/[abx]/.test(w);
function score(model, unseen) {
  let unknown = 0,
    wrong = 0,
    example = null;
  for (const { word, observations } of unseen) {
    const predicted = predict(model, word);
    if (!predicted) unknown++;
    else if (!same(observations, predicted)) {
      wrong++;
      example ??= { word, observations, predicted };
    }
  }
  return { total: unseen.length, unknown, wrong, example };
}

const close = (word) => (word.endsWith('!') ? word : word + '!');
export function explore(run, seed = []) {
  const rounds = [],
    records = [];
  let words = seed.length ? seed : enabled('').map(close);
  const known = new Set();
  while (words.length) {
    if (rounds.length === 10) throw Error('exploration budget exhausted');
    if (words.some((w) => known.has(w))) throw Error('no progress');
    const frames = run(words);
    assert.equal(frames.length, words.length);
    for (const [i, word] of words.entries()) {
      known.add(word);
      records.push({ word, observations: frames[i] });
    }
    const model = learnContinuations(records, enabled);
    rounds.push({ words, missing: model.missing?.length ?? null });
    if (model.kind === 'table' && !model.missing.length) return { model, rounds, train: known.size };
    const needs = model.kind === 'table' ? model.missing : [model.request];
    words = [...new Set(needs.map(close))];
  }
  throw Error('empty exploration');
}

export function fixedSeed() {
  return [...new Set([1, 2, 3].flatMap(mixed).filter(fixed))];
}

// Quantify over all sampled per-step worker orders for each public word.
export function quantify(items, model) {
  const spec = design('latest'),
    groups = new Map();
  let failed = 0;
  for (const { word, observations } of items) {
    const script = word.toUpperCase();
    const samples = observations.map(([busy, results, query]) => ({ busy, results, query }));
    const { verdict } = check(spec, { script, samples });
    assert.ok(['fail', 'pass'].includes(verdict));
    if (verdict === 'fail') failed++;
    if (!groups.has(script)) groups.set(script, { pass: 0, fail: 0, fixedFail: 0 });
    const entry = groups.get(script);
    entry[verdict]++;
    if (fixed(word) && verdict === 'fail') entry.fixedFail++;
  }
  const all = [...groups.values()];
  for (const [script, measured] of groups) {
    const verdict = orders(spec, model, script);
    assert.deepEqual([verdict.pass, verdict.fail], [String(measured.pass), String(measured.fail)]);
  }
  return {
    total: items.length,
    failed,
    words: groups.size,
    always: all.filter((v) => !v.fail).length,
    sometimes: all.filter((v) => v.pass && v.fail).length,
    never: all.filter((v) => !v.pass).length,
    onlyMixed: [...groups].filter(([, v]) => v.fail && !v.fixedFail).map(([script]) => script),
  };
}
export function mixedStudy(dir = evidence) {
  const runs = read(dir, 'mixed-runs');
  const versions = read(evidence, 'protocol').versions.filter((v) => [353, 493].includes(v.n));
  return versions.map(({ sha, n }) => {
    const levels = [];
    for (let depth = 1; depth <= 5; depth++) {
      const batch = runs.batches.find((b) => b.n === n && b.depth === depth);
      assert.equal(batch.sha, sha);
      assert.equal(batch.workload, digest(mixed(depth)));
      levels.push(records(depth, get(dir, 'mixed-' + n + '-' + depth, batch.hash)));
    }
    const train = new Map(
      levels
        .slice(0, 3)
        .flat()
        .map((r) => [r.word, r.observations]),
    );
    const run = (words) =>
      words.map((w) => {
        assert.ok(train.has(w), w);
        return train.get(w);
      });
    const seed = fixedSeed();
    const fit = (words) => ({
      model: learnContinuations(
        words.map((word) => ({ word, observations: train.get(word) })),
        enabled,
      ),
      train: words.length,
    });
    const fits = {
      fixed: fit(seed),
      patched: explore(run, seed),
      active: explore(run),
      all: fit([...train.keys()]),
    };
    for (const entry of Object.values(fits)) {
      entry.held = score(entry.model, levels[4]);
      const seen = score(entry.model, levels.slice(0, 4).flat());
      if (entry !== fits.fixed) assert.deepEqual([seen.wrong, seen.unknown], [0, 0]);
    }
    return { n, fits, counts: levels.map((items) => quantify(items, fits.active.model)) };
  });
}
