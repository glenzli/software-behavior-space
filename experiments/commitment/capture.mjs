import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { original } from '../../src/closure/source.mjs';
import { extractEffect } from '../../src/commitment/frontend.mjs';
import { readAttempt, sensors } from '../../src/commitment/obligations.mjs';
import { sha256 } from '../recognition/judge/slices.mjs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { pin, readBoundary } from './boundary.mjs';
import { faults, environments, inspect } from './protocol.mjs';
import { prepare } from './native.mjs';
import { localProbe, verifyLocal } from './local.mjs';

const root = new URL('../../', import.meta.url);
const code = [
  'scripts/commitment.mjs', 'src/transfer/challenge.mjs', 'src/feedback/typescript/frontend.mjs',
  ...['frontend', 'callers', 'source'].map(name => 'src/closure/' + name + '.mjs'),
  ...['frontend', 'obligations'].map(name => 'src/commitment/' + name + '.mjs'),
  ...['bindings', 'index', 'scan'].map(name => 'experiments/recognition/ts/' + name + '.mjs'),
  ...['fixtures', 'slices'].map(name => 'experiments/recognition/judge/' + name + '.mjs'),
  ...['boundary', 'local', 'native', 'protocol', 'capture'].map(name => 'experiments/commitment/' + name + '.mjs'),
];

export function bindTools(paths) {
  return Object.fromEntries(paths.map(path => [path, sha256(readFileSync(new URL(path, root)))]));
}

const assumptions = [
  'One stable workspace generation, target, candidate and payload. No other writers or reentry. Rejected commands have no future effects except in the separate delayed schedule.',
  'Absent initially. Count new installations rather than commands. append always installs. ensure installs only once for that binding.',
  'One observed failure site or a clean run. After a rejected outer attempt the same intent is replayed once without an injected failure.',
  'The local counter adds one for each completed apply effect. Controlled injection before/after is not evidence of live reachability.',
  'The separate continuation uses a fixed patch, fresh simulated revisions and the pinned equality, history and state update code.',
  'Only the controlled model is closed over the declared labels. No network, native command, real application state or React UI is executed.',
];

function envelope(version, ir, records, local, delayed) {
  const sources = pin(version);
  assert(ir.sourceSHA === sources.sourceSHA && ir.version === version
    && ir.sourceReceipt.origin.revision === sources.revision && ir.authority === 'SYNTAX_ONLY', 'STALE_SOURCE');
  if (version === 'book2') verifyLocal(local);
  else assert.equal(local, null);
  const counts = inspect(ir, records);
  // The visible observations, even those of the second attempt, are identical
  // to beforeCommit. The first invocation still owns a possible late write.
  const expected = Object.fromEntries(environments.map(sink => {
    const attempts = records.find(r => r.fault === 'beforeCommit' && r.sink === sink).attempts;
    const events = sink === 'append' ? ['commit'] : [];
    return [sink, { attempts, late: { fromAttempt: 0, afterAttempt: 1, events },
      externalCount: 1 + events.length, localCount: 1 }];
  }));
  assert.deepEqual(delayed, expected, 'DELAYED_EFFECT_MISMATCH');
  const payload = { format: 'sbs.controlled-effects/1', sources, ir, assumptions, records, counts, local,
    delayed, tools: bindTools(code), liveRuntime: 'UNKNOWN' };
  return { ...payload, seal: jsonDigest(payload) };
}

export function audit(version, saved) {
  const verified = envelope(version, saved.ir, saved.records, saved.local, saved.delayed);
  assert.equal(jsonDigest(saved), jsonDigest(verified), 'STALE_OR_INVALID_RECORD');
  return verified;
}

export async function capture(version, mark = () => {}) {
  const bytes = original(version);
  const parts = readBoundary(version);
  mark('readGit');
  const ir = extractEffect(bytes);
  mark('frontend');
  const run = prepare(bytes);
  mark('prepareFixture');
  const records = [];
  for (const sink of environments) for (const fault of faults) {
    records.push({ sink, fault, attempts: await run({ sink, fault, repeat: true }) });
  }
  const delayed = {};
  for (const sink of environments) delayed[sink] = await run({ sink, fault: 'delayed', repeat: true });
  mark('runFixture');
  const local = version === 'book2' ? await localProbe(bytes, parts) : null;
  mark('localContinuation');
  const doc = envelope(version, ir, records, local, delayed);
  mark('verifyTraces');
  return doc;
}

// Replay the joint obstruction only. Never sample a live service or promote
// these observations to a guarantee about delivery or storage outside the VM.
export async function probe(doc, proof, verdicts, name) {
  assert(['append', 'ensure', 'eligibility-append', 'eligibility-ensure'].includes(name), 'UNSUPPORTED_PROBE');
  const decision = verdicts[name];
  const pair = decision.withoutOutstanding?.obstruction ?? decision.prefixOnly.obstruction;
  assert(pair?.length === 2, 'NO_PAIR_IN_THIS_PROJECTION');
  const bytes = original(doc.ir.version);
  readBoundary(doc.ir.version);
  assert.equal(jsonDigest(extractEffect(bytes)), jsonDigest(doc.ir), 'STALE_SOURCE');
  const run = prepare(bytes);
  const records = [];
  const sink = name.replace(/^eligibility-/, '');
  for (const fault of pair) {
    const recorded = await run({ sink, fault, repeat: true });
    const expected = fault === 'delayed' ? doc.delayed[sink]
      : doc.records.find(row => row.sink === sink && row.fault === fault).attempts;
    assert.deepEqual(recorded, expected, 'PROBE_DRIFT');
    records.push({ fault, ...(fault === 'delayed' ? recorded : { attempts: recorded }) });
  }
  // Look beyond the request's permitted reads. A separator for this pair is
  // only a candidate. The full policy still needs a fresh projection check.
  const [a, b] = records.map(row => ({ ...readAttempt(row.attempts[0]).read, outstanding: !!row.late }));
  const distinguish = [...sensors, 'outstanding'].filter(k => a[k] !== b[k]);
  return { checked: true, authority: 'CONTROLLED_REPLAY', liveRuntime: 'UNKNOWN',
    claim: name, evidence: doc.seal, proof: proof.seal, distinguish, records };
}
