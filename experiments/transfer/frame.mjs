import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isAbsolute, join } from 'node:path';
import { read } from '../behavior/archive.mjs';
import { analyze, successors } from '../../src/behavior/ir.mjs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { atom, matchFrame, negate, whenAll, whenAny } from '../../src/transfer/frame.mjs';
import { spec as rhythmSpec, verify as verifyRhythm } from './rhythm/adapter.mjs';

export const evidenceFile = new URL('./frame-evidence.json', import.meta.url);
const rhythmFile = new URL('./rhythm/evidence.json', import.meta.url);
const rhythmPath = 'src/music/passageVersions.ts';
const require = createRequire(import.meta.url);
const hash = (value) => createHash('sha256').update(value).digest('hex');
const zero = atom('revisionIsZero');
const existing = atom('hasExistingGroup');
const advancing = atom('advanceWorkingVersion');
const matching = atom('hasMatchingCandidate');
const scopeCxx = 'Shadow 的归档 Clang 降级 IR，已建模的 C++ 对象字段和串行调用';
const scopeTs = 'Rhythm 固定修订的 storePassageVersion，对正常输入的逻辑返回状态';
const cxxAssumptions = ['已降级 IR 的操作与字段效应覆盖所选 C++ 方法'];
const tsAssumptions = [
  '输入是无代理、无 getter 或自定义迭代/数组方法的正常数据对象',
  '数组方法与已定位范围键/内容等价助手无外部状态写入',
  '观察由返回值的逻辑字段给出，对象身份、异常和执行时长不进入投影',
];
const effect = (action, atoms, guard, mayWrites, unresolved, source) => ({
  format: 'sbs.effect/1', action, atoms, guard, mayWrites, unresolved, source, coverage: 'complete-in-domain',
});
const watch = (id, dependencies, source) => ({
  format: 'sbs.observation/1', id, dependencies, source, coverage: 'complete-in-domain',
});
const clause = (field, when) => ({ fields: [field], when });

function flow(program) {
  const next = structuredClone(program);
  for (const method of Object.values(next.methods)) delete method.flow;
  return analyze(next);
}

function cppEffect(program, name, source) {
  const method = program.methods[name];
  assert(method.flow && !method.unknown, name);
  const writes = new Map();
  const unresolved = [];
  let split = false;
  let paths = 0;

  function add(field, when) {
    const seen = writes.get(field) ?? [];
    seen.push(when);
    writes.set(field, seen);
  }

  function walk(pc, pathCondition, prior = -1) {
    assert(++paths <= 128, 'CPP 作用路径超过该适配器预算');
    const instruction = method.code[pc];
    if (instruction.dst?.startsWith('@')) add(instruction.dst, pathCondition);
    if (instruction.op === 'call') {
      const callee = program.methods[instruction.name];
      if (callee?.flow && !callee.unknown) {
        for (const field of callee.flow.writes) add(field, pathCondition);
      } else {
        unresolved.push({ effect: `无法解析内部调用 ${instruction.name}`, when: pathCondition });
      }
    }

    const next = successors(method.code, pc);
    if (instruction.op === 'branch' && prior === pc - 1) {
      const condition = method.code[prior];
      if (condition?.op === 'eq' && condition.args?.[0] === '%revision'
          && condition.args[1]?.v === '0' && condition.dst === instruction.args[0]) {
        split = true;
        walk(next[0], whenAll(pathCondition, zero), pc);
        walk(next[1], whenAll(pathCondition, negate(zero)), pc);
        return;
      }
    }
    for (const target of next) walk(target, pathCondition, pc);
  }

  walk(0, true);
  const mayWrites = [...writes].sort(([a], [b]) => a.localeCompare(b))
    .map(([field, paths]) => clause(field, whenAny(...paths)));
  assert.deepEqual([...writes.keys()].sort(), method.flow.writes, '路径写集与独立数据流摘要不同');
  return effect(name, split ? ['revisionIsZero'] : [], true, mayWrites, unresolved, source);
}

function shadowData() {
  const { inputs } = read();
  const reader = 'hasDeferredCompletionAction';
  const write = 'captureAutosaveSnapshot';
  const original = flow(inputs.programs.store);
  const altered = flow(inputs.trial.ir);
  const archivedCxxSource = Object.entries(inputs.source.hashes)
    .find(([path]) => path.endsWith('/edit_persistence_state.cpp'));
  assert(archivedCxxSource);
  const originalSource = {
    scope: scopeCxx,
    domain: `shadow:store:${archivedCxxSource[0].split(':')[0]}`,
    evidence: [`behavior:${archivedCxxSource.join(':')}`, `behavior:store:${jsonDigest(inputs.programs.store)}`],
    assumptions: cxxAssumptions,
  };
  assert.match(inputs.trial.source, /^[a-f0-9]{64}$/);
  const mutantSource = {
    scope: scopeCxx + '（受控变体）',
    domain: `shadow:store:variant:${inputs.trial.source}`,
    evidence: [`behavior:payload-change:${inputs.trial.source}`, `behavior:store-mutant:${jsonDigest(inputs.trial.ir)}`],
    assumptions: cxxAssumptions,
  };
  const getter = original.methods[reader];
  const revisionGetter = original.methods.autosaveSnapshotRevision;
  assert.deepEqual(getter.flow.writes, []);
  assert.deepEqual(getter.flow.calls, []);
  assert.deepEqual(revisionGetter.flow.writes, []);
  assert.deepEqual(revisionGetter.flow.calls, []);
  assert.deepEqual(getter.flow.reads, altered.methods[reader].flow.reads);
  const actions = {
    original: cppEffect(original, write, originalSource),
    mutant: cppEffect(altered, write, mutantSource),
    getter: cppEffect(original, reader, originalSource),
  };
  const deferred = watch(reader, getter.flow.reads, originalSource);
  const deferredMutant = watch(reader, altered.methods[reader].flow.reads, mutantSource);
  const revision = watch('autosaveSnapshotRevision', revisionGetter.flow.reads, originalSource);
  const native = Object.fromEntries(['hit', 'miss'].map((key) => {
    const { word, revision: input, original: old, changed } = inputs.trial.probes[key];
    const decode = (text) => text.split(';')[0].split(':')[1].endsWith('1');
    return [key, { inputClass: input === '0' ? 'zero' : 'nonzero', word,
      original: decode(old), mutant: decode(changed), record: jsonDigest(inputs.trial.probes[key]) }];
  }));
  assert.deepEqual([native.hit.original, native.hit.mutant, native.miss.original, native.miss.mutant],
    [false, true, false, false]);
  return { actions, observations: { deferred, deferredMutant, revision }, native };
}

const compact = (node, ast) => node.getText(ast).replace(/\s+/g, '');

function tsFacts(ts, bytes) {
  const ast = ts.createSourceFile(rhythmPath, bytes.toString(), ts.ScriptTarget.Latest, true);
  assert.equal(ast.parseDiagnostics.length, 0);
  const stores = ast.statements.filter((node) => ts.isFunctionDeclaration(node)
    && node.name?.text === 'storePassageVersion');
  assert.equal(stores.length, 1);
  const store = stores[0];
  assert.equal(store.modifiers.map((node) => node.kind).join(), String(ts.SyntaxKind.ExportKeyword));
  assert.deepEqual(store.parameters.map((param) => param.name.getText(ast)),
    ['groups', 'scope', 'before', 'after', 'advanceWorkingVersion']);
  assert.equal(store.parameters[4].initializer.kind, ts.SyntaxKind.TrueKeyword);
  assert.equal(store.body.statements.length, 5);

  const [previous, match, retain, update, insert] = store.body.statements;
  assert.equal(compact(previous, ast), 'constprevious=groups.find(group=>group.id===passageScopeKey(scope));');
  assert.equal(compact(match, ast), 'constmatch=previous?.versions.find(version=>samePassage(version,after));');
  assert.equal(compact(retain, ast),
    'if(previous&&match&&(!advanceWorkingVersion||match.id===previous.workingId))returngroups;');
  assert(ts.isIfStatement(update) && !update.elseStatement && ts.isIdentifier(update.expression)
    && update.expression.text === 'previous');
  const mapped = update.thenStatement.expression;
  assert(ts.isReturnStatement(update.thenStatement) && ts.isCallExpression(mapped));
  assert.equal(compact(mapped.expression, ast), 'groups.map');
  assert.equal(mapped.arguments.length, 1);
  const [mapper] = mapped.arguments;
  assert(ts.isArrowFunction(mapper) && ts.isConditionalExpression(mapper.body));
  assert.deepEqual(mapper.parameters.map((param) => compact(param, ast)), ['group']);
  assert.equal(compact(mapper.body.condition, ast), 'group===previous');
  assert.equal(compact(mapper.body.whenFalse, ast), 'group');
  assert(ts.isObjectLiteralExpression(mapper.body.whenTrue));
  const [spread, working, versions] = mapper.body.whenTrue.properties;
  assert.equal(mapper.body.whenTrue.properties.length, 3);
  assert(ts.isSpreadAssignment(spread) && compact(spread.expression, ast) === 'group');
  assert(ts.isPropertyAssignment(working) && compact(working.name, ast) === 'workingId');
  const choose = working.initializer;
  assert(ts.isConditionalExpression(choose));
  assert.equal(compact(choose.whenFalse, ast), 'group.workingId');
  assert.equal(compact(choose.whenTrue, ast), 'match?.id??after.id');
  assert.equal(compact(versions, ast), 'versions:match?group.versions:[...group.versions,after]');
  assert.equal(compact(insert, ast),
    'return[...groups,{id:passageScopeKey(scope),scope,versions:[before,after],workingId:advanceWorkingVersion?after.id:undefined}];');
  const closed = ts.isIdentifier(choose.condition) && choose.condition.text === 'advanceWorkingVersion';
  assert(closed || choose.condition.kind === ts.SyntaxKind.TrueKeyword);
  const line = (node) => ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1;
  return {
    pattern: 'plain-array-group-copy/1', compiler: ts.version,
    path: rhythmPath, sourceSha256: hash(bytes),
    advanceCondition: closed ? 'parameter' : 'always',
    lines: {
      function: line(store), groupLookup: line(previous), matchLookup: line(match), earlyReturn: line(retain),
      existingGroup: line(update), workingId: line(choose), candidatePool: line(versions), insert: line(insert),
    },
    conditionRange: [choose.condition.getStart(ast), choose.condition.getEnd()],
  };
}

function rhythmData() {
  const evidence = JSON.parse(readFileSync(rhythmFile, 'utf8'));
  verifyRhythm(evidence);
  const rows = evidence.versions.after.rows;
  const source = {
    revision: rhythmSpec.after, moduleSha256: evidence.versions.after.files[rhythmPath].sha256,
    evidenceSha256: jsonDigest(evidence),
  };
  const select = (actions) => {
    const row = rows.find(([candidate]) => candidate.join('/') === actions.join('/'));
    assert(row, actions.join('/'));
    return row;
  };
  const before = ['select-default'];
  const prior = select(before);
  const held = select([...before, 'hold-distinct']);
  const sameCandidate = select([...before, 'hold-equivalent']);
  const advance = select([...before, 'select-distinct']);
  const forced = evidence.negative.row;
  assert.equal(evidence.negative.edit, 'force-advance-existing-group');
  const differences = (left, right) => {
    const [scopeL, idL, poolL] = left[1][0];
    const [scopeR, idR, poolR] = right[1][0];
    assert.equal(scopeL, scopeR);
    return {
      workingChange: idL !== idR,
      poolChange: JSON.stringify(poolL) !== JSON.stringify(poolR),
      evidence: jsonDigest(right),
    };
  };
  assert.deepEqual(forced[0], held[0]);
  const native = {
    hold: differences(prior, held),
    noNewCandidate: differences(prior, sameCandidate),
    advance: differences(prior, advance),
    forcedAdvance: differences(prior, forced),
    capture: '跨仓归档的原件和受控变体执行',
  };
  assert.deepEqual([native.hold.workingChange, native.hold.poolChange,
    native.noNewCandidate.poolChange, native.advance.workingChange, native.forcedAdvance.workingChange],
  [false, true, false, true, true]);
  return { source, native };
}

function tsEffects(facts, source) {
  assert.equal(facts.pattern, 'plain-array-group-copy/1');
  assert(['parameter', 'always'].includes(facts.advanceCondition));
  const updateWorking = facts.advanceCondition === 'parameter' ? advancing : true;
  const origin = {
    scope: scopeTs + (facts.advanceCondition === 'always' ? '（受控变体）' : ''),
    domain: `rhythm:passage-version:${source.revision}:${facts.sourceSha256}`,
    assumptions: tsAssumptions,
    evidence: [`rhythm:${source.revision}:${facts.sourceSha256}:${facts.lines.function}`,
      `rhythm:archived-native:${source.evidenceSha256}`],
  };
  return effect('storePassageVersion', ['hasExistingGroup', 'advanceWorkingVersion', 'hasMatchingCandidate'],
    whenAny(existing, negate(matching)), [
      clause('groups.membership', negate(existing)),
      clause('groups.workingId', whenAny(negate(existing), whenAll(existing, updateWorking))),
      clause('groups.candidatePool', whenAny(negate(existing), whenAll(existing, negate(matching)))),
    ], [], origin);
}

export function captureFrame({ repo, work }) {
  assert(isAbsolute(repo) && isAbsolute(work));
  const { source, native } = rhythmData();
  const ts = require(require.resolve('typescript', { paths: [repo] }));
  const bytes = execFileSync('git', ['-C', repo, 'show', `${source.revision}:${rhythmPath}`], {
    timeout: 10_000, cwd: work,
  });
  assert.equal(hash(bytes), source.moduleSha256, 'TypeScript 原件与已归档执行不一致');
  const original = tsFacts(ts, bytes);
  const [start, end] = original.conditionRange;
  const text = bytes.toString();
  assert.equal(text.slice(start, end), 'advanceWorkingVersion');
  const variant = text.slice(0, start) + 'true' + text.slice(end);
  const mutant = tsFacts(ts, Buffer.from(variant));
  assert.equal(original.advanceCondition, 'parameter');
  assert.equal(mutant.advanceCondition, 'always');
  writeFileSync(join(work, 'passageVersions.ts'), bytes, { flag: 'wx' });
  writeFileSync(join(work, 'passageVersions.variant.ts'), variant, { flag: 'wx' });
  return { format: 'sbs.frame-experiment/1', rhythm: { source, original, mutant, native }, shadow: shadowData() };
}

export function frameExamples(evidence) {
  assert.equal(evidence.format, 'sbs.frame-experiment/1');
  const shadow = shadowData();
  assert.deepEqual(evidence.shadow, shadow);
  const { source, native } = rhythmData();
  const { original, mutant } = evidence.rhythm;
  assert.deepEqual(evidence.rhythm.source, source);
  assert.deepEqual(evidence.rhythm.native, native);
  assert.equal(original.sourceSha256, source.moduleSha256);
  assert.equal(original.advanceCondition, 'parameter');
  assert.equal(mutant.advanceCondition, 'always');
  assert.notEqual(original.sourceSha256, mutant.sourceSha256);
  assert.match(mutant.sourceSha256, /^[a-f0-9]{64}$/);
  for (const pack of [original, mutant]) {
    assert.equal(pack.path, rhythmPath);
    assert(pack.lines.function < pack.lines.groupLookup && pack.lines.groupLookup < pack.lines.matchLookup
      && pack.lines.matchLookup < pack.lines.earlyReturn && pack.lines.earlyReturn < pack.lines.existingGroup
      && pack.lines.existingGroup < pack.lines.workingId && pack.lines.workingId < pack.lines.candidatePool
      && pack.lines.candidatePool < pack.lines.insert);
  }
  assert.deepEqual(original.lines, mutant.lines);
  assert.equal(original.compiler, mutant.compiler);
  assert.equal(original.conditionRange[0], mutant.conditionRange[0]);
  assert.equal(original.conditionRange[1] - original.conditionRange[0], 'advanceWorkingVersion'.length);
  assert.equal(mutant.conditionRange[1] - mutant.conditionRange[0], 'true'.length);

  const cpp = (action, observation, context) => matchFrame({
    effect: shadow.actions[action], observation: shadow.observations[observation], context,
  });
  const rhythm = tsEffects(original, source);
  const forced = tsEffects(mutant, source);
  const group = {
    scope: scopeTs,
    domain: rhythm.source.domain,
    assumptions: ['观察只读取指定的逻辑投影，成员关系与编号或候选池纳入各自依赖'],
    evidence: [`rhythm:projection:${source.evidenceSha256}`],
  };
  const working = watch('working-ids-by-group', ['groups.membership', 'groups.workingId'], group);
  const workingMutant = watch(working.id, working.dependencies, { ...group, domain: forced.source.domain,
    scope: forced.source.scope, evidence: [...group.evidence, `rhythm:forced-test:${native.forcedAdvance.evidence}`] });
  const pool = watch('candidate-pool-by-group', ['groups.membership', 'groups.candidatePool'], group);
  const hold = whenAll(existing, negate(advancing));
  const cppOpaque = structuredClone(shadow.actions.original);
  cppOpaque.unresolved.push({ effect: '受控对照：未分析的外部调用', when: true });
  const examples = {
    shadowGetter: cpp('getter', 'deferred'),
    shadowOriginal: cpp('original', 'deferred'),
    shadowObserveRevision: cpp('original', 'revision'),
    shadowMutant: cpp('mutant', 'deferredMutant'),
    shadowMutantZero: cpp('mutant', 'deferredMutant', zero),
    shadowMutantNonzero: cpp('mutant', 'deferredMutant', negate(zero)),
    shadowOpaque: matchFrame({ effect: cppOpaque, observation: shadow.observations.deferred }),
    rhythm: matchFrame({ effect: rhythm, observation: working }),
    rhythmHold: matchFrame({ effect: rhythm, observation: working, context: hold }),
    rhythmObservePool: matchFrame({ effect: rhythm, observation: pool, context: hold }),
    rhythmNewCandidate: matchFrame({ effect: rhythm, observation: pool, context: whenAll(hold, negate(matching)) }),
    rhythmForceAdvance: matchFrame({ effect: forced, observation: workingMutant, context: hold }),
  };
  assert.deepEqual(Object.values(examples).map(({ verdict }) => verdict), [
    'frame', 'frame', 'needs-check', 'partial-frame', 'needs-check', 'frame',
    'unknown', 'partial-frame', 'frame', 'partial-frame', 'needs-check', 'needs-check',
  ]);
  assert.deepEqual(examples.shadowMutant.requiredAtoms, { revisionIsZero: false });
  assert.deepEqual(examples.rhythm.requiredAtoms, { hasExistingGroup: true, advanceWorkingVersion: false });
  return {
    summary: '可忽略性随观察和参数分区而变。共同投影只在完整写覆盖与观察依赖下对有定义转移保持。',
    examples, native: { shadow: shadow.native, rhythm: native },
    methods: { shadow: '归档 Clang IR，重新执行写集数据流及条件路径检查',
      rhythm: '已固定 TypeScript 语法形状与人工桥接前提，默认核对归档观察与 AST 摘要' },
  };
}

export function verifyFrame() {
  return frameExamples(JSON.parse(readFileSync(evidenceFile, 'utf8')));
}
