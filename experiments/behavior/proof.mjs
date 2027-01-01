import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { here, hash } from './native.mjs';
import { emitLean, emitAllocator } from './emit-lean.mjs';

const file = join(here, 'Replay.lean');
const general = join(here, 'Quotient.lean');
const toolchain = '+leanprover/lean4:v4.37.1';
const projections = ['path_projection', 'can_projection', 'must_projection', 'reuse'];
export function checkBridge(programs, link) {
  const text = readFileSync(file, 'utf8');
  const theory = readFileSync(general, 'utf8');
  const stanza = emitLean(programs.mask),
    mutant = emitLean(programs.mutant);
  assert.equal(text.split('-- BEGIN GENERATED\n')[1].split('\n-- END GENERATED')[0], stanza);
  assert.notEqual(mutant, stanza);
  assert.doesNotMatch(text + theory, /\b(sorry|admit|axiom|unsafe|native_decide)\b/);
  const issuer = emitAllocator(link.actual.issuer),
    wrong = emitAllocator(link.wrong.issuer);
  assert.equal(text.split('-- BEGIN ALLOCATOR\n')[1].split('\n-- END ALLOCATOR')[0], issuer);
  assert.notEqual(issuer, wrong);
  return { text, theory, stanza, mutant, issuer, wrong };
}

export function descriptor(programs, link, scope) {
  const { text, theory, stanza, mutant, issuer, wrong } = checkBridge(programs, link);
  return {
    kind: 'proved',
    ...scope,
    toolchain,
    sha256: hash(text),
    generated: hash(stanza),
    allocator: hash(issuer),
    projection: {
      sha256: hash(theory),
      claims: projections,
      premises: [
        'deterministic partial actions',
        'exact step projection including illegality',
        'surjective action map',
        'postcondition factors through the state map',
      ],
    },
    negative: {
      mutation: hash(mutant),
      one_step: 'rejected',
      wrongIssuer: hash(wrong),
      allocation: 'rejected',
    },
  };
}
export function certify(programs, link, scope) {
  const { text, stanza, mutant, issuer, wrong } = checkBridge(programs, link);
  const run = (path) => {
    const p = spawnSync('lean', [toolchain, '-j1', path], { encoding: 'utf8', timeout: 90000 });
    if (p.error) throw p.error;
    return { status: p.status, log: p.stdout + p.stderr };
  };
  const axioms = {};
  for (const [path, claims] of [
    [file, scope.claims],
    [general, projections],
  ]) {
    const ok = run(path);
    assert.equal(ok.status, 0, ok.log);
    assert.doesNotMatch(ok.log, /sorryAx|warning:|error:/);
    for (const name of claims) {
      const line = ok.log.split('\n').find((x) => x.startsWith("'SBS." + name + "' "));
      assert.ok(line, name);
      const names = line.endsWith(' does not depend on any axioms')
        ? []
        : line.split('[')[1].split(']')[0].split(', ');
      assert.ok(names.every((x) => ['propext', 'Classical.choice', 'Quot.sound'].includes(x)));
      axioms[name] = names;
    }
  }
  // A modified comparison must break the independent contract itself,
  // not merely a hash or a concrete example.
  mkdirSync(resolve(here, '../../runs'), { recursive: true });
  const dir = mkdtempSync(resolve(here, '../../runs/behavior-proof-'));
  const bad = join(dir, 'Mutation.lean');
  writeFileSync(bad, text.replace(stanza, mutant).split('def Valid')[0] + '\nend SBS\n');
  const rejected = run(bad);
  assert.equal(rejected.status, 1, rejected.log);
  assert.match(rejected.log, /error: unsolved goals[\s\S]*finish/);
  const drift = join(dir, 'WrongIssuer.lean');
  writeFileSync(drift, text.replace(issuer, wrong).split('inductive Command')[0] + '\nend SBS\n');
  const failure = run(drift);
  assert.equal(failure.status, 1, failure.log);
  assert.match(failure.log, /error:[\s\S]*(omega|unsolved goals)[\s\S]*(previous|counterexample)/i);
  return { ...descriptor(programs, link, scope), axioms };
}
