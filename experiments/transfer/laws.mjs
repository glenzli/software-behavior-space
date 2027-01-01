import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { read } from '../behavior/archive.mjs';
import { bad, protocols } from '../behavior/model.mjs';
import { checkResult } from '../../src/behavior/check-cover.mjs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { matchLaw, matchRelation } from '../../src/transfer/laws.mjs';

const leanFile = fileURLToPath(new URL('./Laws.lean', import.meta.url));
const proofFile = new URL('./proof.json', import.meta.url);
const runs = fileURLToPath(new URL('../../runs/transfer/laws/', import.meta.url));
const pinnedLean = '+leanprover/lean4:v4.37.1';
const prefix = 'SBS.Transfer.';
const claims = [
  'nonempty_guarantee', 'refuted', 'unavoidable_violation', 'no_path', 'robust_guarantee_iff',
  'robust_refutation_iff', 'no_deterministic_predictor', 'required_conflict', 'monotone_below',
  'monotone_above', 'coarse_threshold_collision', 'frame_finite',
];
const controls = {
  Witnessless: `
namespace SBS.Transfer
example {L R U P : Bool → Prop} (l : Includes L R) (u : Includes R U)
    (safe : ∀ x, U x → P x) : (∃ x, R x) ∧ (∀ x, R x → P x) :=
  nonempty_guarantee l u safe
end SBS.Transfer
`,
  Unframed: `
namespace SBS.Transfer
example {step : Bool → Unit → Bool → Prop} (view : Bool → Bool)
    {a b : Bool} {actions : List Unit} (path : Executes step a actions b) : view a = view b :=
  frame_finite view path
end SBS.Transfer
`,
};
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

function descriptor(source) {
  assert.doesNotMatch(source, /\b(sorry|admit|axiom|unsafe|native_decide)\b/);
  const shown = [...source.matchAll(/^#print axioms SBS\.Transfer\.(\w+)$/gm)].map((line) => line[1]);
  assert.deepEqual(shown, claims);
  return {
    toolchain: pinnedLean,
    invocation: ['lean', pinnedLean, '-j1'],
    sourceSha256: sha256(source),
    claims: claims.map((name) => ({ theorem: prefix + name, axioms: [] })),
    controls: Object.entries(controls).map(([name, invalid]) => ({
      name, sourceSha256: sha256(source + invalid), verdict: 'rejected-type-error',
    })),
  };
}

export function certifyLaws() {
  const text = readFileSync(leanFile, 'utf8');
  const result = descriptor(text);
  const lean = (path) => {
    const run = spawnSync('lean', [pinnedLean, '-j1', path], { encoding: 'utf8', timeout: 30_000 });
    if (run.error) throw run.error;
    return { status: run.status, output: run.stdout + run.stderr };
  };
  const check = lean(leanFile);
  assert.equal(check.status, 0, check.output);
  assert.doesNotMatch(check.output, /error:|warning:|sorryAx/);
  for (const { theorem } of result.claims) {
    assert(check.output.split('\n').includes(`'${theorem}' does not depend on any axioms`), theorem);
  }
  mkdirSync(runs, { recursive: true });
  const scratch = mkdtempSync(join(runs, 'proof-'));
  for (const [name, invalid] of Object.entries(controls)) {
    const negative = join(scratch, `${name}.lean`);
    writeFileSync(negative, text + invalid, { flag: 'wx' });
    const observed = lean(negative);
    assert.equal(observed.status, 1, observed.output);
    assert.match(observed.output, /error:[\s\S]*type mismatch/i);
  }
  return result;
}

export function verifyLawProof({ lean = false } = {}) {
  const record = JSON.parse(readFileSync(proofFile, 'utf8'));
  assert.deepEqual(record, descriptor(readFileSync(leanFile, 'utf8')));
  if (lean) assert.deepEqual(record, certifyLaws());
  return { ...record, currentLeanExecution: lean };
}

const safe = { op: 'eq', value: 'safe' };

function abstractOutcomes(graph, length) {
  let reached = [[graph.initial, protocols.barrier.initial, false]];
  for (let i = 0; i < length; i++) {
    const next = new Map();
    for (const [node, env, violated] of reached) {
      for (const edge of graph.rows[node]) {
        const state = protocols.barrier.step(env, edge);
        if (state === null) continue;
        const triple = [edge.to, state, violated || bad(edge)];
        next.set(JSON.stringify(triple), triple);
      }
    }
    reached = [...next.values()];
  }
  return [...new Set(reached.map(([, , violated]) => violated ? 'bad' : 'safe'))].sort();
}

export function shadowLawQueries() {
  const { study, records } = read();
  const tail = 'XAD';
  const complete = 'AF' + tail;
  const queries = {};
  const links = {};
  for (const regime of ['near', 'cap']) {
    const { machine, results, remaining } = study.tails[regime];
    const certificate = results.barrier;
    assert(checkResult(machine, protocols.barrier, bad, certificate), regime);
    const { rounds } = certificate;
    const native = records[regime].find(([word]) => word === complete);
    assert(native, '存档缺少完整的原件轨迹');
    const outputs = native[1].split(';').filter(Boolean);
    assert.equal(outputs.length, complete.length);
    const accepted = outputs.at(-1).startsWith('Current:');
    assert(accepted || outputs.at(-1).startsWith('Stale:'));
    let concrete = machine.initial;
    let env = protocols.barrier.initial;
    let badSeen = false;
    for (const op of tail) {
      const step = machine.rows[concrete].edges[op];
      env = protocols.barrier.step(env, { op, out: step.out });
      assert.notEqual(env, null, '原件见证未满足 barrier 协议');
      concrete = step.to;
      badSeen ||= bad({ op, out: step.out });
    }
    assert.equal(accepted, badSeen, '旧回调的原件结果与同路径 IR 不一致');
    const scope = `Shadow 实验夹具，AF 之后，barrier 协议，后续恰好 3 步，初始代际距上限 ${remaining}`;
    const lower = { evidence: [`behavior:${regime}:${complete}:${jsonDigest(native)}`],
      values: [accepted ? 'bad' : 'safe'] };
    const label = (index) => {
      const graph = rounds[index].graph;
      return {
        kind: 'bounds', scope, lower, post: safe,
        upper: { evidence: [`behavior:${regime}:barrier:round-${index + 1}:${jsonDigest(graph)}`],
          values: abstractOutcomes(graph, tail.length) },
      };
    };
    links[regime] = {
      certificate: certificate.kind,
      roundSizes: rounds.map(({ graph }) => graph.rows.length),
      witness: complete, tail,
      firstCandidate: rounds[0].trail.map(({ op }) => op).join(''),
      boundary: '证书覆盖已有有限 IR 与 barrier 监视器，原件执行核对指定见证，全产品桥接仍需独立证据',
    };
    if (regime === 'near') {
      queries.coarse = label(0);
      queries.refined = label(rounds.length - 1);
    } else {
      queries.cap = label(0);
    }
  }
  return { queries, links };
}

export function rhythmRequirements() {
  const scope = '人为规格对照，同一次 Rhythm 操作须返回工作版本编号';
  return {
    kind: 'requirements', scope,
    existence: { required: true, evidence: 'synthetic:requires-one-working-id' },
    clauses: [
      { id: 'synthetic:keep-current', post: { op: 'eq', value: 'select-default' } },
      { id: 'synthetic:must-switch', post: { op: 'neq', value: 'select-default' } },
    ],
  };
}

export const rhythmPost = { op: 'eq', path: ['value', 0, 1], value: 'select-distinct' };

export function lawExamples(relations) {
  const { queries, links } = shadowLawQueries();
  const shadow = Object.fromEntries(Object.entries(queries).map(([id, query]) => [id, matchLaw(query)]));
  assert.deepEqual(Object.values(shadow).map(({ verdict }) => verdict),
    ['unknown', 'nonempty-guarantee', 'refuted']);
  const applied = Object.fromEntries(Object.entries(relations).map(([id, relation]) =>
    [id, matchRelation(relation, { archived: true })]));
  const independentRhythm = matchRelation(relations.rhythm, { post: rhythmPost, archived: true });
  assert(independentRhythm.bounds.some(({ result }) => result.verdict === 'refuted'));
  return {
    shadow: { ...shadow, checkedSources: links },
    openRelations: applied,
    rhythmExplicitPost: independentRhythm,
    syntheticRequirement: matchLaw(rhythmRequirements()),
  };
}
