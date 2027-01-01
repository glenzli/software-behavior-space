import assert from 'node:assert/strict';
import { canonicalJSON, jsonDigest } from '../../../src/transfer/challenge.mjs';

function pins(source) {
  const files = new Map();
  for (const { file, blob, sha256 } of source.sources) {
    const record = { file, status: 'present', blob, sha256 };
    if (files.has(file)) assert.equal(canonicalJSON(files.get(file)), canonicalJSON(record));
    files.set(file, record);
  }
  for (const file of source.absentSources) {
    assert(!files.has(file), '同一来源不能同时存在和缺席');
    files.set(file, { file, status: 'absent' });
  }
  return [...files.values()].sort((a, b) => a.file.localeCompare(b.file));
}

export function sourceDifference(entry, edition, previous) {
  const { source, revision } = entry;
  const last = previous?.source;
  const sameEntry = last?.case === source.case;
  const before = new Map((last?.pins ?? []).map(pin => [pin.file, pin]));
  const after = new Map(edition.pins.map(pin => [pin.file, pin]));
  const changes = [];
  for (const file of [...new Set([...before.keys(), ...after.keys()])].sort()) {
    const old = before.get(file) ?? null;
    const current = after.get(file) ?? null;
    if (canonicalJSON(old) !== canonicalJSON(current)) changes.push({ file, before: old, after: current });
  }
  const samePins = sameEntry && changes.length === 0;
  const sameIR = sameEntry && source.irDigest !== null && source.irDigest === last.irDigest;
  const change = !last ? 'initial' : !sameEntry ? 'different-entry' : samePins ? 'same-pins' : 'different-pins';
  return {
    case: source.case, frontend: source.frontend, repo: source.repo, entry: source.entry, revision: source.revision,
    previousRevision: last?.revision ?? null, plan: source.seals.plan, irDigest: source.irDigest,
    pins: edition.pins, changes, change, samePins, sameIR,
    archivedExtraction: revision.sourceAction, archivedModel: revision.modelAction,
  };
}

function recordedPoints({ revision, first, cold }) {
  return revision.nativePlan.map((sample, index) => {
    const left = first.rows[index], right = cold.rows[index];
    const observed = [left, right].filter(row => row.status === 'observed');
    const chosen = observed.at(-1);
    const digest = chosen ? jsonDigest({ input: sample.input, frames: chosen.frames }) : null;
    const disagreement = observed.some(row => row.agreement === 'differs')
      || observed.length === 2 && canonicalJSON(left.frames) !== canonicalJSON(right.frames);
    const status = disagreement ? 'different' : ['unobserved', 'single', 'paired'][observed.length];
    return { sample: sample.id, input: sample.input, status, trace: digest };
  });
}

export function editionBinding(entry) {
  const { item, revision, first, cold, source } = entry;
  const proof = revision.model.proof;
  const eligible = revision.extraction.ok && revision.extraction.ir.effects.length === 0
    && revision.extraction.analysis?.closed !== false
    && proof?.omittedInputs === '0' && proof.counts.domainUnknown === '0';
  return {
    case: source.case, revision: source.revision, pins: pins(source), points: recordedPoints(entry),
    model: eligible ? jsonDigest({ ir: source.irDigest, case: item.id, contract: item.contract,
      plan: source.seals.plan, proof }) : null,
    observations: jsonDigest({ planned: revision.nativePlan, first: first.rows, cold: cold.rows }),
  };
}

export function nativeWork(edition, source, previous, acceptedSamples, cut) {
  const scoped = edition.points.filter(point => acceptedSamples.has(point.sample));
  const current = new Map(scoped.map(point => [canonicalJSON(point.input), point]));
  const last = previous?.paired ?? [];
  const paired = scoped.filter(point => point.status === 'paired');
  const qualified = [];
  const withheld = [];
  let equalAcrossDifferentPins = 0;
  let differingObservations = 0;
  for (const prior of last) {
    const next = current.get(canonicalJSON(prior.input));
    const opposite = next?.status === 'paired' && next.trace !== prior.trace;
    const equal = next?.status === 'paired' && !opposite;
    if (opposite) differingObservations++;
    if (equal && source.change === 'different-pins') equalAcrossDifferentPins++;
    const points = { input: prior.input, previousSample: prior.sample, currentSample: next?.sample ?? null };
    if (equal && source.samePins && source.sameIR) {
      qualified.push(points);
    } else {
      const reason = !cut.graph ? 'unqualified-current-domain'
        : source.change === 'different-entry' ? 'different-entry'
          : !source.samePins ? 'changed-source-pins'
            : !source.sameIR ? 'different-or-unqualified-ir'
              : next?.status === 'different' || opposite ? 'observed-disagreement' : 'target-point-unconfirmed';
      withheld.push({ ...points, reason });
    }
  }
  const admitted = cut.graph ? BigInt(cut.proof.admittedInputs) : null;
  const pairedInputs = new Set(paired.map(point => canonicalJSON(point.input))).size;
  const report = {
    executed: 0, origin: 'fixed-fifteenth-capture-and-audit',
    previousPaired: last.length, targetPaired: paired.length,
    targetSingle: scoped.filter(point => point.status === 'single').length,
    targetUnobserved: scoped.filter(point => point.status === 'unobserved').length,
    targetDisagreements: scoped.filter(point => point.status === 'different').length,
    targetPlannedPoints: scoped.length, archivedPoints: edition.points.length,
    withoutPairedPointObservation: admitted === null ? null : (admitted - BigInt(pairedInputs)).toString(),
    priorEligible: qualified.length, priorRejected: withheld.length,
    equalAcrossDifferentPins, differingObservations, qualified, withheld,
    meaning: '可沿用项仅为同源码绑定和同一受控输入上的历史轨迹。目标版原件来自该版封存。区间中的端点观测仅覆盖端点。',
  };
  return { paired, report };
}
