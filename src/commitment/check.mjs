import assert from 'node:assert/strict';

function fields(value, names, message) {
  assert(value !== null && typeof value === 'object'
    && [Object.prototype, null].includes(Object.getPrototypeOf(value)), message);
  const keys = Reflect.ownKeys(value);
  assert(keys.every(key => typeof key === 'string'), message);
  assert.deepEqual(keys.sort(), [...names].sort(), message);
}

function list(value, min, max, message) {
  assert(Array.isArray(value) && value.length >= min && value.length <= max
    && Object.keys(value).length === value.length, message);
}

function distinctStrings(values, message) {
  assert([...values].every(value => typeof value === 'string') && new Set(values).size === values.length, message);
}

function validate(problem) {
  fields(problem, ['sensors', 'actions', 'rows'], 'invalid commitment problem fields');
  const { sensors, actions, rows } = problem;
  list(sensors, 0, 8, 'invalid sensor count');
  list(actions, 1, 8, 'invalid action count');
  list(rows, 1, 64, 'invalid row count');
  distinctStrings(sensors, 'invalid or repeated sensor');
  distinctStrings(actions, 'invalid or repeated action');
  for (const row of rows) {
    fields(row, ['id', 'read', 'verdict'], 'invalid input row fields');
    list(row.read, sensors.length, sensors.length, 'invalid sensor reading count');
    list(row.verdict, actions.length, actions.length, 'invalid verdict count');
    assert([...row.read].every(value => typeof value === 'boolean'), 'sensor readings must be boolean');
    assert([...row.verdict].every(value => ['YES', 'NO', 'UNKNOWN'].includes(value)), 'unsupported action verdict');
  }
  distinctStrings(rows.map(row => row.id), 'invalid or repeated row ID');
}

function profile({ sensors, actions, rows }, mask) {
  const observed = sensors.flatMap((_, index) => mask & (1 << index) ? [index] : []);
  const groups = new Map();
  for (const [index, row] of rows.entries()) {
    const signature = observed.map(sensor => row.read[sensor] ? '1' : '0').join('');
    if (!groups.has(signature)) groups.set(signature, []);
    groups.get(signature).push(index);
  }
  const blocks = [...groups.values()].map(members => {
    const certain = [], possible = [];
    for (const action of actions.keys()) {
      if (members.every(row => rows[row].verdict[action] === 'YES')) certain.push(action);
      if (members.every(row => rows[row].verdict[action] !== 'NO')) possible.push(action);
    }
    return { members, certain, possible };
  });
  if (blocks.some(block => block.possible.length === 0)) return { blocks, status: 'UNSAT' };
  return { blocks, status: blocks.every(block => block.certain.length > 0) ? 'SAT' : 'UNKNOWN' };
}

export function verify(problem, certificate) {
  validate(problem);
  fields(certificate, ['profiles', 'minimal'], 'invalid commitment certificate fields');
  const count = 1 << problem.sensors.length;
  list(certificate.profiles, count, count, 'profile coverage differs');
  const feasible = [];
  for (let mask = 0; mask < count; mask++) {
    const entry = certificate.profiles[mask];
    fields(entry, ['mask', 'status', 'blocks'], 'invalid profile fields');
    assert.equal(entry.mask, mask, 'profiles must be in numeric mask order');
    const expected = profile(problem, mask);
    const message = `blocks differ at mask ${mask}`;
    list(entry.blocks, expected.blocks.length, expected.blocks.length, message);
    for (const [index, block] of expected.blocks.entries()) {
      const checked = entry.blocks[index];
      fields(checked, ['members', 'certain', 'possible'], message);
      for (const key of Object.keys(block)) assert.deepEqual(checked[key], block[key], message);
    }
    assert.equal(entry.status, expected.status, `status differs at mask ${mask}`);
    if (expected.status === 'SAT') feasible.push(mask);
  }
  const minimal = feasible.filter(mask => !feasible.some(other => mask !== other && (mask & other) === other));
  assert.deepEqual(certificate.minimal, minimal, 'inclusion-minimal masks differ');
  return true;
}
