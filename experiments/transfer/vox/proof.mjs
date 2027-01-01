import assert from 'node:assert/strict';

export const domain = {
  timelineMax: 14_400_000,
  rateMin: 8_000,
  rateMax: 384_000,
  pcmByteMax: 128 * 1024 * 1024,
  pcmBytesPerFrameMin: 2,
  frameMin: 1,
  frameMax: 67_108_864,
};

export const sourceForms = {
  vox: { gate: 'Replace', rejectComparison: '>', productBits: 128, subtract: 'ordered-u64' },
  wave: { gate: 'Replace', rejectComparison: '>', productBits: 64, subtract: 'saturating-u64' },
};

export function certificate() {
  const frames = BigInt(domain.frameMax);
  const rate = BigInt(domain.rateMax);
  const max = BigInt(domain.timelineMax);
  return {
    domain,
    terms: ['frames * 1000', '(end - start) * rate'],
    lhsMax: String(frames * 1000n),
    rhsMax: String(max * rate),
    roundingNumeratorMax: String(frames * 1000n + rate / 2n),
    u64Max: String((1n << 64n) - 1n),
    acceptance: 'mode != Replace || lhs <= rhs',
    rejection: 'mode == Replace && lhs > rhs',
  };
}

export function verifyCertificate(claim, forms) {
  assert.deepEqual(forms, sourceForms);
  assert.deepEqual(claim, certificate());
  const cap = BigInt(claim.u64Max);
  assert.equal(BigInt(claim.domain.frameMax),
    BigInt(claim.domain.pcmByteMax) / BigInt(claim.domain.pcmBytesPerFrameMin));
  // Nonnegative interval multiplication is monotone in both operands.
  // Ordered nonnegative inputs ensure subtraction lands in [0, timelineMax].
  assert.ok(BigInt(claim.lhsMax) <= cap && BigInt(claim.rhsMax) <= cap);
  assert.ok(BigInt(claim.roundingNumeratorMax) <= cap && claim.domain.rateMin > 0);
  return claim;
}

const within = (value, min, max) => Number.isSafeInteger(value) && min <= value && value <= max;

export function domainFailure({ mode, frames, rate, start, end }) {
  if (!['Replace', 'Overlay', 'Insert'].includes(mode)) return 'mode';
  if (!within(start, 0, domain.timelineMax) || !within(end, 0, domain.timelineMax)) return 'timeline';
  if (start > end) return 'ordered-range';
  if (!within(rate, domain.rateMin, domain.rateMax)) return 'rate';
  if (!within(frames, domain.frameMin, domain.frameMax)) return 'frame-bound';
  return null;
}

export function infer(input) {
  const unknown = domainFailure(input);
  if (unknown !== null) return { id: input.id, status: 'unknown', reason: unknown };
  const [frames, rate, start, end] = ['frames', 'rate', 'start', 'end'].map(key => BigInt(input[key]));
  const width = end - start;
  const lhs = frames * 1000n;
  const rhs = width * rate;
  const quantized = (lhs + rate / 2n) / rate;
  const display = quantized > 0n ? quantized : 1n;
  const replaces = input.mode === 'Replace';
  const accepted = !replaces || lhs <= rhs;
  const reject = replaces && lhs > rhs;
  assert.equal(accepted, !reject);

  // The test mutant replaces frame precision with displayed integer milliseconds.
  const roundedAccepted = !replaces || display <= width;
  if (replaces && width >= 1n) {
    const roundupCutoff = rhs + (rate + 1n) / 2n;
    assert.equal(!accepted && roundedAccepted, rhs < lhs && lhs < roundupCutoff);
  }
  const decision = !replaces ? 'budget-bypass' : display === width ? 'refine-frames'
    : display < width ? 'accept-from-display' : 'reject-from-display';
  if (decision === 'accept-from-display') assert.ok(accepted);
  if (decision === 'reject-from-display') assert.ok(reject);
  return { id: input.id, status: 'observed', display: Number(display), accepted, roundedAccepted, decision };
}
