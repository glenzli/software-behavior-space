import { mkdtemp, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { batch, snapshot, tool } from './host.mjs';

const children = (node) => node?.inner ?? [];
const ident = (name) => typeof name === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(name);
const literal = (value) => ['lit', value];
const variable = (name) => ['var', name];
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const choose = (cond, yes, no) => equal(yes, no) ? yes : ['if', cond, yes, no];
const logical = { '&&': 'and', '||': 'or', '==': 'eq', '!=': 'ne' };
const binaries = new Map();

function requireShape(ok, reason) {
  if (!ok) throw new Unsupported(reason);
}

class Unsupported extends Error {}

function walk(node, visit) {
  visit(node);
  for (const child of children(node)) walk(child, visit);
}

function sourcePath(unit, location) {
  requireShape(location?.file && !location.expansionLoc && !location.spellingLoc, '需要直接的 Clang 物理位置');
  const file = relative(unit.directory, location.file);
  requireShape(unit.read.has(file), '声明不在固定 Git 源文件中');
  return file;
}

function position(unit, file, node) {
  const { data } = unit.read.get(file);
  const { begin, end } = node.range ?? {};
  requireShape(begin && end && !begin.spellingLoc && !begin.expansionLoc && !end.spellingLoc && !end.expansionLoc,
    '宏或非物理源码跨度');
  const start = begin.offset;
  const finish = end.offset + end.tokLen;
  requireShape(Number.isInteger(start) && Number.isInteger(finish) && start >= 0 && finish > start && finish <= data.length,
    '无效 Clang 字节跨度');
  const line = data.subarray(0, start).toString('utf8').split('\n').length;
  return { line, text: data.subarray(start, finish).toString('utf8') };
}

function withoutMacros(node) {
  walk(node, (part) => {
    for (const loc of [part.loc, part.range?.begin, part.range?.end]) {
      requireShape(!loc?.spellingLoc && !loc?.expansionLoc, '不支持宏展开的切片声明或语句');
    }
  });
}

function findRecord(unit, name) {
  const records = unit.ast.filter((node) => node.kind === 'CXXRecordDecl' && node.name === name && node.completeDefinition);
  requireShape(records.length === 1 && !records[0].bases?.length, '状态或所属类不唯一，或包含继承');
  return records[0];
}

function storage(unit, owner, state) {
  const fields = new Map();
  const recorded = [];
  for (const record of new Set([owner, state])) {
    const file = sourcePath(unit, record.loc);
    for (const node of children(record).filter(({ kind }) => kind === 'FieldDecl')) {
      const { line } = position(unit, file, node);
      const projected = record === state && node.type?.qualType === 'bool' && !node.isBitfield && ident(node.name);
      recorded.push({ record: record.name, name: node.name, type: node.type?.qualType ?? 'unknown', file, line, projected });
      if (projected) {
        withoutMacros(node);
        requireShape(children(node).every((child) => child.kind === 'CXXBoolLiteralExpr'), '状态字段初始化具有未建模的形状');
        fields.set(node.id, { file, node, name: node.name });
      }
    }
  }
  requireShape(fields.size > 0 && fields.size <= 16, '布尔投影字段数超出切片范围');
  return { fields, recorded };
}

function methods(unit, owner) {
  const byEntry = new Map();
  const byId = new Map();
  for (const def of unit.ast.filter((node) => node.kind === 'CXXMethodDecl' && node.parentDeclContextId === owner.id)) {
    const body = children(def).find((node) => node.kind === 'CompoundStmt');
    if (!body) continue;
    const decl = children(owner).find((node) => node.id === def.previousDecl);
    if (!decl) continue;
    const info = { decl, def, body, file: sourcePath(unit, def.loc), declarationFile: sourcePath(unit, owner.loc) };
    const same = byEntry.get(def.name) ?? [];
    same.push(info);
    byEntry.set(def.name, same);
    byId.set(def.id, info);
    byId.set(decl.id, info);
  }
  return { byEntry, byId };
}

function memberCall(node) {
  const [callee] = children(node);
  const [receiver] = children(callee);
  if (callee?.kind !== 'MemberExpr') return '未解析的 C++ 成员调用';
  return `${receiver?.type?.qualType ?? 'unknown'}.${callee.name}`;
}

function effectsIn(body) {
  const effects = [];
  walk(body, (node) => {
    if (node.kind === 'CXXMemberCallExpr') effects.push(memberCall(node));
  });
  return [...new Set(effects)];
}

function receiverOf(node) {
  let current = node;
  while (current?.kind === 'ParenExpr' && children(current).length === 1) [current] = children(current);
  return current;
}

function compileMethod(context, selected, visiting = new Set()) {
  const { unit, owner, state, fields, lookup, analysis, used } = context;
  const { decl, def, body } = selected;
  requireShape(!visiting.has(def.id) && visiting.size < 8, '未建模的递归方法闭包');
  requireShape(selected.file === unit.file && !decl.virtual && !decl.pure && !def.isImplicit && !def.isVariadic,
    '未建模的声明分派');
  const effects = effectsIn(body);
  analysis.externalEffects.push(...effects);
  requireShape(!effects.length, `具有未封闭的外部或成员效果 ${effects.join(', ')}`);
  withoutMacros(def);
  withoutMacros(decl);
  const attrs = children(def).concat(children(decl)).filter(({ kind }) => kind.endsWith('Attr'));
  requireShape(attrs.every(({ kind }) => kind === 'WarnUnusedResultAttr'), '未建模的方法属性');
  const signature = def.type?.qualType ?? '';
  requireShape(signature.startsWith('bool ('), '仅选择布尔返回的方法');
  const params = children(def).filter(({ kind }) => kind === 'ParmVarDecl');
  const isStatic = decl.storageClass === 'static';
  const sameObject = params[0];
  const scheduler = owner !== state;
  requireShape(scheduler ? isStatic && params.length === 1 && sameObject.type.qualType === `const ${state.name} &`
    : !isStatic && params.length === 0, '只接受唯一 const-ref 投影或无参数的直接 this 投影');
  const active = new Set([...visiting, def.id]);
  used.set(def.id, selected);
  const input = new Map([...fields.values()].map(({ name }) => [name, variable(name)]));
  let steps = 0;

  function stateMember(node, write) {
    const [object] = children(node);
    const receiver = receiverOf(object);
    const binding = fields.get(node.referencedMemberDecl);
    requireShape(node.kind === 'MemberExpr' && binding && binding.name === node.name && children(node).length === 1,
      '状态字段不在直接布尔投影或声明未绑定');
    requireShape(scheduler ? node.isArrow === false && receiver?.kind === 'DeclRefExpr'
      && receiver.referencedDecl?.id === sameObject.id && !write
      : node.isArrow === true && receiver?.kind === 'CXXThisExpr', '状态接收器或写入别名未封闭');
    return binding.name;
  }

  function expression(node, current) {
    requireShape(node && ++steps <= 256, '表达式超出静态展开预算');
    const parts = children(node);
    const [a, b] = parts;
    if (node.kind === 'ParenExpr' || node.kind === 'ImplicitCastExpr' && node.castKind === 'LValueToRValue') {
      requireShape(parts.length === 1 && (node.kind === 'ParenExpr' || node.type?.qualType === 'bool'
        && ['bool', 'const bool'].includes(a.type?.qualType)), '存在影响类型的隐式转换');
      return expression(a, current);
    }
    if (node.kind === 'CXXBoolLiteralExpr' && typeof node.value === 'boolean') return literal(node.value);
    if (node.kind === 'MemberExpr') {
      const name = stateMember(node, false);
      analysis.reads.add(name);
      return current.get(name);
    }
    if (node.kind === 'UnaryOperator' && node.opcode === '!' && parts.length === 1) return ['not', expression(a, current)];
    if (node.kind === 'BinaryOperator' && Object.hasOwn(logical, node.opcode) && parts.length === 2) {
      return [logical[node.opcode], expression(a, current), expression(b, current)];
    }
    if (node.kind === 'CallExpr' && parts.length === 2 && scheduler) {
      const callee = a.kind === 'ImplicitCastExpr' && a.castKind === 'FunctionToPointerDecay' ? children(a)[0] : a;
      const receiver = receiverOf(b);
      const dependency = lookup.byId.get(callee?.referencedDecl?.id);
      requireShape(callee?.kind === 'DeclRefExpr' && dependency && receiver?.kind === 'DeclRefExpr'
        && receiver.referencedDecl?.id === sameObject.id, '不能确认调用目标和相同 const-ref 接收器');
      analysis.calls.push({ caller: def.name, callee: dependency.def.name, file: selected.file,
        line: position(unit, selected.file, node).line, binding: 'same-const-ref' });
      const result = compileMethod(context, dependency, active);
      requireShape(equal([...current], [...input]), '纯方法内联使用了修改后的状态');
      return result.expr;
    }
    throw new Unsupported(`未建模的 C++ 表达式 ${node.kind}${node.opcode ? ' ' + node.opcode : ''}`);
  }

  function control(statements, current, path, fallthrough = null) {
    requireShape(++steps <= 256, '超出静态控制流展开预算');
    if (!statements.length) {
      requireShape(fallthrough, '未闭合的返回路径');
      return fallthrough(current, path);
    }
    const [first, ...rest] = statements;
    const parts = children(first);
    const suffix = (next, condition) => control(rest, next, condition, fallthrough);
    if (first.kind === 'ReturnStmt') {
      requireShape(parts.length === 1 && rest.length === 0, '返回后的文本或返回形状没有验证');
      return { expr: expression(parts[0], current), state: current };
    }
    if (first.kind === 'IfStmt') {
      requireShape(!first.hasInit && !first.hasVar && !first.isConstexpr && !first.isConsteval
        && parts.length === (first.hasElse ? 3 : 2), '未建模的 if 条件或初始化');
      const [test, yes, no] = parts;
      const condition = expression(test, current);
      const left = control([yes], new Map(current), ['and', path, condition], suffix);
      const rejected = ['and', path, ['not', condition]];
      const right = no ? control([no], new Map(current), rejected, suffix) : suffix(new Map(current), rejected);
      return { expr: choose(condition, left.expr, right.expr), state: new Map([...current.keys()].map((name) =>
        [name, choose(condition, left.state.get(name), right.state.get(name))])) };
    }
    if (first.kind === 'CompoundStmt') return control(parts, current, path, suffix);
    if (first.kind === 'BinaryOperator' && first.opcode === '=' && parts.length === 2) {
      const [target, value] = parts;
      const name = stateMember(target, true);
      const next = expression(value, current);
      analysis.writes.add(name);
      analysis.writeConditions.push({ field: name, when: path, file: selected.file,
        line: position(unit, selected.file, first).line });
      current.set(name, next);
      return suffix(current, path);
    }
    throw new Unsupported(`未建模的 C++ 语句 ${first.kind}`);
  }

  return control(children(body), input, literal(true));
}

export function project(unit, entry) {
  const { model, file } = unit;
  const sources = [...unit.read].map(([path, { sha256 }]) => ({ file: path, line: 1, sha256 }));
  const analysis = { closed: false, reads: new Set(), writes: new Set(), writeConditions: [], externalEffects: [], unresolved: [],
    storage: [], calls: [], includes: unit.edges, frontend: unit.version };
  const summary = () => ({ ...analysis, reads: [...analysis.reads], writes: [...analysis.writes] });
  try {
    const owner = findRecord(unit, model.owner);
    const state = owner.name === model.stateRecord ? owner : findRecord(unit, model.stateRecord);
    const { fields, recorded } = storage(unit, owner, state);
    analysis.storage = recorded;
    const lookup = methods(unit, owner);
    const selected = lookup.byEntry.get(entry) ?? [];
    requireShape(selected.length === 1, selected.length ? '同名入口存在多个定义' : '入口在固定版本缺失');
    const [method] = selected;
    sources.find((source) => source.file === file).line = position(unit, file, method.def).line;
    const header = sourcePath(unit, state.loc);
    sources.find((source) => source.file === header).line = position(unit, header, state).line;
    const used = new Map();
    const result = compileMethod({ unit, owner, state, fields, lookup, analysis, used }, method);
    analysis.closed = true;
    const layout = [...fields.values()].map(({ name }) => ({ name, type: 'bool' }));
    const ir = { params: [], state: layout, result: 'bool', expr: result.expr,
      updates: Object.fromEntries([...analysis.writes].map((name) => [name, result.state.get(name)])), effects: [] };
    const native = { owner, state, fields, used, entry, unit };
    return { ok: true, ir, sources, analysis: summary(), native };
  } catch (error) {
    if (!(error instanceof Unsupported)) throw error;
    analysis.unresolved.push(error.message);
    return { ok: false, reason: error.message, sources, analysis: summary() };
  }
}

async function load(options) {
  requireShape(ident(options.entry), '入口必须是 C++ 成员标识符');
  return project(await snapshot(options), options.entry);
}

export async function compile(options) {
  try {
    const { native, ...packet } = await load(options);
    return packet;
  } catch (error) {
    return { ok: false, reason: error instanceof Unsupported ? error.message : 'Clang 固定源码前端未完成' };
  }
}

function probe({ owner, state, fields, used, entry, unit }) {
  const stateFields = [...fields.values()].map(({ file, node }) => `${position(unit, file, node).text};`);
  const methods = [...used.values()];
  const decls = methods.map(({ declarationFile, decl }) => `${position(unit, declarationFile, decl).text};`);
  const original = methods.map(({ file, def }) => position(unit, file, def).text);
  const separate = owner !== state;
  const types = separate ? `struct ${state.name} { ${stateFields.join('\n')} };\nstruct ${owner.name} { ${decls.join('\n')} };`
    : `struct ${owner.name} { ${stateFields.join('\n')}\n${decls.join('\n')} };`;
  const lines = [...fields.values()].map(({ name }) => `std::cout << (state.${name} ? "true" : "false") << ' ';`);
  const variables = [...fields.keys()].map((_, i) => `bit${i}`);
  const invoke = separate ? `${owner.name}::${entry}(state)` : `state.${entry}()`;
  return `#include <iostream>
${types}
${original.join('\n\n')}
int main() {
    bool ${variables.join(", ")};
    while (std::cin >> ${variables.join(' >> ')}) {
        ${state.name} state { ${variables.join(', ')} };
        const bool result = ${invoke};
        std::cout << (result ? "true" : "false") << ' ';
        ${lines.join('\n        ')}
        std::cout << '\\n';
    }
}
`;
}

async function build(result, work) {
  const directory = await mkdtemp(join(work, 'clang-native-'));
  const file = join(directory, 'probe.cpp');
  const binary = join(directory, 'probe');
  await writeFile(file, probe(result.native), { flag: 'wx' });
  await tool('clang++', ['-std=c++20', '-O0', file, '-o', binary], directory);
  return { binary, directory };
}

function fixture(inputs, state) {
  requireShape(Array.isArray(inputs) && inputs.length <= 512, '批次超出 512 个原件输入预算');
  return inputs.map((input) => {
    requireShape(input && Object.keys(input).length === state.length, '输入状态字段数不符');
    return state.map(({ name }) => {
      requireShape(Object.hasOwn(input, name) && typeof input[name] === 'boolean', '布尔状态字段不符');
      return input[name] ? '1' : '0';
    }).join(' ');
  }).join('\n') + '\n';
}

function observed(stdout, inputCount, state) {
  const rows = stdout.trim().split('\n');
  requireShape(rows.length === inputCount, '原件输出行数不一致');
  return rows.map((line) => {
    const values = line.trim().split(' ');
    requireShape(values.length === state.length + 1 && values.every((value) => ['true', 'false'].includes(value)),
      '原件输出状态格式不一致');
    const [result, ...next] = values.map((value) => value === 'true');
    return { result, state: Object.fromEntries(state.map(({ name }, i) => [name, next[i]])) };
  });
}

export async function run(options) {
  try {
    const result = await load(options);
    if (!result.ok) return { unknown: result.reason };
    const text = fixture(options.inputs, result.ir.state);
    if (!options.inputs.length) return [];
    const key = JSON.stringify([options.repo, options.revision, options.file, options.entry, options.work]);
    if (!binaries.has(key)) binaries.set(key, build(result, options.work).catch((error) => {
      binaries.delete(key);
      throw error;
    }));
    const { binary, directory } = await binaries.get(key);
    return observed(await batch(binary, text, directory), options.inputs.length, result.ir.state);
  } catch (error) {
    return { unknown: error instanceof Unsupported ? error.message : 'C++ 原件探针编译或执行未完成' };
  }
}
