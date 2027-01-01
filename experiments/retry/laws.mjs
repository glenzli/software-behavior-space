import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { infer, typeMap } from '../../src/compile/ir.mjs';
import { parseContract } from '../../src/compile/constraints.mjs';
import { canonicalJSON, jsonDigest } from '../../src/transfer/challenge.mjs';
import { checkConflict, selections } from '../../src/retry/conflict.mjs';
import { runSequence, stepsFor } from '../../src/retry/contract.mjs';
import { pointExpression, prepareInvocation, prepareProgram, runStep } from '../../src/retry/ir.mjs';
import { refine } from '../../src/retry/refine.mjs';
import { checkRenaming } from '../../src/retry/rename.mjs';
import { checkSeal, readJSON } from './verify.mjs';

const json = name => parseContract(readFileSync(new URL(name, import.meta.url), 'utf8'), 24_000_000);
const seal = data => ({ ...data, seal: jsonDigest(data) });

function knowledgeGroups(ir, query, observations) {
  const env = typeMap(prepareProgram(ir).state);
  for (const { expr } of observations) infer(expr, env);
  const groups = new Map();
  for (const { id, state } of query.initial) {
    const readings = observations.map(({ expr }) => {
      const answer = pointExpression(expr, state);
      assert(answer.ok, '前态观察无法判定');
      return answer.value;
    });
    const key = canonicalJSON(readings);
    if (!groups.has(key)) groups.set(key, { id: 'group_' + (groups.size + 1), starts: [] });
    groups.get(key).starts.push(id);
  }
  return [...groups.values()];
}

export function policyLaws() {
  const ir = json('./contracts/policy-ir.json');
  const query = json('./contracts/policy.json');
  const knowledge = json('./contracts/knowledge.json');
  const frozen = checkConflict(ir, query);
  const profiles = [query.clauses, [...query.clauses, knowledge.extra]].map(clauses => {
    const combinations = [];
    for (let width = 0; width <= knowledge.observations.length; width++) {
      for (const subset of selections(knowledge.observations, width)) {
        const groups = knowledgeGroups(ir, query, subset);
        const result = checkConflict(ir, { ...query, clauses, groups });
        combinations.push({ observations: subset.map(item => item.id), groups: result.groups, seal: result.seal });
      }
    }
    const feasible = combinations.filter(row => row.groups.every(group => group.status === 'feasible'));
    return { clauses: clauses.map(clause => clause.id), combinations,
      minimum: feasible.filter(row => row.observations.length === feasible[0]?.observations.length).map(row => row.observations) };
  });
  return seal({ format: 'sbs.retry-policy-laws/1', basis: 'designed-policy-model', query: frozen, profiles });
}

function* words(alphabet, size, prefix = []) {
  if (size === 0) { yield prefix; return; }
  for (const symbol of alphabet) yield* words(alphabet, size - 1, [...prefix, symbol]);
}

export function resumeLaws(extraction) {
  const query = json('./contracts/resume.json');
  const { ir, revision, sources } = extraction;
  assert(Array.isArray(query.alphabet) && query.alphabet.includes(query.last)
    && Number.isSafeInteger(query.maxLength) && query.maxLength >= 1 && query.maxLength <= 4, '恢复字表超出封存预算');
  const program = prepareProgram(ir);
  const options = { sourceFiles: new Set(sources.map(source => source.file)) };
  function commands(moves, profile) {
    return moves.map(op => ({ op, input: profile.input, calls: profile.calls }));
  }
  function trace(moves, profile, starts) {
    return starts.map(start => {
      const initial = query.initial.find(seed => seed.id === start);
      const result = runSequence(program, { ...initial, pending: initial.pending ?? [] }, stepsFor(program, commands(moves, profile)), options);
      return { start, initial: initial.state.index, steps: result.frames.map(frame => ({
        op: frame.op, index: frame.state.index, result: frame.exit.result ?? null, events: frame.events.length,
        clones: frame.journal.filter(item => item.op === 'call' && item.name === 'clone').length,
      })) };
    });
  }
  const profiles = query.profiles.map(profile => {
    const paths = [];
    for (let length = 1; length <= query.maxLength; length++) {
      for (const prefix of words(query.alphabet, length - 1)) paths.push([...prefix, query.last]);
    }
    const alternatives = paths.map((moves, index) => ({
      id: 'seq_' + (index + 1), steps: commands(moves, profile),
    }));
    const result = checkConflict(ir, {
      initial: query.initial, groups: query.groups, events: query.events, alternatives, budget: 4096,
      clauses: profile.id === 'pure' ? query.clauses.filter(clause => clause.id !== 'boundedEffects') : query.clauses,
    }, options);
    const groups = result.groups.map(group => {
      const shortest = paths[alternatives.findIndex(item => item.id === group.possible[0])]?.length ?? null;
      const best = group.possible.filter(id => paths[alternatives.findIndex(item => item.id === id)].length === shortest);
      const witnesses = best.map(id => {
        const index = alternatives.findIndex(item => item.id === id);
        return {
          id, moves: paths[index], observations: group.starts.map(start => {
            const row = result.table.find(item => item.id === start).available[index];
            return { start, exit: row.exit.kind, result: row.exit.result, index: row.state.index, events: row.events.length };
          }), traces: trace(paths[index], profile, group.starts),
        };
      });
      return { ...group, shortest, witnesses };
    });
    return { id: profile.id, inspected: paths.length, groups, result };
  });
  const pure = profiles.find(profile => profile.id === 'pure');
  const counted = profiles.find(profile => profile.id === 'counted');
  const countedInputs = query.profiles.find(profile => profile.id === 'counted');
  for (const group of counted.groups) {
    if (group.status !== 'conflict') continue;
    const viable = pure.groups.find(row => row.id === group.id).witnesses[0];
    if (viable) group.reference = { moves: viable.moves, traces: trace(viable.moves, countedInputs, group.starts) };
  }
  return seal({ format: 'sbs.retry-resume-laws/1', basis: 'extracted-storybook-class', revision, sources, profiles });
}

export function historyLaws(extraction) {
  const { ir, revision, sources } = extraction;
  const atoms = ['A', 'B'];
  const storage = ['entry_0', 'entry_1', 'entry_2'];
  const state = [];
  for (let index = 0; index < storage.length; index++) {
    for (const content of words(atoms, storage.length)) {
      state.push({ id: 'i' + index + '_' + content.join(''), state: {
        length: storage.length, index, entry_3: '', ...Object.fromEntries(storage.map((field, i) => [field, content[i]])),
      } });
    }
  }
  const paths = ['undo', 'redo'].flatMap(op => ['ok', 'fail'].map(fault => ({
    id: op + '_' + fault, op, input: { cloneEmits: false }, calls: { clone: fault },
  })));
  const noisy = paths.map(action => ({ ...action, input: { cloneEmits: true } }));
  const options = { sourceFiles: new Set(sources.map(source => source.file)) };
  const base = { initial: state, actions: paths, observe: { state: [], events: 'ignore', returns: 'presence' } };
  const movement = refine(ir, base, options);
  const backwards = refine(ir, { ...base, actions: paths.filter(({ op }) => op === 'undo'),
    observe: { ...base.observe, returns: 'last' }, pairs: [['i2_AAA', 'i2_BAA']] }, options);
  const both = refine(ir, { ...base, observe: { ...base.observe, returns: 'last' } }, options);
  const visibleEvents = refine(ir, { ...base, actions: noisy, observe: { ...base.observe, events: 'ordered' } }, options);
  const missing = refine(ir, { ...base, initial: state.filter(row => row.id !== 'i0_AAA'),
    pairs: [['i2_AAA', 'i2_BAA']] }, options);
  const query = { initial: state, actions: noisy, atoms,
    opaque: { state: storage, results: ['undo', 'redo'], events: { 'clone-observed': [0] } } };
  const rename = checkRenaming(ir, query, options);
  const incompleteRename = checkRenaming(ir, { ...query, initial: state.filter(row => row.id !== 'i0_AAA') }, options);

  const mutant = structuredClone(ir);
  const fixture = 'fixture/name-special';
  const at = { file: fixture, line: 1 };
  mutant.operations.undo.body.unshift({ op: 'if', at, test: ['eq', ['var', storage[0]], ['lit', atoms[0]]],
    then: [{ op: 'emit', event: 'name-special', at }], else: [] });
  const nameSensitive = checkRenaming(mutant, query, { sourceFiles: new Set([...options.sourceFiles, fixture]) });

  return seal({ format: 'sbs.retry-history-laws/1', basis: 'extracted-storybook-class', revision, sources,
    refine: { movement, backwards, both, visibleEvents, missing },
    rename: { original: rename, missing: incompleteRename, nameSensitive },
    saturation: saturation(ir, options),
  });
}

function shortest(moves, left, right, target, expected) {
  const queue = [{ positions: [left, right], path: [] }];
  const seen = new Set([canonicalJSON(queue[0].positions)]);
  for (const { positions, path: prefix } of queue) {
    for (const [op, byIndex] of moves) {
      const outputs = positions.map(index => byIndex[index]);
      const positionsAfter = outputs.map(frame => frame.state.index);
      const path = [...prefix, op];
      if (op === 'undo' && outputs.every((frame, index) => positions[index] !== target
        && frame.state.index === target && frame.exit.result === expected)) return path;
      const key = canonicalJSON(positionsAfter);
      if (!seen.has(key)) { seen.add(key); queue.push({ positions: positionsAfter, path }); }
    }
  }
  return null;
}

export function saturation(ir, options = {}) {
  const program = prepareProgram(ir);
  const results = [];
  for (let length = 2; length <= 4; length++) {
    const contents = ['A', 'B', 'C', 'D'].map((value, i) => i < length ? value : '');
    const moves = new Map(['undo', 'redo'].map(op => {
      const step = prepareInvocation(program, { op, input: { cloneEmits: false }, calls: { clone: 'ok' } });
      const byIndex = Array.from({ length }, (_, index) => {
        const frame = runStep(program, { length, index, ...Object.fromEntries(contents.map((v, i) => ['entry_' + i, v])) }, [], step, options);
        assert.equal(frame.exit.kind, 'return', '有限复位模型含未关闭或意外出口');
        return frame;
      });
      return [op, byIndex];
    }));
    const last = length - 1;
    for (let left = 0; left < last; left++) {
      for (let right = left + 1; right <= last; right++) {
        for (let target = 0; target < last; target++) {
          const path = shortest(moves, left, right, target, contents[target]);
          const formula = Math.min(2 * last - left - target, right + target + 2);
          results.push({ length, left, right, target, path, formula, agrees: path?.length === formula });
        }
      }
    }
  }
  return { cases: results.length, matches: results.filter(item => item.agrees).length, results };
}

export const storybookSeal = 'ba4ce7c061c98ee72920b6be35847052349fa13d8286cdd2a4cc8e9d6b4c4f92';

export function buildLaws(storybook = readJSON(new URL('./storybook/plan.json', import.meta.url))) {
  checkSeal(storybook, storybookSeal);
  assert.equal(storybook.format, 'sbs.storybook-retry-plan/1');
  return seal({
    format: 'sbs.retry-laws/1', plan: storybook.seal,
    policy: policyLaws(), resume: resumeLaws(storybook.extraction), history: historyLaws(storybook.extraction),
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [check, file, ...rest] = process.argv.slice(2);
    assert(check === undefined || (check === '--check' && file && !rest.length),
      'node experiments/retry/laws.mjs [--check evidence.json]');
    const result = buildLaws();
    if (check) assert.deepEqual(readJSON(file), result, '三项派生实验结论无法复算');
    process.stdout.write(JSON.stringify(check ? { plan: result.plan, seal: result.seal, verified: true } : result, null, check ? 0 : 2) + '\n');
  } catch (error) {
    process.stderr.write('SBS retry laws: ' + error.message + '\n');
    process.exitCode = 1;
  }
}
