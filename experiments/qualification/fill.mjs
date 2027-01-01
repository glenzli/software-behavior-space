// A separate, post-reveal follow-up. Nothing here changes the preregistered classifier.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { parseContract } from '../../src/compile/constraints.mjs';
import { validate } from './audit.mjs';
import { checkRun, native, pull, verifySeal } from './seal.mjs';
import { resolve } from './plan.mjs';

const read = name => parseContract(readFileSync(new URL('./evidence/' + name + '.json', import.meta.url), 'utf8'));
const program = () => jsonDigest(readFileSync(new URL(import.meta.url), 'utf8'));

export function gaps(data, online, budget) {
  assert(Number.isSafeInteger(budget) && budget >= 0, '补测预算应为非负整数');
  const result = {};
  for (const name of data.spec.targets) {
    const { decision } = data.estimates[name];
    const trial = online.trials[name];
    const checked = resolve(decision, data.old.run.observations, trial.run.observations);
    assert.deepEqual(checked, trial.output);
    assert(checked.eligible, '迁移被否决，先修复模型');
    const unresolved = data.spec.rows.filter((row, i) => checked.rows[i].via === 'unknown');
    result[name] = { inputs: unresolved.slice(0, budget), remaining: unresolved.slice(budget).map(row => row.id) };
    budget -= result[name].inputs.length;
  }
  return result;
}

function baseline() {
  const anchors = read('anchors');
  const data = read('sealed'), online = read('online');
  assert.equal(jsonDigest(online), anchors.online);
  verifySeal(data, anchors.sealed);
  validate(data, anchors.sealed, online, 'online');
  return { data, online, anchors };
}

function capture(budget) {
  const started = new Date().toISOString();
  const { data, online, anchors } = baseline();
  const actions = gaps(data, online, budget);
  const { text, cuts } = pull(data.spec.seed);
  assert.deepEqual(cuts, data.cuts);
  const trials = {};
  for (const [name, { inputs, remaining }] of Object.entries(actions)) {
    trials[name] = { binding: data.estimates[name].binding, remaining,
      run: inputs.length ? native(text[name], inputs) : null };
  }
  const body = { stage: 'post-reveal', sealed: anchors.sealed, online: anchors.online, program: program(),
    started, finished: new Date().toISOString(), budget, trials };
  return { ...body, digest: jsonDigest(body) };
}

export function verifyFill(record) {
  const { digest, ...body } = record;
  assert.equal(digest, jsonDigest(body));
  const { data, online, anchors } = baseline();
  assert.equal(body.program, program());
  assert.equal(body.stage, 'post-reveal');
  assert.equal(body.sealed, anchors.sealed);
  assert.equal(body.online, anchors.online);
  const actions = gaps(data, online, body.budget);
  const judge = read('judge');
  assert.equal(jsonDigest(judge), anchors.judge);
  validate(data, anchors.sealed, judge, 'judge');
  assert.deepEqual(Object.keys(body.trials), Object.keys(actions));
  let selected = 0, extra = 0, unanswered = 0;
  const violations = [];
  for (const [name, { inputs, remaining }] of Object.entries(actions)) {
    const { run, binding } = body.trials[name];
    assert.deepEqual(binding, data.estimates[name].binding);
    assert.deepEqual(remaining, body.trials[name].remaining);
    const actual = judge.trials[name].run;
    selected += online.trials[name].run.calls;
    unanswered += remaining.length;
    if (inputs.length) {
      checkRun(run, inputs, data.cuts[name].pin);
      assert.deepEqual(run.slices, actual.slices);
      extra += run.calls;
      for (const [i, answer] of run.observations.entries()) {
        if (answer.value !== inputs[i].expect) violations.push([name, answer.id]);
      }
    } else assert.equal(run, null);
    const added = new Map(run?.observations.map(row => [row.id, row.value]) ?? []);
    for (const [i, row] of online.trials[name].output.rows.entries()) {
      if (!remaining.includes(row.id)) {
        assert.equal(row.via === 'unknown' ? added.get(row.id) : row.value, actual.observations[i].value);
      }
    }
  }
  return { selected, extra, unanswered, violations };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args.length === 2 && args[0] === '--capture' && /^\d+$/.test(args[1])) {
    console.log(JSON.stringify(capture(Number(args[1])), null, 2));
  } else if (args.length === 1 && args[0] === '--verify') {
    console.log(JSON.stringify(verifyFill(read('fill')), null, 2));
  } else throw Error('用法为 --capture BUDGET | --verify');
}
