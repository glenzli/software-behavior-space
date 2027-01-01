import { learn, minimumSets, partition } from '../../src/refinement/learn.mjs';
import { digest } from '../blind/ledger.mjs';
import { suffix } from './cases.mjs';

export const observable = ({ ui, events }) => ({ ui, events });
export function outcome(steps) {
  return digest([steps[0].ui, ...steps.slice(1).map(observable)]);
}
// Same suffix, independently constructed object graphs. Drop the event that
// produced the starting frame. It does not belong to the continuation.
export function challenge(prefixes, run) {
  const direct = run(prefixes.map((word) => ({ ops: word + suffix, from: word.length })));
  const restored = run(direct.map((frames) => ({ ops: suffix, base: frames[0].cp })));
  return direct.map((route, i) => ({ word: prefixes[i], route, restored: restored[i] }));
}
export function columns(meta) {
  return [
    ...Object.keys(meta.schema.fields).map((k) => 'cp.' + k),
    'task.running',
    'task.returned',
    'task.input',
  ];
}
function feature(frame, name) {
  const [scope, key] = name.split('.');
  return frame[scope][key] ?? null;
}
export function keyFor(frame, selected) {
  return JSON.stringify([frame.ui, ...selected.map((k) => feature(frame, k))]);
}
function examples(pairs, names) {
  return pairs.map(({ word, route, restored }) => {
    const state = route[0],
      value = outcome(route);
    return {
      path: [...word, '?'],
      state: digest(state.ui),
      value,
      frame: state,
      unsafe: value !== outcome(restored),
      features: Object.fromEntries(names.map((k) => [k, JSON.stringify(feature(state, k))])),
    };
  });
}

// Find the smallest disjunction of observed flags with no unsafe restore
// left uncovered and no unnecessary replay on the calibration prefixes.
export function blockRules(rows, bools) {
  const positive = rows.filter((row) => row.unsafe);
  const allowed = bools.filter((key) => rows.every((r) => r.unsafe || !feature(r.frame, key)));
  const clauses = positive.map((r) => allowed.filter((k) => feature(r.frame, k)));
  return minimumSets(clauses);
}
export function blocked(frame, rule) {
  return rule === null || rule.some((k) => feature(frame, k) === true);
}
export function fit(pairs, meta) {
  const names = columns(meta);
  const rows = examples(pairs, names);
  const hidden = learn(rows, names);
  const bools = [
    ...Object.keys(rows[0].frame.ui)
      .filter((k) => typeof rows[0].frame.ui[k] === 'boolean')
      .map((k) => 'ui.' + k),
    ...Object.keys(meta.schema.fields)
      .filter((k) => meta.schema.fields[k] === 'bool')
      .map((k) => 'cp.' + k),
    'task.running',
    'task.returned',
  ];
  const rules = blockRules(rows, bools);
  const selected = hidden.unresolved ? names : hidden.selected;
  return {
    selected,
    alternatives: hidden.alternatives,
    witnesses: hidden.steps.map((step) => ({
      words: step.pair.map((p) => p.path.slice(0, -1).join('')),
      split: step.split,
    })),
    unresolved: !!hidden.unresolved,
    rule: rules[0] ?? null,
    rules,
  };
}

export function judge(pairs, meta, model) {
  const names = columns(meta);
  const rows = examples(pairs, names);
  const byPolicy = {};
  for (const [name, rule] of Object.entries({
    always: [],
    idle: ['ui.busy'],
    learned: model.rule,
    never: null,
  })) {
    const result = { restore: 0, unsafe: 0, unnecessary: 0, first: null };
    for (const r of rows) {
      if (blocked(r.frame, rule)) {
        if (!r.unsafe) result.unnecessary++;
      } else {
        result.restore++;
        if (r.unsafe) {
          result.unsafe++;
          result.first ??= r.path.slice(0, -1).join('');
        }
      }
    }
    byPolicy[name] = result;
  }
  return {
    byPolicy,
    public: partition(rows, []),
    private: partition(
      rows,
      names.filter((n) => n.startsWith('cp.')),
    ),
    learned: partition(rows, model.selected),
    all: partition(rows, names),
  };
}
