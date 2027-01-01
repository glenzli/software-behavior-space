import assert from 'node:assert/strict';
import { readRequest } from '../region/workflow.mjs';

// Each entry is an entire next question. No flags telling the planner what to reuse.
const histories = [
  'b33ed49913b36f2af67cdf0ce611ba2c88e62645',
  'ab8371de04373479200c63fc0f8afbe9b9dcc34c',
  '9e3353d39418f1577248dfe74d986099ebd4e16f',
];
const cases = {
  shadow_request: [
    '39ff9258913f4d67db7fa48a7c3e7d1fa96a7f20',
    '72df1d44d365c20650662dee24ca1808c1812960',
    'cbc18af56eeef1a584e92fabc4081fe6d8af2423',
  ],
  paint_common: [
    'ddbf9b51413aa562acc8ea641924c58222533c31',
    '06ae83d1283433fae8de13225d15435922063dde',
    '6f740969ae0c6188e6845a9d62995f7890981669',
  ],
  shadow_orientation: [
    '6232c171f9ee9dab50e516818dd6dc29cb443d4e',
    'c33fab2e1f13284a61bf7a33a447cb48bd8b94ed',
    'cbc18af56eeef1a584e92fabc4081fe6d8af2423',
  ],
  wave_dynamics: [
    '1d6b02d29d1cfff947f31f27033982409da79c60',
    '7470c95013554eaf202593146d7ecd137afd751f',
    'dc8ce2d21b9d07ee9fd3201e2408cf1530971442',
    'cf34e65de3b8ca73e1b163ba144320520d5403f5',
  ],
};

function history() {
  const { requirement: { ensure: [, success, buttons] }, ...base } = readRequest('buttons');
  const requirement = { id: 'preserve_navigation',
    ensure: ['or', ['and', success, ['ne', ['var', 'action'], ['lit', 'keys.normal']]], buttons] };
  return histories.map(revision => ({
    id: revision.slice(0, 7), at: { n: 3, i: 1 },
    request: { ...base, input: { ...base.input, revision, moves: ['undo', 'redo', 'keys'] }, requirement, basis: [] },
  }));
}

function policy() {
  const buttons = readRequest('buttons');
  const opaque = readRequest('opaque');
  const cursor = readRequest('cursor');
  const strict = { id: 'also_protect_cursor_at_capacity',
    ensure: ['and', buttons.requirement.ensure, ['or', ['ne', ['var', 'pre.n'], ['lit', 50]], cursor.requirement.ensure]] };
  const at = { n: 50, i: 24 };
  const query = (base, values) => ({ ...base, query: { ...base.query, ...values } });
  return [
    { id: 'buttons', request: buttons },
    { id: 'lit', request: buttons, at: { canUndo: true, canRedo: true } },
    { id: 'centre', request: buttons, at },
    { id: 'no-probes', request: buttons, at, budget: 0 },
    { id: 'capacity', request: { ...buttons, requirement: strict }, at, budget: 0 },
    { id: 'relax', request: buttons, at, budget: 0 },
    { id: 'read-position', request: query(buttons, { observe: ['i', 'n'] }), at, budget: 0 },
    { id: 'price', request: query(buttons, { observe: ['i', 'n'], costs: { i: 3 } }), at, budget: 0 },
    { id: 'restore', request: buttons, at },
    { id: 'longer', request: query(buttons, { horizon: 24 }), at },
    { id: 'hidden', request: query(opaque, { horizon: 24 }), at },
    { id: 'shorter', request: opaque, at },
    { id: 'closed', request: buttons, at },
    { id: 'cursor', request: cursor, at },
  ];
}

function revisions(name) {
  return cases[name].map(revision => ({
    id: revision.slice(0, 7),
    request: { format: 'sbs.region-request/1', source: 'compiled', input: { case: name, revision },
      query: { horizon: 1, observe: [] } },
  }));
}

function shadow() {
  const steps = revisions('shadow_request');
  return [...steps, { id: 'timer', request: readRequest('timer') }, { id: 'return', request: steps.at(-1).request }];
}

function warmup() {
  const request = readRequest('blocked');
  const at = { active: true, scope_pending: false };
  return [
    { id: 'reject', request },
    { id: 'two', request, at },
    { id: 'three', request, at: { ...at, preview_running: true } },
    { id: 'observe', request: { ...request, query: { ...request.query, observe: ['preview_running'] } }, at },
    { id: 'admit', request: readRequest('allowed'), at },
  ];
}

const sequences = { history, policy, shadow, warmup, paint: () => revisions('paint_common'),
  python: () => revisions('shadow_orientation'), wave: () => revisions('wave_dynamics') };
export const names = Object.freeze(Object.keys(sequences));
export function series(name) {
  assert(names.includes(name), '未登记的版本序列 ' + name);
  return sequences[name]().map(item => structuredClone(item));
}
