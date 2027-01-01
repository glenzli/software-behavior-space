import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runs } from './core.mjs';

const toolchain = '+leanprover/lean4:v4.37.1';
export const proofFile = new URL('./proof.json', import.meta.url);
const sources = [{
  file: 'Incremental.lean',
  claims: {
    'SBS.Maintenance.read_agreement_reuses': [],
    'SBS.Maintenance.trace_bindings': [],
    'SBS.Maintenance.equal_trace_implies_agreement': [],
    'SBS.Maintenance.equal_output_can_lose_trace': [],
    'SBS.Maintenance.refresh_eq_cold_on_new_domain': [],
  },
  negatives: {
    MissingAgreement: `
namespace SBS.Maintenance
example (t : Decision Unit Bool Bool) (old fresh : Unit → Bool) : run fresh t = run old t :=
  read_agreement_reuses t old fresh
end SBS.Maintenance
`,
  },
}, {
  file: 'Policy.lean',
  claims: {
    'SBS.Maintenance.policy_fiber_iff': ['propext', 'Classical.choice', 'Quot.sound'],
    'SBS.Maintenance.refined_policy': [],
    'SBS.Maintenance.incompatible_histories': [],
  },
  negatives: {
    MissingDisjointness: `
namespace SBS.Maintenance
example {r : Unit → Prop} {q : Unit → Unit} {p : Unit → Unit → Prop}
    (left right : r ()) (same : q () = q ()) : ¬ PolicyWorks r q p :=
  incompatible_histories left right same
end SBS.Maintenance
`,
  },
}, {
  file: 'RetryBound.lean',
  claims: {
    'SBS.Maintenance.covered_attempts_le_counts': ['propext', 'Classical.choice', 'Quot.sound'],
    'SBS.Maintenance.retry_bound': ['propext', 'Classical.choice', 'Quot.sound'],
  },
  negatives: {},
}, {
  file: 'Coarsest.lean',
  claims: {
    'SBS.Maintenance.Coarsest.connected_equivalence': [],
    'SBS.Maintenance.Coarsest.feasible_le_connected': [],
    'SBS.Maintenance.Coarsest.coarsest_is_connected': ['propext', 'Classical.choice', 'Quot.sound'],
    'SBS.Maintenance.Coarsest.coarsest_feasible_iff': ['propext', 'Classical.choice', 'Quot.sound'],
  },
  negatives: {},
}];
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

function proofInputs() {
  const inputs = sources.map(({ file, claims, negatives }) => {
    const sourceURL = new URL(file, import.meta.url);
    const text = readFileSync(sourceURL, 'utf8');
    assert.doesNotMatch(text, /\b(sorry|admit|axiom|unsafe|native_decide)\b/);
    const printed = [...text.matchAll(/^#print axioms ([\w.]+)$/gm)].map((match) => match[1]);
    assert.deepEqual(printed, Object.keys(claims));
    return { file, path: fileURLToPath(sourceURL), text, claims, negatives };
  });
  const descriptor = {
    command: ['lean', toolchain, '-j1'],
    sources: inputs.map(({ file, text, claims, negatives }) => ({
      file, sha256: sha(text), claims,
      controls: Object.entries(negatives).map(([id, body]) => ({
        id, sha256: sha(text + body), verdict: 'rejected-type-error',
      })),
    })),
  };
  return { inputs, descriptor };
}

export function proveMaintenance() {
  const { inputs, descriptor } = proofInputs();
  const check = (path) => {
    const result = spawnSync('lean', [toolchain, '-j1', path], { encoding: 'utf8', timeout: 30_000 });
    if (result.error) throw result.error;
    return { status: result.status, output: result.stdout + result.stderr };
  };
  mkdirSync(runs, { recursive: true });
  const temporary = mkdtempSync(join(runs, 'proof-'));
  for (const { path, text, claims, negatives } of inputs) {
    const run = check(path);
    assert.equal(run.status, 0, run.output);
    assert.doesNotMatch(run.output, /error:|warning:|sorryAx/);
    for (const [claim, dependencies] of Object.entries(claims)) {
      const actual = run.output.split('\n').find((row) => row.startsWith(`'${claim}' `));
      const printed = dependencies.length
        ? `'${claim}' depends on axioms: [${dependencies.join(', ')}]`
        : `'${claim}' does not depend on any axioms`;
      assert.equal(actual, printed);
    }
    for (const [id, body] of Object.entries(negatives)) {
      const file = join(temporary, id + '.lean');
      writeFileSync(file, text + body, { flag: 'wx' });
      const failure = check(file);
      assert.equal(failure.status, 1, failure.output);
      assert.match(failure.output, /error:[\s\S]*type mismatch/i);
    }
  }
  return descriptor;
}

export function verifyProof({ lean = false } = {}) {
  const record = JSON.parse(readFileSync(proofFile, 'utf8'));
  assert.deepEqual(record, proofInputs().descriptor);
  if (lean) assert.deepEqual(record, proveMaintenance());
  return { ...record, liveLean: lean };
}
