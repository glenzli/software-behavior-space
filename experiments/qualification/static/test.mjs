import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import test from 'node:test';
import { fingerprint, format, sha } from './common.mjs';
import { evaluate, lower } from './index.mjs';

const compilerFile = process.env.SBS_QUALIFICATION_TYPESCRIPT;
const ts = compilerFile ? createRequire(import.meta.url)(resolve(compilerFile)) : null;
const astTest = (name, exercise) => test(name, { skip: !ts && '设置 SBS_QUALIFICATION_TYPESCRIPT 可运行编译器自测' }, exercise);
const file = 'shipping/gate.ts';
const entry = 'routeParcel';

function row(name, properties, owner = file) {
  const definition = { id: owner + '#' + name, file: owner, name, line: 1, syntaxSha256: sha(name), ...properties };
  return { ...definition, fingerprint: fingerprint(definition) };
}

function fixture(body, others = []) {
  const main = row(entry, { kind: 'function', params: ['parcel', 'lane', 'onHold'], body });
  return { format, kind: 'ok', entry: main.id, declarations: [main, ...others] };
}

const bare = value => ['lit', value];
const arg = position => ['arg', position];
const readName = value => value.split('@')[0];
const atoms = result => result.trace.map(({ op, value }) => [op, value]);

test('serialized IR demands Boolean leaves only on the selected path', () => {
  const ir = JSON.parse(JSON.stringify(fixture(['or', arg(2), ['and', bare(true), ['opaque', '未知末尾条件']]])));
  const kept = evaluate(ir, ['box', 'west', true]);
  assert.deepEqual(kept, { kind: 'known', value: true,
    reads: [ir.declarations[0].id + '@' + ir.declarations[0].fingerprint],
    trace: [{ site: 'shipping/gate.ts#routeParcel:return.0', op: 'arg', value: true }] });
  const open = evaluate(ir, ['box', 'west', false]);
  assert.equal(open.kind, 'unknown');
  assert.match(open.reason, /未知末尾条件/);
  assert.deepEqual(atoms(open), [['arg', false], ['lit', true]]);
});

test('IR invocation passes arguments in order and records the same atomic site on each call', () => {
  const helper = row('isWest', { kind: 'function', params: ['lane'], body: ['eq', arg(0), bare('west')] });
  const result = evaluate(fixture(['or', ['call', helper.id, [arg(0)]], ['call', helper.id, [arg(1)]]], [helper]),
    ['north', 'west', false]);
  assert.equal(result.value, true);
  assert.deepEqual(result.reads.map(readName), ['shipping/gate.ts#routeParcel', helper.id]);
  assert.deepEqual(atoms(result), [['eq', false], ['eq', true]]);
  assert.equal(result.trace[0].site, result.trace[1].site);
  assert(!JSON.stringify(result.trace).includes('north'));
  assert(!JSON.stringify(result.trace).includes('west'));
});

test('the offline evaluator refuses inconsistent provenance and unsupported IR operators', () => {
  const ir = fixture(bare(true));
  ir.declarations[0].body = bare(false);
  assert.match(evaluate(ir, ['box', 'west', false]).reason, /指纹或来源/);
  assert.match(evaluate(fixture(['or', bare(true), ['magic']]), ['box', 'west', false]).reason, /未声明操作/);
  const dead = fixture(['call', 'shipping/gate.ts#missing', []]);
  assert.match(evaluate(dead, ['box', 'west', false]).reason, /静态|目标/);
  assert.match(evaluate(fixture(['not', bare('text')]), ['box', 'west', false]).reason, /隐式转换/);
});

test('opaque data and accessor-backed inputs are rejected without invoking them', () => {
  let touched = 0;
  const check = fixture(arg(2));
  const accessor = ['box', 'west', true];
  Object.defineProperty(accessor, '0', { get() { touched++; return 'x'; } });
  const maliciousIR = { ...check };
  Object.defineProperty(maliciousIR, 'declarations', { get() { touched++; return []; } });
  const proxy = new Proxy(['box', 'west', true], { get() { touched++; return 'x'; } });
  for (const args of [accessor, proxy, [new String('box'), 'west', true], [, 'west', true], ['x', 'y', 1]]) {
    assert.equal(evaluate(check, args).kind, 'unknown');
  }
  assert.equal(evaluate(maliciousIR, ['box', 'west', true]).kind, 'unknown');
  assert.equal(touched, 0);
});

const parcelFile = "const MARK = 'sealed:'; export function isSealed(parcel: string): boolean { return parcel.startsWith(MARK); }";
const gate = `import { isSealed } from './seal';
const WITHHELD = 'plain:hold-';
function isCandidate(parcel: string, lane: string): boolean {
  return isSealed(parcel) || (lane === 'west' && parcel.startsWith('plain:') && !parcel.startsWith(WITHHELD));
}
export function routeParcel(parcel: string, lane: string, onHold: boolean): boolean {
  return isCandidate(parcel, lane) && (lane === 'west' || !onHold);
}`;
const sources = { [file]: gate, 'shipping/seal.ts': parcelFile };

astTest('the AST lowers a two-module synthetic slice and preserves short-circuit source reads', () => {
  const ir = lower(ts, sources, file, entry);
  assert.equal(ir.kind, 'ok');
  assert.equal(ir.declarations.length, 5);
  const tagged = evaluate(JSON.parse(JSON.stringify(ir)), ['sealed:17', 'east', false]);
  assert.equal(tagged.value, true);
  assert.deepEqual(tagged.reads.map(readName),
    [file + '#' + entry, file + '#isCandidate', 'shipping/seal.ts#isSealed', 'shipping/seal.ts#MARK']);
  assert.deepEqual(atoms(tagged), [['startsWith', true], ['eq', false], ['arg', false]]);
  const fallback = evaluate(ir, ['plain:17', 'west', true]);
  assert.equal(fallback.value, true);
  assert.equal(readName(fallback.reads.at(-1)), file + '#WITHHELD');
  assert.deepEqual(atoms(fallback),
    [['startsWith', false], ['eq', true], ['startsWith', true], ['startsWith', false], ['eq', true]]);
});

astTest('replacing the prefix anchors only that declaration, and moving lines preserves fingerprints', () => {
  const old = lower(ts, sources, file, entry);
  const next = lower(ts, { ...sources, 'shipping/seal.ts': parcelFile.replace('sealed:', 'stamped:') }, file, entry);
  const moved = lower(ts, { ...sources, [file]: '\n\n' + gate }, file, entry);
  assert.equal(next.kind, 'ok');
  assert.deepEqual(old.declarations.filter((row, index) => row.fingerprint !== next.declarations[index].fingerprint)
    .map(row => row.name), ['MARK']);
  assert.deepEqual(old.declarations.map(row => row.fingerprint), moved.declarations.map(row => row.fingerprint));
  assert.notEqual(old.declarations[0].line, moved.declarations[0].line);
  const query = ['sealed:17', 'east', false];
  const before = evaluate(old, query), after = evaluate(next, query);
  assert.deepEqual([before.value, after.value], [true, false]);
  assert.equal(before.reads[2], after.reads[2]);
  assert.notEqual(before.reads[3], after.reads[3]);
});

astTest('an unsupported suffix decision produces an unknown only on paths that actually reach it', () => {
  const revised = { ...sources, [file]: gate.replace('!parcel.startsWith(WITHHELD)',
    "!parcel.startsWith(WITHHELD) && !parcel.endsWith(':hold')") };
  const ir = lower(ts, revised, file, entry);
  assert.equal(evaluate(ir, ['sealed:parcel', 'west', false]).value, true);
  assert.equal(evaluate(ir, ['plain:hold-44', 'west', false]).value, false);
  const reached = evaluate(ir, ['plain:44', 'west', false]);
  assert.equal(reached.kind, 'unknown');
  assert.match(reached.reason, /endsWith/);
  assert.deepEqual(atoms(reached), [['startsWith', false], ['eq', true], ['startsWith', true], ['startsWith', false]]);
});

astTest('ambiguous imports and hidden parameter semantics are conservatively refused', () => {
  const ambiguous = lower(ts, { ...sources, 'shipping/seal/index.ts': parcelFile }, file, entry);
  assert.match(evaluate(ambiguous, ['sealed:17', 'west', false]).reason, /唯一/);
  const alias = lower(ts, { ...sources, [file]: gate.replace('import { isSealed }', 'import { isSealed as local }')
    .replace('return isSealed(parcel)', 'return local(parcel)') }, file, entry);
  assert.equal(evaluate(alias, ['sealed:17', 'west', false]).kind, 'unknown');
  const defaults = lower(ts, { ...sources, [file]: gate.replace('onHold: boolean', 'onHold = false') }, file, entry);
  assert.equal(defaults.kind, 'unknown');
  const extraTop = lower(ts, { ...sources, [file]: gate + '\nconsole.log("state")' }, file, entry);
  assert.match(extraTop.reason, /顶层/);
  let touched = 0;
  const spoofed = {};
  Object.defineProperty(spoofed, file, { get() { touched++; return gate; } });
  assert.equal(lower(ts, spoofed, file, entry).kind, 'unknown');
  assert.equal(touched, 0);
});
