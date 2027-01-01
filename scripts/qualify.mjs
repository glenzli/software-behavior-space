import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { jsonDigest } from '../src/transfer/challenge.mjs';
import { parseContract } from '../src/compile/constraints.mjs';
import { native, prepare, pull, verifySeal } from '../experiments/qualification/seal.mjs';
import { anchorReport, collect, compare } from '../experiments/qualification/audit.mjs';
import { inspect } from '../experiments/qualification/region.mjs';

const archive = fileURLToPath(new URL('../experiments/qualification/evidence/', import.meta.url));
const load = (dir, name) => parseContract(readFileSync(join(dir, name + '.json'), 'utf8'), 4_000_000);
const save = (dir, name, data) => writeFileSync(join(dir, name + '.json'),
  JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });

function lock(dir) {
  mkdirSync(dir);
  const data = prepare();
  const anchor = verifySeal(data, jsonDigest(data));
  save(dir, 'sealed', data);
  return { anchor, selected: Object.fromEntries(Object.entries(data.estimates).map(([name, part]) =>
    [name, part.decision.selected])) };
}

function capture(dir, stage, anchor) {
  assert.match(anchor, /^[a-f0-9]{64}$/);
  assert(!existsSync(join(dir, stage + '.json')), '不覆盖已有观察');
  const data = load(dir, 'sealed');
  if (stage === 'judge') assert(existsSync(join(dir, 'online.json')), '先独立保存选择性复采结果');
  const result = collect(data, anchor, stage);
  save(dir, stage, result);
  return { stage, digest: jsonDigest(result), calls: Object.values(result.trials).map(t => t.run.calls) };
}

async function verify(live) {
  const anchors = load(archive, 'anchors');
  const data = load(archive, 'sealed'), online = load(archive, 'online'), judge = load(archive, 'judge');
  const review = load(archive, 'review');
  assert.deepEqual(anchorReport(data, online, judge, review), anchors, '与发布的源和记录不符');
  const score = compare(data, anchors.sealed, online, judge);
  if (live) {
    const { text, cuts } = pull(data.spec.seed);
    assert.deepEqual(cuts, data.cuts);
    assert.deepEqual(native(text.old, data.spec.rows).observations, data.old.run.observations);
    const selected = collect(data, anchors.sealed, 'online');
    const cold = collect(data, anchors.sealed, 'judge');
    for (const name of data.spec.targets) {
      assert.deepEqual(selected.trials[name].run.observations, online.trials[name].run.observations);
      assert.deepEqual(cold.trials[name].run.observations, judge.trials[name].run.observations);
    }
    assert.deepEqual(compare(data, anchors.sealed, selected, cold), score);
  }
  const { verifyReview } = await import('../experiments/qualification/review.mjs');
  return { live, score, regions: inspect(data, anchors.sealed, online), checks: await verifyReview(review) };
}

async function main(argv) {
  const [command, dir, anchor] = argv;
  if (argv.length === 1) {
    if (command === '--verify' || command === '--replay') return verify(command === '--replay');
    if (command === '--measure') return (await import('../experiments/qualification/review.mjs')).measure();
  }
  if (argv.length === 2 && command === '--seal') return lock(dir);
  if (argv.length === 3) {
    if (command === '--online' || command === '--judge') return capture(dir, command.slice(2), anchor);
    if (command === '--region') return inspect(load(dir, 'sealed'), anchor, load(dir, 'online'));
    if (command === '--compare') return compare(load(dir, 'sealed'), anchor, load(dir, 'online'), load(dir, 'judge'));
  }
  throw Error('用法为 --seal NEW_DIR | --online|--region|--judge|--compare DIR SHA256 | --verify | --replay | --measure');
}

try {
  const result = await main(process.argv.slice(2));
  console.log(JSON.stringify(result, null, 2));
  if (result.score && Object.values(result.score).some(c => !c.transportValid)) process.exitCode = 1;
  if (process.argv[2] === '--compare' && Object.values(result).some(c => !c.transportValid)) process.exitCode = 1;
} catch (error) {
  console.error('本轮资格检查未完成。' + error.message);
  process.exitCode = 1;
}
