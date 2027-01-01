import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseContract } from '../../src/compile/constraints.mjs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { prepareProgram, sourcePath } from '../../src/retry/ir.mjs';

export function readJSON(file) {
  return parseContract(readFileSync(file, 'utf8'), 32_000_000);
}

export function checkSeal(value, expected) {
  const { seal, ...content } = value;
  assert.equal(seal, jsonDigest(content), '封存摘要不符');
  if (expected !== undefined) assert.equal(seal, expected, '独立封存摘要不符');
  return value;
}

export function bindSources(sources) {
  assert(Array.isArray(sources) && sources.length > 0, '提取 IR 缺少来源');
  const stored = new Map();
  for (const { file, sha256, blob } of sources) {
    sourcePath(file);
    assert(/^[0-9a-f]{64}$/.test(sha256) && (blob === undefined || /^[0-9a-f]{40,64}$/.test(blob)), '无效来源摘要');
    if (stored.has(file)) assert.equal(stored.get(file), sha256, '同一来源有多个摘要');
    stored.set(file, sha256);
  }
  return new Set(stored.keys());
}

export function readProgram(file) {
  const submitted = readJSON(file);
  if (submitted.format === 'sbs.retry-ir/1') {
    prepareProgram(submitted);
    return { ir: submitted, options: {}, basis: 'submitted-ir' };
  }
  if (Object.hasOwn(submitted, 'seal')) checkSeal(submitted);
  const model = submitted.extraction ?? submitted;
  assert(model.ok !== false && model.ir, '该文件没有受支持的提取 IR');
  prepareProgram(model.ir);
  return { ir: model.ir, options: { sourceFiles: bindSources(model.sources) }, basis: 'source-anchored-ir' };
}
