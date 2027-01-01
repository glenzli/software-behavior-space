import assert from 'node:assert/strict';
import { jsonDigest } from '../transfer/challenge.mjs';

const positive = value => Number.isSafeInteger(value) && value > 0;
const position = value => positive(value?.line) && positive(value?.column)
  ? { line: value.line, column: value.column } : null;
const samePosition = (left, right) => left?.line === right?.line && left?.column === right?.column;

function storage(value) {
  const origin = position(value?.origin);
  if (!origin || !['map', 'set'].includes(value.family)) return null;
  const { family, mode } = value;
  const imported = position(value.import), outer = position(value.outer);
  if (!['native-constructor', 'fresh-object-member', 'react-ref', 'local-map-get-or-fresh'].includes(mode)
    || (mode === 'react-ref' && !imported) || (mode === 'local-map-get-or-fresh' && !outer)) return null;
  return { family, mode, origin, binding: position(value.binding), import: imported, outer };
}

function sameOrigin(left, right) {
  // Alias declarations can differ while their construction origin is the same.
  return left && right && left.family === right.family && left.mode === right.mode
    && samePosition(left.origin, right.origin) && samePosition(left.import, right.import)
    && samePosition(left.outer, right.outer);
}

function keyHelper(key) {
  if (!Array.isArray(key?.keyDependencies)) return null;
  const matching = key.keyDependencies.filter(dep => dep.role === 'tuple-helper');
  return matching.length === 1 ? position(matching[0]) : null;
}

function compareHelper(left, right) {
  if (!left || !right) return 'unknown';
  return samePosition(left, right) ? 'same' : 'different';
}

export function neighbors(record, certificate) {
  assert.equal(certificate.format, 'sbs.recognition-certificate/1');
  assert.equal(certificate.id, record.id);
  assert.equal(certificate.recordDigest, jsonDigest(record), '证书的来源绑定不同');
  assert(Array.isArray(certificate.sites));
  const sites = record.sites;
  if (sites) {
    assert.equal(sites.length, certificate.sites.length);
    assert(sites.every((site, i) => site.line === certificate.sites[i].line), '证书站点次序不同');
  }
  const source = typeof record.file === 'string' && /^[a-f0-9]{40}$/.test(record.revision)
    ? { file: record.file, revision: record.revision } : null;

  return certificate.sites.map(({ line }, index) => {
    const site = sites?.[index];
    const candidate = source && position(site) ? storage(site.testStorage) : null;
    const checks = [], registrations = [];
    const helper = keyHelper(site);
    if (candidate) {
      for (const [i, other] of sites.entries()) {
        const at = position(other);
        if (i === index || !at) continue;
        const check = { ...at, guard: other.guard, verdict: certificate.sites[i].verdict };
        if (sameOrigin(candidate, storage(other.testStorage))) {
          checks.push({ ...check, sameKeyHelper: compareHelper(helper, keyHelper(other)) });
        }
        const write = position(other.write);
        if (write && sameOrigin(candidate, storage(other.writeStorage))) {
          registrations.push({ check, write: { ...write, op: other.write.op }, gap: other.gap,
            reason: other.reason ?? null, blockers: other.blockers ?? [], protection: other.protection ?? null,
            release: { kind: other.release, at: position(other.releaseAt), chain: position(other.releaseChain) },
            sameKeyHelper: compareHelper(helper, keyHelper(other.writeKey)) });
        }
      }
    }
    // The inventory covers recorded checks and paired writes in this file.
    // A lexical origin can denote different instances during execution.
    return { line, column: position(site)?.column ?? null, source, global: 'UNKNOWN', storage: candidate,
      coverage: candidate ? 'lexical-candidates' : 'no-storage-origin', checks, registrations,
      unqualifiedRegistrations: registrations.filter(row => row.check.verdict !== 'QUALIFIED') };
  });
}
