import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { parseContract } from '../../src/compile/constraints.mjs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { qualify, check } from '../../src/recognize/index.mjs';
import { neighbors } from '../../src/recognize/neighbors.mjs';
import { probes } from '../../src/recognize/probes.mjs';
import { challenge } from './challenge.mjs';
import * as typescript from './ts/index.mjs';
import * as shadow from './shadow/index.mjs';

const root = new URL('../../', import.meta.url);
export const json = path => parseContract(readFileSync(path, 'utf8'), 8_000_000);
export const defaults = () => json(new URL('./contract.json', import.meta.url));
const format = 'sbs.recognition-bundle/1';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// Pin the rules and frontends separately from the manual table and the execution judge.
export function program(study = false) {
  const base = 'experiments/recognition/';
  const paths = ['scripts/recognize.mjs', 'src/compile/constraints.mjs', 'src/compile/ir.mjs',
    'src/transfer/challenge.mjs', base + 'pipeline.mjs', base + 'challenge.mjs'];
  const directories = ['src/recognize/', base + 'ts/', base + 'shadow/'];
  if (study) {
    paths.push(...['compare.mjs', 'confront.mjs', 'study.mjs', 'manual.json', 'contract.json', 'PROTOCOL.md'].map(p => base + p));
    directories.push(base + 'judge/', base + 'cross/');
  }
  for (const dir of directories) {
    for (const file of readdirSync(new URL(dir, root))) {
      if (file.endsWith('.mjs') && !file.endsWith('test.mjs')) paths.push(dir + file);
    }
  }
  return Object.fromEntries(paths.sort().map(p => [p, sha(readFileSync(new URL(p, root)))]));
}

export function meter(times, key, run) {
  const at = performance.now();
  const value = run();
  times[key] = performance.now() - at;
  return value;
}

export function bindInputs(ts, qt) {
  // Compiler and applicability assumptions are part of an issued claim,
  // independently of the particular source statements that were recognized.
  const context = { compiler: ts.compiler, assumptions: ts.assumptions };
  return [...ts.records.map(record => ({ ...record, context })), qt.record];
}

export async function inputs() {
  const ts = await typescript.verify();
  const qt = await shadow.verify();
  return { ts, qt, records: bindInputs(ts, qt) };
}

function binding(records, contract) {
  const ids = records.map(r => r.id);
  assert(ids.every(id => typeof id === 'string' && id.length) && new Set(ids).size === ids.length);
  return { rules: jsonDigest(program()), records: records.map(jsonDigest), contract: jsonDigest(contract),
    scope: contract.environment, frontend: records.find(record => record.context)?.context ?? null };
}

function sharing(records, certificates) {
  return records.map((record, i) => neighbors(record, certificates[i]).map((row, j) => ({
    ...row, probes: probes(record, record.sites?.[j], certificates[i].sites[j], row),
  })));
}

function verifyRows(records, contract, certificates, related) {
  assert(Array.isArray(certificates) && certificates.length === records.length, '缺少来源证书');
  for (const [i, record] of records.entries()) {
    assert.notEqual(check(record, contract, certificates[i]), false, '前提证书不成立');
  }
  assert.deepEqual(related, sharing(records, certificates), '同一存储来源的其他访问发生变化');
}

export function issue(records, contract, ms = {}) {
  const inputs = meter(ms, 'binding', () => binding(records, contract));
  const certificates = meter(ms, 'qualification', () => records.map(record => qualify(record, contract)));
  const related = meter(ms, 'sharing', () => sharing(records, certificates));
  const directions = meter(ms, 'challenge', () => challenge(records, contract, certificates));
  const bundle = meter(ms, 'envelope', () => {
    const body = { format, inputs, certificates, related, directions };
    return { ...body, seal: jsonDigest(body) };
  });
  meter(ms, 'check', () => verifyRows(records, contract, certificates, related));
  return bundle;
}

// The caller supplies the desired contract, independently of the submitted certificate.
export function validate(records, contract, envelope) {
  const { seal, ...body } = envelope;
  assert.equal(body.format, format);
  assert.deepEqual(Object.keys(body).sort(), ['certificates', 'directions', 'format', 'inputs', 'related']);
  assert.equal(jsonDigest(body), seal, '证书摘要不同');
  assert.deepEqual(body.inputs, binding(records, contract), '源码、程序或验收域改变');
  verifyRows(records, contract, body.certificates, body.related);
  assert.deepEqual(challenge(records, contract, body.certificates), body.directions);
  return true;
}

// A name proposes a comparison only. No old certificate is imported here.
// Always re-establish both ends and refuse ambiguous/missing matches.
export function changes(records, certificates) {
  const result = [], prior = new Map();
  for (const [i, record] of records.entries()) {
    if (!record.sites || !record.file || !record.repo) continue;
    const family = JSON.stringify([record.repo, record.file]);
    const now = { record, sites: new Map() };
    const before = prior.get(family);
    for (const [n, site] of record.sites.entries()) {
      const claim = certificates[i].sites[n];
      assert.equal(site.line, claim.line);
      const owner = site.owner || null;
      if (!now.sites.has(owner)) now.sites.set(owner, []);
      now.sites.get(owner).push({ site, claim });
    }
    prior.set(family, now);
    if (!before) continue;
    const comparisons = [];
    const owners = new Set([...before.sites.keys(), ...now.sites.keys()]);
    for (const owner of owners) {
      const a = before.sites.get(owner) ?? [], b = now.sites.get(owner) ?? [];
      if (![...a, ...b].some(x => x.claim.verdict === 'QUALIFIED')) continue;
      const item = { owner, from: a.map(x => x.site.line), to: b.map(x => x.site.line) };
      const pair = owner && a.length === 1 && b.length === 1
        && [a[0], b[0]].every(x => x.claim.verdict === 'QUALIFIED');
      if (!pair) {
        comparisons.push({ ...item, status: 'UNKNOWN' });
        continue;
      }
      const same = key => {
        const x = a[0].claim[key], y = b[0].claim[key];
        return x && y ? (x === y ? 'same-formula' : 'changed') : 'unknown';
      };
      comparisons.push({ ...item, status: 'rechecked', local: same('localDigest'), identity: same('identityDigest'),
        fields: [a[0].site.fields, b[0].site.fields] });
    }
    result.push({ from: before.record.id, to: record.id, comparisons });
  }
  return result;
}

export function summary(records, bundle) {
  return { seal: bundle.seal, records: records.map((record, i) => ({
    id: record.id, revision: record.revision, file: record.file,
    sites: bundle.certificates[i].sites.map(({ line, verdict }, j) => ({
      line, verdict, ...(verdict === 'QUALIFIED' && { related: bundle.related[i][j] }),
    })),
  })), changes: changes(records, bundle.certificates) };
}
