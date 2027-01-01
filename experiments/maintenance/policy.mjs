import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { coarsestPolicyPartition, matchPolicy } from '../../src/maintenance/policy.mjs';
import { readMaintenance } from './registry.mjs';

const requirementsFile = new URL('./requirements.json', import.meta.url);
const json = (file) => JSON.parse(readFileSync(file === '-' ? 0 : file, 'utf8'));
const rec = (value) => value && Object.getPrototypeOf(value) === Object.prototype;

async function applyRequirements() {
  const requirements = json(requirementsFile);
  assert(Array.isArray(requirements) && requirements.length > 0, '政策标准必须列出应用配置');
  const archive = new Map();
  const ids = new Set();
  const results = [];
  for (const requirement of requirements) {
    const { id, case: repoCase, observe, allowTrue, allowFalse, scope } = requirement;
    assert(typeof id === 'string' && id.length > 0 && !ids.has(id), '政策配置 ID 需互异');
    ids.add(id);
    assert(['seen', 'detail'].includes(observe), '观察投影须为 seen 或 detail');
    if (!archive.has(repoCase)) {
      const { adapter, evidence } = await readMaintenance(repoCase);
      assert(typeof adapter.policyFacts === 'function', repoCase + ' 缺少政策历史见证投影');
      archive.set(repoCase, { records: adapter.policyFacts(evidence), evidenceId: jsonDigest(evidence) });
    }
    const { records, evidenceId } = archive.get(repoCase);
    const requirementId = jsonDigest(requirement);
    const proof = [`archive:${repoCase}:${evidenceId}`, `requirement:${id}:${requirementId}`];
    const lower = records.map(({ id: history, seen, detail, truth }) => {
      assert(rec(seen) && rec(detail) && typeof truth === 'boolean', '历史缺少已知观察和允许动作对应事实');
      assert(Object.keys(detail).every((key) => !Object.hasOwn(seen, key)), '细观察字段与原观察冲突');
      return {
        id: history, observation: observe === 'seen' ? seen : { ...seen, ...detail }, allow: truth ? allowTrue : allowFalse,
        evidence: [...proof, `observed-history:${repoCase}:${history}`],
      };
    });
    const open = matchPolicy({ format: 'sbs.policy/1', scope, lower, upper: null },
      { basis: 'conditional-on-archived-witnesses-and-stated-requirement' });
    const sample = matchPolicy({
      format: 'sbs.policy/1', scope: scope + '（仅已归档的有限历史）', lower, upper: lower, upperBasis: proof,
    }, { basis: 'closed-only-on-archived-sample' });
    assert.notEqual(open.verdict, 'refused', JSON.stringify(open));
    assert.notEqual(sample.verdict, 'refused', JSON.stringify(sample));
    results.push({ id, case: repoCase, projection: observe, evidenceId, requirementId, open, sample,
      coarsestOnSample: coarsestPolicyPartition(lower) });
  }
  return { results };
}

export async function runPolicyCommand(action, file) {
  if (!action) return applyRequirements();
  if (action === 'check' && file) return matchPolicy(json(file));
  if (action !== 'check' && !file) return matchPolicy(json(action));
  throw Error('用法 npm run sbs -- maintain policy [check <query.json|->]');
}
