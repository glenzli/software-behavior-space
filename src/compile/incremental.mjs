import assert from 'node:assert/strict';
import { jsonDigest } from '../transfer/challenge.mjs';
import { normalizeIR } from './ir.mjs';
import { prepareContract } from './constraints.mjs';
import { solveContract } from './obligations.mjs';

export function obligationKey(contract, ir, budget) {
  const form = normalizeIR(ir);
  return jsonDigest({ ir: form, contract: prepareContract(contract, form).canonical, budget });
}

export function unknownModel(reason) {
  return { verdict: 'unknown', reason, nativePlan: [] };
}

export function canReuseExtraction(previous, bindings) {
  return Boolean(previous?.ok && previous.sources.length
    && previous.sources.every(({ file, blob, sha256 }) => {
      const bound = bindings[file];
      return bound?.status === 'present' && bound.blob === blob && bound.sha256 === sha256;
    })
    && (previous.absentSources ?? []).every(file => bindings[file]?.status === 'absent'));
}

export function analyzeRevision(contract, extraction, budget, prior = null) {
  if (!extraction.ok) return { model: unknownModel(extraction.reason), key: null, reused: false };
  let key;
  try {
    key = obligationKey(contract, extraction.ir, budget);
  } catch (error) {
    return { model: unknownModel('合同与 IR 不相容：' + error.message), key: null, reused: false };
  }
  if (prior?.key === key) return { model: prior.model, key, reused: true };
  const model = solveContract(contract, extraction.ir, budget);
  return { model, key, reused: false };
}

export function compareStatic(previous, cold) {
  assert.equal(cold.revision, previous.revision, '冷抽修订不符');
  assert.deepEqual(cold.extraction, previous.extraction, '冷抽来源或规范 IR 不符');
  assert.equal(cold.key, previous.key, '冷算义务键不符');
  assert.deepEqual(cold.model, previous.model, '冷算义务结果不符');
  assert.deepEqual(cold.nativePlan, previous.nativePlan, '冷算冻结原件计划不符');
}
