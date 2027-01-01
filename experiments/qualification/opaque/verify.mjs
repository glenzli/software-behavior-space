import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseContract } from '../../../src/compile/constraints.mjs';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { verifyFill } from '../fill.mjs';
import { verifySeal } from '../seal.mjs';
import { design, lift } from './index.mjs';

const anchor = '62baea93da8c4b1e075294d3bddc25f0a6c14696707ee0fd40b79bbca02ea28d';
const fillDigest = '613a38ea6289364591bbed23bd66041ed0ae784ccb4b2089dda593878a4f0ade';
const path = new URL('../evidence/fill.json', import.meta.url);
const read = file => parseContract(readFileSync(file, 'utf8'), 4_000_000);

export function independentComparison(rows, observed, representativeIds) {
  const actual = new Map(observed.map(({ id, value }) => [id, value]));
  assert(actual.size === observed.length && rows.length === actual.size, '独立对照分母或行 ID 不同');
  const selected = new Set(representativeIds);
  const mismatches = [];
  let heldOut = 0;
  for (const { id, value } of rows) {
    assert(typeof actual.get(id) === 'boolean', '缺少独立对照行 ' + id);
    if (!selected.has(id)) heldOut++;
    if (actual.get(id) !== value) mismatches.push({ id, predicted: value, observed: actual.get(id) });
    actual.delete(id);
  }
  assert.equal(actual.size, 0, '对照存在多余的行');
  return { heldOut, mismatches };
}

function verify(file) {
  const data = read(new URL('../evidence/sealed.json', import.meta.url));
  verifySeal(data, anchor);
  const ir = data.cuts.partial.ir;
  const rows = data.spec.rows;
  const pending = data.estimates.partial.decision.decisions.filter(row => row.action === 'unknown').map(row => row.id);
  const helper = ir.declarations.find(row => row.id === data.spec.file + '#isStoryDraftPlaceholder');
  assert(helper, '固定案例的未知函数来源已变更');
  const premise = { helper: { id: helper.id, fingerprint: helper.fingerprint }, irDigest: data.cuts.partial.pin.ir,
    environment: jsonDigest({ source: data.cuts.partial.pin, assumptions: data.spec.assumptions }),
    deterministic: true, total: true, effectFree: true, result: 'bool' };

  // Select without consulting the additional observations or the judge.
  const plan = design(ir, rows, pending, premise);
  const record = read(file);
  assert.equal(record.digest, fillDigest, '补测归档与已独立记录的摘要不同');
  const observed = record.trials.partial.run.observations;
  const byID = new Map(observed.map(row => [row.id,row]));
  const representativeRows = plan.representatives.map(id => {
    assert(byID.has(id), '补测归档缺少计划代表');
    return byID.get(id);
  });
  const answers = lift(ir, rows, pending, premise, representativeRows);
  assert.deepEqual(answers.plan, plan);
  const checked = verifyFill(record);
  const comparison = independentComparison(answers.rows, observed, plan.representatives);
  assert.equal(comparison.mismatches.length, 0, '同参条件或布尔上下文与已取证结果冲突');
  const spec = new Map(rows.map(row => [row.id,row.expect]));
  const violations = answers.rows.filter(row => row.value !== spec.get(row.id)).map(row => row.id);
  assert.deepEqual(violations, checked.violations.map(([, id]) => id));
  return {
    stage: 'post-hoc', source: { sealed: anchor, fill: record.digest, ir: premise.irDigest },
    premise, pendingRows: pending.length, distinctKeys: plan.groups.length, necessaryRepresentatives: plan.need,
    minimum: plan.minimum, planDigest: jsonDigest(plan), answerDigest: jsonDigest(answers.rows),
    comparison, violations, witnesses: answers.witnesses,
    inferred: answers.rows.filter(row => row.via !== 'representative'),
    calls: { alreadyCapturedForUnknown: checked.extra, hypotheticallyNeededForUnknown: plan.need,
      beforeAdditionalCapture: checked.selected, hypotheticalTotal: checked.selected + plan.need, additionalNative: 0 },
  };
}

if (import.meta.main) {
  try {
    const [, , flag, file] = process.argv;
    assert(flag === '--verify' && process.argv.length <= 4, '用法为 --verify [已封存补测文件]');
    console.log(JSON.stringify(verify(file ?? path), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
