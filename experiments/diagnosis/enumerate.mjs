import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { verify as history } from './history/index.mjs';
import { verify as double } from './double/index.mjs';
import { compile, presets } from './questions.mjs';

const probes = ['receipt', 'canRedo', 'count', 'retry'];
const cap = 50_000;
const horizon = 6;
// Bounded cross-check only. Search reads the original rows and never imports
// the solver. Compare to the published depths after constructing each witness.
const { records } = JSON.parse(readFileSync(new URL('./evidence/study.json', import.meta.url), 'utf8'));
const archive = await history();
const extra = await double();
const base = archive.original.map(({ id, first, retry }) => ({ id, first, retry }));
const prior = jsonDigest(archive);
const data = { history: base, expanded: [...base, extra], bindings: { history: prior, expanded: jsonDigest({ base: prior, extra }) } };

function target(name, row) {
  const recoverable = row.first.canRedo && row.first.notices === 0;
  const atomic = row.first.ok || recoverable;
  const once = row.retry.notices <= 1;
  if (name === 'separate') return [atomic, once];
  if (name === 'law' || name === 'weakened') return [(atomic && once) === (row.first.ok ? once : recoverable)];
  return [atomic && once];
}

function outcome(member, probe) {
  const { row, phase } = member;
  if (probe === 'retry') return phase === 0 ? { seen: row.retry.ok, phase: 1 } : null;
  const facts = phase === 0 ? row.first : row.retry;
  const seen = probe === 'receipt' ? facts.ok : probe === 'canRedo' ? facts.canRedo : facts.notices;
  return { seen, phase };
}

function split(members, probe) {
  const buckets = new Map();
  for (const member of members) {
    const next = outcome(member, probe);
    if (!next) return null;
    if (!buckets.has(next.seen)) buckets.set(next.seen, []);
    buckets.get(next.seen).push({ ...member, phase: next.phase });
  }
  return buckets;
}

const pure = members => members.every(member => member.label === members[0].label);
const position = ({ row, phase }) => row.id + (phase === 0 ? '/first' : '/retry');

function confirmInput(name, initial) {
  const { problem } = compile(presets[name], data);
  assert.deepEqual(problem.probes, probes);
  assert.deepEqual(problem.worlds, initial.map(member => ({ id: member.row.id, start: position(member), label: member.label })));
  assert.equal(problem.states.length, initial.length * 2);
  const states = new Map(problem.states.map(state => [state.id, state.moves]));
  for (const initialMember of initial) {
    for (const phase of [0, 1]) {
      const member = { ...initialMember, phase };
      const moves = probes.flatMap(probe => {
        const next = outcome(member, probe);
        return next ? [{ probe, seen: JSON.stringify(next.seen), to: position({ ...member, phase: next.phase }) }] : [];
      });
      assert.deepEqual(states.get(position(member)), moves);
    }
  }
}

function explore(initial) {
  const memo = new Map();
  let trees = 0;
  let words = 0;
  function tree(members, remaining) {
    assert(++trees <= cap, '短树枚举超过预算');
    if (pure(members)) return { answer: JSON.parse(members[0].label) };
    if (remaining === 0) return null;
    const key = `${remaining}:` + members.map(member => `${member.index}/${member.phase}`).join(',');
    if (memo.has(key)) return memo.get(key);
    for (const probe of probes) {
      const children = split(members, probe);
      if (!children) continue;
      const branches = [];
      for (const [seen, after] of children) {
        const subtree = tree(after, remaining - 1);
        if (!subtree) break;
        branches.push({ seen, subtree });
      }
      if (branches.length === children.size) {
        const witness = { probe, branches };
        memo.set(key, witness);
        return witness;
      }
    }
    memo.set(key, null);
    return null;
  }
  function covers(word) {
    assert(++words <= cap, '固定短词枚举超过预算');
    let pending = pure(initial) ? [] : [initial];
    for (const probe of word) {
      const next = [];
      for (const members of pending) {
        const branches = split(members, probe);
        if (!branches) return false;
        for (const after of branches.values()) if (!pure(after)) next.push(after);
      }
      pending = next;
    }
    return pending.length === 0;
  }
  function enumerate(word, remaining) {
    if (remaining === 0) return covers(word) ? word : null;
    for (const probe of probes) {
      const found = enumerate([...word, probe], remaining - 1);
      if (found) return found;
    }
    return null;
  }
  const rows = [];
  let adaptive;
  let fixed;
  for (let depth = 0; depth <= horizon; depth++) {
    const adapt = adaptive ?? tree(initial, depth);
    const uniform = fixed ?? enumerate([], depth);
    rows.push({ depth, adaptive: adapt !== null, fixed: uniform !== null });
    if (adapt) adaptive = adapt;
    if (uniform) fixed = uniform;
    if (adaptive && fixed) break;
  }
  assert(adaptive && fixed, '该短时限内无法确立两个最小值');
  return { adaptive: rows.find(row => row.adaptive).depth, fixed: fixed.length, first: adaptive.probe ?? null,
    fixedWord: fixed, depths: rows, treeCalls: trees, checkedWords: words, witness: adaptive };
}

const results = {};
for (const name of ['both', 'separate', 'expanded', 'law', 'weakened']) {
  const rows = data[presets[name].source];
  const initial = rows.map((row, index) => ({ row, index, phase: 0, label: JSON.stringify(target(name, row)) }));
  confirmInput(name, initial);
  const result = explore(initial);
  const { depth, fixed } = records[name].summary;
  assert.deepEqual([result.adaptive, result.fixed], [depth, fixed], name);
  results[name] = result;
}
console.log(JSON.stringify({ limit: horizon, cap, population: base.length, expandedPopulation: data.expanded.length,
  source: prior, expanded: data.bindings.expanded, results }, null, 2));
