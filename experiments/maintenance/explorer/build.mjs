import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { canonicalJSON, jsonDigest } from '../../../src/transfer/challenge.mjs';
import { runPolicyCommand } from '../policy.mjs';
import { readMaintenance } from '../registry.mjs';

const file = name => new URL(name, import.meta.url);
const read = name => readFileSync(file(name), 'utf8');

function sameGroup(result, histories) {
  assert.equal(result.lower.size, histories.length);
  const remaining = new Map(histories.map(row => [row.id, row]));
  for (const group of result.lower.fibers) {
    const members = group.histories.map(id => {
      assert(remaining.has(id), 'duplicate or absent history ' + id);
      const row = remaining.get(id);
      remaining.delete(id);
      assert.equal(canonicalJSON(row.observation), canonicalJSON(group.observation));
      return row;
    });
    assert(members.length > 0);
    const common = members[0].allow.filter(action => members.every(row => row.allow.includes(action))).sort();
    assert.deepEqual(group.common, common);
    if (common.length) {
      assert.equal(group.choose, common[0]);
      assert.equal(group.witness, undefined);
    } else {
      const witness = group.witness.map(row => {
        const matching = members.find(member => member.id === row.id);
        assert(matching, 'witness outside its observation group');
        assert.deepEqual(row.allow, matching.allow);
        return matching;
      });
      assert(witness.length > 0);
      const intersection = rows => rows[0].allow.filter(action => rows.every(row => row.allow.includes(action)));
      assert.deepEqual(intersection(witness), []);
      if (witness.length > 1) for (const index of witness.keys()) {
        assert(intersection(witness.filter((_, i) => i !== index)).length > 0);
      }
    }
  }
  assert.equal(remaining.size, 0);
}

export async function explorerData() {
  const config = JSON.parse(read('../requirements.json'));
  const { results } = await runPolicyCommand();
  assert.equal(config.length, 7);
  assert.deepEqual(results.map(row => row.id), config.map(row => row.id));
  const cases = new Map();
  const requirements = [];
  for (const [index, requirement] of config.entries()) {
    if (!cases.has(requirement.case)) {
      const { evidence, adapter } = await readMaintenance(requirement.case);
      cases.set(requirement.case, { digest: jsonDigest(evidence), records: adapter.policyFacts(evidence) });
    }
    const { records, digest } = cases.get(requirement.case);
    const result = results[index];
    assert.equal(result.evidenceId, digest);
    assert.equal(result.requirementId, jsonDigest(requirement));
    assert.equal(result.projection, requirement.observe);
    const histories = records.map(row => ({
      id: row.id, truth: row.truth,
      observation: requirement.observe === 'seen' ? row.seen : { ...row.seen, ...row.detail },
      allow: [...(row.truth ? requirement.allowTrue : requirement.allowFalse)].sort(),
    }));
    sameGroup(result.open, histories);
    sameGroup(result.sample, histories);
    assert.equal(result.open.upper, null);
    assert.deepEqual(result.sample.upper.fibers, result.sample.lower.fibers);
    const conflict = result.open.lower.fibers.some(group => group.common.length === 0);
    assert.equal(result.open.verdict, conflict ? 'policy-impossible' : 'unknown');
    assert.equal(result.sample.verdict, conflict ? 'policy-impossible' : 'policy-feasible');
    requirements.push({
      id: result.id, case: result.case, projection: result.projection, scope: result.open.scope,
      evidenceId: result.evidenceId, requirementId: result.requirementId, histories,
      groups: result.open.lower.fibers.map(({ observation, histories, common, witness }) => ({
        observation, histories, common, conflict: witness?.map(row => row.id) ?? [],
      })),
      verdict: { lower: result.open.verdict, sample: result.sample.verdict },
    });
  }
  return { schema: 1, requirements };
}

export function scriptData(data) {
  const escapes = { '<': '\\u003c', '>': '\\u003e', '&': '\\u0026', '\u2028': '\\u2028', '\u2029': '\\u2029' };
  return JSON.stringify(data).replace(/[<>&\u2028\u2029]/g, character => escapes[character]);
}

const args = process.argv.slice(2);
assert(args.length === 0 || (args.length === 1 && args[0] === '--check'), '用法 node build.mjs [--check]');
const data = await explorerData();
const escapeProbe = ['</script><script>', 'x&y', String.fromCodePoint(0x2028, 0x2029)];
const protectedProbe = scriptData(escapeProbe);
assert(!/[<>&\u2028\u2029]/.test(protectedProbe));
assert.deepEqual(JSON.parse(protectedProbe), escapeProbe);
const embedded = scriptData(data);
assert.deepEqual(JSON.parse(embedded), data);
const source = read('template.html')
  .replace('/* EXPLORER STYLE */', () => read('style.css'))
  .replace('/* EXPLORER APP */', () => read('app.js'))
  .replace('EXPLORER_POLICY_DATA', () => embedded);
if (args.length) {
  assert.equal(read('index.html'), source, '归档、模板或页面发生改动，请重建');
} else {
  writeFileSync(file('index.html'), source);
}
console.log('策略观察图 ' + data.requirements.length + ' 条要求，页面与归档相符');
