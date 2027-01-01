import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { roots } from './core.mjs';

const lean = '+leanprover/lean4:v4.37.1';
const source = fileURLToPath(new URL('./Prospective.lean', import.meta.url));
export const proofFile = new URL('./proof.json', import.meta.url);
const claims = {
  'SBS.Prospective.reuse_image_iff': [],
  'SBS.Prospective.fine_reuse_implies_coarse': [],
  'SBS.Prospective.coarse_reuse_does_not_imply_fine': [],
  'SBS.Prospective.finite_joint_suffix': [],
  'SBS.Prospective.unobserved_worlds_no_exact_answer': [],
  'SBS.Prospective.fiber_constant_iff_separates': ['propext', 'Classical.choice', 'Quot.sound'],
};
const negative = `
namespace SBS.Prospective
example (obs : Unit → Bool) (old : Bool)
    (constant : ∀ w : Unit, (False : Prop) → obs w = old) :
    ∀ a, AnswerImage (fun _ : Unit => False) obs a ↔ a = old :=
  (reuse_image_iff (fun _ : Unit => False) obs old).mpr constant
end SBS.Prospective
`;
const sha = (str) => createHash('sha256').update(str).digest('hex');

function proofInputs() {
  const text = readFileSync(source, 'utf8');
  assert.doesNotMatch(text, /\b(sorry|admit|axiom|unsafe|native_decide)\b/);
  assert.deepEqual([...text.matchAll(/^#print axioms ([\w.]+)$/gm)].map((match) => match[1]), Object.keys(claims));
  return { text, record: { invocation: ['lean', lean, '-j1'], file: 'Prospective.lean', sha256: sha(text),
    claims, control: { name: 'MissingFeasibleWorld', sha256: sha(text + negative), verdict: 'rejected-type-error' } } };
}

export function prove() {
  const { text, record } = proofInputs();
  const check = (file) => {
    const run = spawnSync('lean', [lean, '-j1', file], { encoding: 'utf8', timeout: 30_000 });
    if (run.error) throw run.error;
    return { status: run.status, output: run.stdout + run.stderr };
  };
  const result = check(source);
  assert.equal(result.status, 0, result.output);
  assert.doesNotMatch(result.output, /warning:|error:|sorryAx/);
  for (const [claim, dependencies] of Object.entries(claims)) {
    const expected = dependencies.length
      ? `'${claim}' depends on axioms: [${dependencies.join(', ')}]`
      : `'${claim}' does not depend on any axioms`;
    assert(result.output.split('\n').includes(expected), claim + ' 的公理列表不符');
  }
  mkdirSync(roots, { recursive: true });
  const workspace = mkdtempSync(join(roots, 'proof-'));
  const control = join(workspace, 'MissingFeasibleWorld.lean');
  writeFileSync(control, text + negative, { flag: 'wx' });
  const rejected = check(control);
  assert.equal(rejected.status, 1, rejected.output);
  assert.match(rejected.output, /error:[\s\S]*type mismatch/i);
  return record;
}

export function verifyProof({ lean: run = false } = {}) {
  const record = JSON.parse(readFileSync(proofFile, 'utf8'));
  assert.deepEqual(record, proofInputs().record);
  if (run) assert.deepEqual(record, prove());
  return { ...record, liveLean: Boolean(run) };
}
