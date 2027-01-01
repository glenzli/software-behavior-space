import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { parseContract } from '../../src/compile/constraints.mjs';
import { verifyDirectory } from './verify.mjs';

const patched = 'experiments/compile/cpp/host.mjs';

function compared(before, after) {
  assert.deepEqual(after.freeze.config, before.freeze.config, '修复之后队列、合同或预算不符');
  assert.deepEqual(after.freeze.environment, before.freeze.environment, '修复之后工具环境不符');
  const oldProgram = { ...before.freeze.program };
  const newProgram = { ...after.freeze.program };
  const program = { file: patched, old: oldProgram[patched], new: newProgram[patched] };
  assert(program.old && program.new && program.old !== program.new, '隔离环境修复缺少源码变更');
  delete oldProgram[patched];
  delete newProgram[patched];
  assert.deepEqual(oldProgram, newProgram, '存在超出隔离环境修复的程序变更');
  const withoutTiming = bundle => bundle.plan.cases.map(({ revisions, ...item }) => ({
    ...item, revisions: revisions.map(({ timing, ...row }) => row),
  }));
  const oldCases = withoutTiming(before);
  const newCases = withoutTiming(after);
  assert.deepEqual(oldCases, newCases, '修复改变了静态来源、义务、安排或版本位置');
  const result = {
    format: 'sbs.compile-runtime-recovery/1', before: before.plan.seal, after: after.plan.seal,
    frozenInput: jsonDigest(after.freeze.config), frozenToolVersions: jsonDigest(after.freeze.environment),
    program, unchangedCases: newCases.length,
    unchangedRevisionPositions: newCases.reduce((count, item) => count + item.revisions.length, 0),
    unchangedPlanWithoutTiming: jsonDigest(newCases),
    scheduledObservations: newCases.flatMap(item => item.revisions).reduce((count, row) => count + row.nativePlan.length, 0),
  };
  return { ...result, seal: jsonDigest(result) };
}

try {
  const [first, second, check, file, ...rest] = process.argv.slice(2);
  assert(first && second && (check === undefined || (check === '--check' && file && !rest.length)),
    'node experiments/compile/recovery-compare.mjs <before> <after> [--check comparison.json]');
  const result = compared(verifyDirectory(first), verifyDirectory(second));
  if (check) {
    assert.deepEqual(parseContract(readFileSync(file, 'utf8')), result, '修复前后比较不能重算');
    process.stdout.write(JSON.stringify({ seal: result.seal, verified: true }) + '\n');
  } else process.stdout.write(JSON.stringify(result, null, 2) + '\n');
} catch (error) {
  process.stderr.write('SBS compile recovery: ' + error.message + '\n');
  process.exitCode = 1;
}
