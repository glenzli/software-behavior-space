import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyzeProjection } from './analyze.mjs';

const bool = name => ({ name, type: 'bool' });
const lit = value => ['lit', value];
const variable = name => ['var', name];

test('an initially invisible write requires a two-action distinguishing continuation', () => {
  const state = ['ready', 'hidden', 'seed', 'noise'].map(bool);
  const frame = { state, params: [], result: 'bool', effects: [] };
  const prime = { id: 'prime', closed: true, requires: ['not', variable('pre.ready')],
    ir: { ...frame, expr: lit(true), updates: { ready: lit(true), hidden: variable('seed') } } };
  const ask = { id: 'ask', closed: true, requires: variable('pre.ready'), ir: { ...frame, expr: variable('hidden') } };
  const analysis = analyzeProjection({ actions: [prime, ask], observe: ['ready'],
    initial: ['and', ['not', variable('ready')], ['not', variable('hidden')]] });
  assert.equal(analysis.status, 'computed');
  assert.deepEqual(analysis.retained, ['ready', 'hidden', 'seed']);
  assert.deepEqual(analysis.dropped, ['noise']);
  assert.deepEqual(analysis.counts, { theoreticalStates: '16', reducedStates: '8', actionVariants: '2', theoreticalCells: '32', reducedCells: '16' });
  assert.equal(analysis.distinguish.status, 'distinguished');
  assert.deepEqual(analysis.distinguish.witness.steps.map(step => step.action), ['prime', 'ask']);
  assert.notEqual(...analysis.distinguish.witness.end.outputs.map(outcome => outcome.result));
});

test('parameter-dependent prerequisites remain visible in the quotient', () => {
  const state = ['flag', 'frame'].map(bool);
  const action = { id: 'conditional', closed: true, requires: ['eq', variable('pre.flag'), variable('enabled')],
    ir: { state, params: [bool('enabled')], result: 'bool', effects: [], expr: lit(true) } };
  const analysis = analyzeProjection({ actions: [action], observe: [] });
  assert.deepEqual(analysis.retained, ['flag']);
  assert.deepEqual(analysis.dropped, ['frame']);
  assert.equal(analysis.classes, 2);
  assert.deepEqual(analysis.dependencies.find(edge => edge.origin === 'requires').params, ['enabled']);
  assert(analysis.distinguish.witness.end.outputs.some(output => output.kind === 'outside-prerequisite'));
});

test('unsupported effects and missing alias certificates refuse analysis', () => {
  const ir = { state: [bool('flag')], params: [], result: 'bool', effects: [], expr: variable('flag') };
  const analyze = action => analyzeProjection({ actions: [{ id: 'effectful', ir, ...action }], observe: [] });
  assert.equal(analyze({}).status, 'unknown');
  assert.equal(analyze({ closed: true, ir: { ...ir, effects: ['wakeup'] } }).status, 'unknown');
});

test('absence of a field from the observation does not justify eliding possible undefined writes', () => {
  const ir = { state: [bool('flag'), { name: 'counter', type: 'int', min: 0, max: 1 }], params: [],
    result: 'bool', effects: [], expr: variable('flag'), updates: { counter: ['add', variable('counter'), lit(1)] } };
  const analysis = analyzeProjection({ actions: [{ id: 'advance', closed: true, ir }], observe: ['flag'] });
  assert.equal(analysis.status, 'unknown');
  assert.deepEqual(analysis.retained, ['flag', 'counter']);
});
