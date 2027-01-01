import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { parseContract, prepareContract } from '../../../src/compile/constraints.mjs';
import { analyzeRevision } from '../../../src/compile/incremental.mjs';
import { checkNativeTrace, nativeStepInput } from '../../../src/compile/obligations.mjs';
import { compileText } from '../contract-text.mjs';
import { same, usesInput, verifyDirectory } from '../verify.mjs';
import { analyzeVersion } from './analyze.mjs';

const planSeal = 'af4a3fd199beaa001d2dc2ea6f3ad05e8ef6f07fb39cb3b6618f13f9d71006ee';
const archive = fileURLToPath(new URL('../evidence/', import.meta.url));

export function matchRecorded(contract, ir, input, revision) {
  const prepared = prepareContract(contract, ir);
  for (const row of revision?.rows ?? []) {
    if (row.status !== 'observed' || row.frames.length !== prepared.steps.length) continue;
    const frames = [];
    const stepBinding = [];
    for (const old of row.frames) {
      const expected = nativeStepInput(contract, ir, input, frames);
      if (!expected || !usesInput(ir, expected.input) || !same(expected.input, old.input)) break;
      frames.push({ ...expected, result: old.result, ...(Object.hasOwn(old, 'state') && { state: old.state }) });
      stepBinding.push({ saved: old.id, current: expected.id });
    }
    if (frames.length !== prepared.steps.length) continue;
    const verdict = checkNativeTrace(contract, ir, input, frames);
    if (verdict.obligations) return { id: row.id, status: 'observed', stepBinding, frames, verdict };
  }
  return { status: 'unknown', reason: '封存中找不到步骤数、每步实参及前态都吻合的完整原件轨迹' };
}

const resultVector = frames => frames.map(({ id, result }) => ({ id, result }));
const obligationVector = items => items.map(({ id, step, value }) => ({ id, ...(step && { step }), value }));

function checkPair(contract, ir, projected, target, pair, revision) {
  const matches = pair.map(({ input }) => matchRecorded(contract, ir, input, revision));
  if (matches.some(row => row.status !== 'observed')) {
    return { status: 'unknown', readings: matches.map(({ status, id, reason }) =>
      status === 'observed' ? { status, id } : { status, reason }) };
  }
  const readings = matches.map(({ id, verdict, frames }) => ({
    id, observe: verdict.observations[projected],
    outcome: target === 'returns' ? resultVector(frames) : obligationVector(verdict.obligations),
  }));
  return {
    status: same(readings[0].observe, readings[1].observe)
      && !same(readings[0].outcome, readings[1].outcome) ? 'confirms' : 'does-not-confirm',
    readings,
  };
}

function evidence(result, raw, version, first, cold) {
  const views = analyzeVersion(raw, version, undefined, undefined, { cells: result.cells });
  for (const [name, projected, target] of [
    ['coarseReturns', 'coarse', 'returns'], ['fineReturns', 'fine', 'returns'],
    ['coarseVerdicts', 'coarse', 'verdicts'], ['fineVerdicts', 'fine', 'verdicts'],
  ]) {
    const row = views[name];
    if (row?.pair) {
      row.native = {
        first: checkPair(raw, version.extraction.ir, projected, target, row.pair, first),
        cold: checkPair(raw, version.extraction.ir, projected, target, row.pair, cold),
      };
    }
  }
  return views;
}

export function ask(bundle, caseId, raw, desiredRevision) {
  const index = bundle.plan.cases.findIndex(item => item.id === caseId);
  assert(index >= 0, '主证据不存在用例 ' + caseId);
  const item = bundle.plan.cases[index];
  assert(desiredRevision === undefined || /^[0-9a-f]{7,40}$/.test(desiredRevision), '修订须为至少七位的小写 Git 摘要');
  const revisions = desiredRevision ? item.revisions.filter(row => row.revision.startsWith(desiredRevision)) : [item.revisions.at(-1)];
  assert.equal(revisions.length, 1, '该用例没有唯一的已封存修订');
  const source = revisions[0];
  const position = item.revisions.indexOf(source);
  const budget = bundle.freeze.config.budget;
  const { model, key } = analyzeRevision(raw, source.extraction, budget);
  const output = {
    source: { plan: bundle.plan.seal, case: item.id, revision: source.revision, file: item.file, entry: item.entry },
    contract: jsonDigest(raw), obligationKey: key, verdict: model.verdict,
    summary: {
      'holds-in-model': '义务在固定输入域的共同模型中成立',
      'model-counterexample': '共同模型给出违反义务的输入',
      'contract-conflict': '布尔结果域中没有任何结果能满足该输入的全部要求',
      'empty-precondition': '候选域中没有输入满足前件',
      unknown: '证据不足，义务保留未知',
    }[model.verdict],
  };
  if (model.reason) output.reason = model.reason;
  if (model.proof) output.coverage = model.proof;
  if (model.witness?.unknown) output.unknownWitness = model.witness.unknown;
  if (model.witness?.conflict) output.conflict = model.witness.conflict;
  const first = bundle.run?.cases[index].revisions[position];
  const cold = bundle.audit?.replay.cases[index].revisions[position];
  if (model.witness?.counterexample) {
    const counterexample = model.witness.counterexample;
    const checked = revision => {
      const match = matchRecorded(raw, source.extraction.ir, counterexample.input, revision);
      if (match.status === 'observed') match.status = match.verdict.kind === 'refuted' ? 'confirms' : 'does-not-confirm';
      return match;
    };
    output.counterexample = { ...counterexample, native: { first: checked(first), cold: checked(cold) } };
  }
  output.observation = evidence(budget, raw, { ...source, model }, first, cold);
  return output;
}

function cli([caseId, file, revision, ...rest]) {
  assert(caseId && file && !rest.length,
    'node experiments/compile/views/ask.mjs <case_id> <contract.sbs.txt|contract.json> [revision]');
  const text = readFileSync(file, 'utf8');
  const raw = file.endsWith('.json') ? parseContract(text) : compileText(text);
  const result = ask(verifyDirectory(archive, planSeal), caseId, raw, revision);
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { cli(process.argv.slice(2)); }
  catch (error) {
    process.stderr.write('SBS compile ask: ' + error.message + '\n');
    process.exitCode = 1;
  }
}
