import assert from 'node:assert/strict';
import { num, sameTokens, sha, tokens } from './source.mjs';

export const supportTypes = ['Result', 'Failure', 'display', 'error', 'fail'];
export const dependencies = {
  grid: ['Imposition', 'Content', ...supportTypes],
  um: supportTypes,
  fit_grid: ['um', ...supportTypes],
  select_copies: ['Imposition', 'Content', ...supportTypes],
  ProjectStage: ['stageMethods', 'stageDrop', ...supportTypes],
};

const readString = token => {
  assert.match(token, /^"/);
  return JSON.parse(token);
};

function shell(subject, reference, allow) {
  if (!subject || !reference || subject.tokens.length !== reference.tokens.length
    || JSON.stringify(subject.attrs) !== JSON.stringify(reference.attrs)) return false;
  return subject.tokens.every((token, index) =>
    token === reference.tokens[index] || allow(index, token));
}

function locationOf(parts, pattern) {
  return parts.flatMap((value, i) => pattern[0] === value
    && pattern.every((part, position) => part === parts[i + position]) ? [i] : []);
}

function gridShape(subject, reference) {
  const range = locationOf(reference.tokens, ['(', '1', '..=', '8', ')', '.', 'contains']);
  const error = locationOf(reference.tokens, ['Err', '(', 'fail', '(']);
  assert.equal(range.length, 2);
  assert.equal(error.length, 1);
  const integers = new Set(range.flatMap(i => [i + 1, i + 3]));
  const strings = new Set([error[0] + 4, error[0] + 6]);
  if (!shell(subject, reference, (i, token) =>
    (integers.has(i) && /^\d[\d_]*$/.test(token) && num(token) <= 255)
    || (strings.has(i) && /^"/.test(token)))) return null;
  return {
    bounds: range.map(i => [num(subject.tokens[i + 1]), num(subject.tokens[i + 3])]),
    code: readString(subject.tokens[error[0] + 4]),
    message: readString(subject.tokens[error[0] + 6]),
  };
}

function umShape(subject, reference) {
  const multiply = locationOf(reference.tokens, ['scaled', '=', 'value', '*']);
  const epsilon = locationOf(reference.tokens, ['abs', '(', ')', '>']);
  const error = locationOf(reference.tokens, ['Err', '(', 'fail', '(']);
  assert.equal(multiply.length, 1);
  assert.equal(epsilon.length, 1);
  assert.equal(error.length, 1);
  const float = new Set([multiply[0] + 4, epsilon[0] + 4]);
  const strings = new Set([error[0] + 4, error[0] + 6]);
  if (!shell(subject, reference, (i, token) =>
    (float.has(i) && /^\d[\d_]*\.\d[\d_]*(?:[Ee][+-]?\d[\d_]*)?$/.test(token)
        && Number.isFinite(num(token)) && num(token) <= 1e8)
    || (strings.has(i) && /^"/.test(token)))) return null;
  return {
    scale: num(subject.tokens[multiply[0] + 4]), epsilon: num(subject.tokens[epsilon[0] + 4]),
    code: readString(subject.tokens[error[0] + 4]), message: readString(subject.tokens[error[0] + 6]),
  };
}

export function observe(subjects, baseline, unit) {
  if (!subjects[unit]) return { profile: null, reason: 'source subject missing' };
  if (!Object.hasOwn(dependencies, unit)) return { profile: null, reason: 'upstream Shape calls and whole-plan effects are outside this fixture' };
  const deps = dependencies[unit].filter(name => name !== 'um');
  if (!deps.every(name => sameTokens(subjects[name], baseline[name]))) {
    return { profile: null, reason: 'fixture type, error boundary, or referenced body left the fixed support envelope' };
  }
  if (unit === 'grid') {
    const shape = gridShape(subjects.grid, baseline.grid);
    if (shape) return { profile: 'grid', shape };
  } else if (unit === 'um' || unit === 'fit_grid') {
    const shape = umShape(subjects.um, baseline.um);
    if (shape && (unit === 'um' || sameTokens(subjects.fit_grid, baseline.fit_grid))) return { profile: unit, shape };
  } else if (sameTokens(subjects[unit], baseline[unit])) {
    return { profile: unit };
  }
  return { profile: null, reason: 'unsupported source structure or unchecked external call' };
}

export function modifiedDrop(subject) {
  const candidate = subject.code.replace('let _ = fs::remove_dir_all(&self.staging_root);', '');
  assert.notEqual(candidate, subject.code);
  return { ...subject, source: sha(candidate), code: candidate, tokens: tokens(candidate).map(token => token.value) };
}

export const ok = value => ({ status: 'ok', value });
export const err = (code, message) => ({ status: 'error', code, message });
const observed = result => ({ return: result, effects: [] });

const binary64 = value => {
  const bytes = new ArrayBuffer(8);
  new DataView(bytes).setFloat64(0, value);
  return { f64: new DataView(bytes).getBigUint64(0).toString(16).padStart(16, '0') };
};

function round(value) {
  if (!Number.isFinite(value) || Number.isInteger(value)) return value;
  const integral = Math.trunc(value);
  return Math.abs(value - integral) >= 0.5 ? integral + Math.sign(value) : integral;
}

export function pathPrediction(unit, input, shape, boundary) {
  if (unit === 'grid') {
    const args = [input.columns, input.rows];
    const first = { pattern: 'neither axis', result: args.every(value => value === null) };
    const tests = [first];
    if (first.result) return { path: { algorithm: 'rust-grid-match/v1', args, tests, boundary }, predicted: observed(ok(null)) };
    const paired = { pattern: 'both axes present', result: args.every(value => value !== null) };
    tests.push(paired);
    if (paired.result) {
      for (const [index, limits] of shape.bounds.entries()) {
        const [min, max] = limits;
        const test = { predicate: 'inclusive', axis: index, limits, result: min <= args[index] && args[index] <= max };
        tests.push(test);
        if (!test.result) break;
      }
      if (tests.at(-1).result) return { path: { algorithm: 'rust-grid-match/v1', args, tests, boundary }, predicted: observed(ok(args)) };
    }
    const rejection = err(shape.code, shape.message);
    return { path: { algorithm: 'rust-grid-match/v1', args, tests, rejection, boundary }, predicted: observed(rejection) };
  }
  if (unit === 'um') {
    const value = input.mm === 'positiveInfinity' ? Infinity : input.mm;
    const scaled = value * shape.scale;
    const rounded = round(scaled);
    const finite = Number.isFinite(value);
    const tests = [{ predicate: 'finite-input', result: finite }];
    if (finite) {
      const discrepancy = Math.abs(scaled - rounded);
      tests.push({ predicate: 'over-epsilon', epsilon: shape.epsilon, compared: binary64(discrepancy),
        result: discrepancy > shape.epsilon });
    }
    const rejection = !finite || tests[1].result ? err(shape.code, shape.message) : null;
    const path = { algorithm: 'rust-round-to-integral/v1', value: binary64(value), scale: shape.scale,
      scaled: binary64(scaled), tests, boundary, ...(rejection && { rejection }) };
    return { path, predicted: observed(rejection ?? ok(binary64(rounded))) };
  }
  return {};
}
