import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { here, hash, capture, sourceFiles } from './native.mjs';
import { cases } from './actions.mjs';
import { jobs, compareLink } from './link.mjs';
import { results } from './study.mjs';
import { certify, descriptor } from './proof.mjs';
import { checkClang, linkNative, payloadNative } from './compile.mjs';
import { parameterStudy, checkUpdate } from './partition.mjs';
import { lowerAllocator } from '../../src/behavior/rust-mir.mjs';

export const evidence = join(here, 'evidence');
const artifacts = ['inputs.json.gz', 'traces.json.gz', 'study.json', 'proof.json'];
const drivers = ['mask.cpp', 'store.cpp', 'allocator.rs', 'issuer.rs', 'linked.cpp'];
const stamp = (object) => hash(JSON.stringify(object));
function provenance(captured, link, trial) {
  return {
    format: 'sbs.behavior/1',
    native: stamp(captured),
    linked: stamp(link),
    partition: stamp(trial),
    drivers: Object.fromEntries(drivers.map((file) => [file, hash(readFileSync(join(here, file)))])),
  };
}
function serialize(file, value) {
  const s = JSON.stringify(value, null, file.endsWith('.gz') ? 0 : 2) + '\n';
  return file.endsWith('.gz') ? gzipSync(s, { level: 9 }) : Buffer.from(s);
}
function decode(file, bytes) {
  return JSON.parse(file.endsWith('.gz') ? gunzipSync(bytes) : bytes);
}
function studyOf(inputs, records) {
  const { programs, observedTimers, tokens, link, trial } = inputs;
  for (const k of ['actual', 'changed', 'wrong', 'opaque'])
    assert.deepEqual(lowerAllocator(link[k].mir), link[k].issuer);
  assert.equal(link.actual.source, inputs.source.slice);
  const data = results(programs, records, observedTimers, tokens);
  const linked = compareLink(programs.mask, link.actual.issuer, link.traces);
  const parameters = parameterStudy(programs.store, records.store, trial);
  return { ...data, linked, parameters };
}

// Consume an existing capture verbatim. All derived evidence is recomputed.
// Exclusive creation prevents a fresh run overwriting a prior observation.
export function pack(captured, link, trial, dir) {
  const { samples, ...core } = captured;
  const inputs = { ...core, link, trial, linkedInputs: jobs() };
  const records = Object.fromEntries(
    Object.entries(samples).map(([key, rows]) => {
      const words = cases(key);
      assert.equal(words.length, rows.length);
      return [key, rows.map((stdout, i) => [words[i], stdout])];
    }),
  );
  const study = studyOf(inputs, records);
  const proof = certify(core.programs, link, study.scope.proof);
  const manifest = { ...provenance(captured, link, trial), files: {} };
  mkdirSync(dir, { recursive: true });
  for (const [i, entry] of [inputs, records, study, proof].entries()) {
    const file = artifacts[i],
      buf = serialize(file, entry);
    writeFileSync(join(dir, file), buf, { flag: 'wx' });
    manifest.files[file] = hash(buf);
  }
  writeFileSync(join(dir, 'manifest.json'), serialize('manifest.json', manifest), { flag: 'wx' });
  return manifest;
}
export function read(dir = evidence) {
  const { files, ...identity } = JSON.parse(readFileSync(join(dir, 'manifest.json')));
  assert.deepEqual(Object.keys(files).sort(), [...artifacts].sort());
  const [inputs, records, study, proof] = artifacts.map((file) => {
    const buf = readFileSync(join(dir, file));
    assert.equal(hash(buf), files[file], file + ' checksum');
    return decode(file, buf);
  });
  const { environment, source, programs, observedTimers, tokens, link, trial, linkedInputs } = inputs;
  assert.deepEqual(linkedInputs, jobs());
  const samples = Object.fromEntries(Object.entries(records).map(([k, r]) => [k, r.map((x) => x[1])]));
  assert.deepEqual(
    identity,
    provenance({ environment, source, programs, samples, observedTimers, tokens }, link, trial),
  );
  return { inputs, records, study, proof };
}
export function verify(dir = evidence, { lean = false, source = false } = {}) {
  const { inputs, records, study, proof } = read(dir);
  const { programs, link, trial } = inputs;
  assert.deepEqual(study, studyOf(inputs, records));
  const update = checkUpdate(programs.store, trial.ir);
  const { axioms, ...summary } = proof;
  assert.deepEqual(summary, descriptor(programs, link, study.scope.proof));
  assert.deepEqual(Object.keys(axioms).sort(), [...summary.claims, ...summary.projection.claims].sort());
  for (const deps of Object.values(axioms))
    assert.ok(deps.every((s) => ['propext', 'Quot.sound', 'Classical.choice'].includes(s)));
  const audit = execFileSync('python3', [join(here, 'audit.py'), dir], {
    encoding: 'utf8',
    timeout: 60000,
  }).trim();
  if (source) {
    assert.deepEqual(sourceFiles().source, inputs.source);
    checkClang(programs);
    const { traces, ...expected } = link;
    assert.deepEqual(linkNative(false), expected);
    const { ir, driver, revision, source: mutation } = trial;
    assert.deepEqual(payloadNative(), { ir, driver, revision, source: mutation });
  }
  if (lean) assert.deepEqual(certify(programs, link, study.scope.proof), proof);
  return { audit, lean, source, update };
}
export function fresh() {
  const runs = resolve(here, '../../runs');
  mkdirSync(runs, { recursive: true });
  const dir = mkdtempSync(join(runs, 'behavior-audit-'));
  const record = capture();
  pack(record, linkNative(), payloadNative(record.programs.store), dir);
  return dir;
}
