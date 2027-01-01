import assert from 'node:assert/strict';
import { at, inspectClass, sha256 } from '../../retry/storybook/source.mjs';

const commands = {
  resetEntries: 'this.entries = initial === undefined ? [] : [this.clone(initial)];',
  setTip: 'this.index = this.entries.length - 1;',
  replaceCurrent: 'this.entries[this.index] = this.clone(value);',
  truncateFuture: 'this.entries = this.entries.slice(0, this.index + 1);',
  append: 'this.entries.push(this.clone(value));',
  captureClone: 'const copied = this.clone(value);',
  appendCaptured: 'this.entries.push(copied);',
  trimCapacity: 'this.entries = this.entries.slice(-this.maxEntries);',
  moveBack: 'this.index -= 1;',
  moveForward: 'this.index += 1;',
  returnSnapshot: 'return this.clone(this.entries[this.index]);',
  returnNull: 'return null;',
  returnVoid: 'return;',
};
const tests = {
  equivalentAtCursor: 'this.index >= 0 && this.equivalent(this.entries[this.index], value)',
  overCapacity: 'this.entries.length > this.maxEntries',
  cannotUndo: '!this.canUndo',
  cannotRedo: '!this.canRedo',
};
const getterExpressions = { canUndo: 'this.index > 0', canRedo: 'this.index >= 0 && this.index < this.entries.length - 1' };
const layout = 'class ProjectHistory<T> { private entries: T[] = []; private index = -1;'
  + 'constructor(private readonly clone: (value: T) => T, private readonly maxEntries = 50,'
  + 'private readonly equivalent: (left: T, right: T) => boolean = Object.is) {} }';

const supportedHelpers = {
  isProjectRecord: '9c754cb68deb2351ba5015007eb30ead5269c674203350f7d3bcaad4d078a9f8',
  sameProjectValue: '51a82186380d27560f608f16b865c12b061a21fdbca47645b56a6372829cba1c',
};

function form(ts, node) {
  const children = [];
  ts.forEachChild(node, child => { children.push(form(ts, child)); });
  // Preserve binding and literal spelling but no comments, whitespace, or source line numbers.
  return children.length > 0 ? [node.kind, children] : [node.kind, node.getText(node.getSourceFile())];
}

const signature = (ts, node) => sha256(JSON.stringify(form(ts, node)));
const parse = (ts, code) => ts.createSourceFile('shape.ts', code, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
const first = (ts, code) => parse(ts, code).statements[0];
const expr = (ts, code) => first(ts, code + ';').expression;
const unique = (items, message) => {
  assert.equal(items.length, 1, message);
  return items[0];
};

function projection(ts, object, parameter) {
  assert(ts.isObjectLiteralExpression(object));
  const [spread, ...rest] = object.properties;
  assert(spread && ts.isSpreadAssignment(spread) && ts.isIdentifier(spread.expression) && spread.expression.text === parameter,
    '比较器未对原参数作直接扩展');
  const fields = rest.map(node => {
    assert(ts.isPropertyAssignment(node) && ts.isIdentifier(node.name) && ts.isIdentifier(node.initializer)
      && node.initializer.text === 'undefined' && node.name.text !== '__proto__', '元数据投影包含未知表达式');
    return node.name.text;
  });
  assert.equal(new Set(fields).size, fields.length, '元数据投影重复');
  return fields.sort();
}

function comparator(unit) {
  const { ts, ast } = unit;
  const definitions = ast.statements.filter(ts.isFunctionDeclaration);
  const named = name => unique(definitions.filter(node => node.name?.text === name), '等价函数绑定不唯一 ' + name);
  const root = named('sameProjectContent');
  assert(root.body?.statements.length === 1 && root.parameters.length === 2 && !root.asteriskToken
    && !root.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.AsyncKeyword), '比较器的边界超出受检形状');
  const parameters = root.parameters.map(item => {
    assert(ts.isIdentifier(item.name) && !item.initializer && !item.dotDotDotToken
      && !['undefined', 'JSON', 'sameProjectValue'].includes(item.name.text), '比较参数绑定含未知遮蔽');
    return item.name.text;
  });
  assert.equal(new Set(parameters).size, 2);
  const [exit] = root.body.statements;
  assert(ts.isReturnStatement(exit) && exit.expression);
  const value = exit.expression;
  const isCall = node => ts.isCallExpression(node) && !node.questionDotToken && !node.typeArguments;
  let strategy, closure, operands;
  if (ts.isBinaryExpression(value) && value.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken) {
    operands = [value.left, value.right].map(node => {
      assert(isCall(node) && node.arguments.length === 1 && ts.isPropertyAccessExpression(node.expression)
        && !node.expression.questionDotToken && ts.isIdentifier(node.expression.expression)
        && node.expression.expression.text === 'JSON' && node.expression.name.text === 'stringify', '序列化比较端点不明确');
      return node.arguments[0];
    });
    assert.equal(definitions.length, 1, '序列化比较含额外声明');
    strategy = 'serialization';
    closure = [root];
  } else {
    assert(isCall(value) && ts.isIdentifier(value.expression) && value.expression.text === 'sameProjectValue'
      && value.arguments.length === 2 && definitions.length === 3, '比较器调用超出受检形状');
    const helpers = Object.entries(supportedHelpers).map(([name, expected]) => {
      const node = named(name);
      assert.equal(signature(ts, node), expected, '递归比较助手含未知语义');
      return node;
    });
    closure = [root, ...helpers];
    operands = [...value.arguments];
    strategy = 'recursive-json';
  }
  const [left, right] = operands.map((item, index) => projection(ts, item, parameters[index]));
  assert.deepEqual(left, right, '两侧元数据投影不同');
  const functions = closure.map(node => ({ name: node.name.text, at: at(unit, node), fingerprint: signature(ts, node) }));
  return { strategy, ignoresTopLevel: left, parameters,
    fingerprint: sha256(JSON.stringify(functions.map(item => item.fingerprint))), functions };
}

function lowerBodies(unit, members) {
  const { ts } = unit;
  const statementForms = Object.fromEntries(Object.entries(commands).map(([name, text]) => [signature(ts, first(ts, text)), name]));
  const testForms = Object.fromEntries(Object.entries(tests).map(([name, text]) => [signature(ts, expr(ts, text)), name]));
  function statement(node) {
    if (ts.isIfStatement(node)) {
      const fingerprint = signature(ts, node.expression);
      assert(testForms[fingerprint], '历史条件超出已支持的表达式');
      const block = item => !item ? [] : (ts.isBlock(item) ? [...item.statements] : [item]).map(statement);
      return { op: 'if', test: testForms[fingerprint], then: block(node.thenStatement), else: block(node.elseStatement),
        at: at(unit, node), fingerprint };
    }
    const fingerprint = signature(ts, node);
    assert(statementForms[fingerprint], '历史语句超出已支持的表达式，行 ' + at(unit, node).line);
    return { op: statementForms[fingerprint], at: at(unit, node), fingerprint };
  }
  return Object.fromEntries(Object.entries(members).map(([name, node]) => {
    assert(node.body && !node.asteriskToken && !node.modifiers?.some(item => item.kind === ts.SyntaxKind.AsyncKeyword),
      '动作需要直接同步方法');
    const param = name === 'push' ? 'value' : name === 'reset' ? 'initial' : null;
    assert.deepEqual(node.parameters.map(item => item.name.getText()), param === null ? [] : [param], '动作参数语义未知');
    assert(node.parameters.every(item => !item.initializer && !item.dotDotDotToken), '动作参数求值超出受检形状');
    return [name, { at: at(unit, node), body: node.body.statements.map(statement) }];
  }));
}

export function inspect(unit) {
  const { ts, ast } = unit;
  assert.equal(ast.statements.filter(ts.isImportDeclaration).length, 1);
  assert(ast.statements.every(node => ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)
    || (ts.isImportDeclaration(node) && node.importClause?.isTypeOnly && node.moduleSpecifier.text === './model')),
  '模块初始化、外部导入或新类型作用超出试验');
  const { definition, fields, ctor, methods, getters } = inspectClass(unit);
  const actualLayout = [fields.entries, fields.index, ctor].map(node => signature(ts, node));
  const expectedLayout = [...first(ts, layout).members].map(node => signature(ts, node));
  assert.deepEqual(actualLayout, expectedLayout, '存储或构造绑定不在受检形状');
  const forName = name => unique(definition.members.filter(node => ts.isMethodDeclaration(node) && node.name?.text === name),
    '初始化动作不唯一 ' + name);
  const actions = lowerBodies(unit, { reset: forName('reset'), push: forName('push'), ...methods });
  const observations = Object.fromEntries(Object.entries(getters).map(([name, node]) => {
    assert(node.body?.statements.length === 1 && node.parameters.length === 0);
    const value = node.body.statements[0];
    assert(ts.isReturnStatement(value) && value.expression);
    const fingerprint = signature(ts, value.expression);
    assert.equal(fingerprint, signature(ts, expr(ts, getterExpressions[name])), '可重做观察的语义不在受检形状');
    return [name, { at: at(unit, node), fingerprint }];
  }));
  return {
    format: 'sbs.assurance-history-ir/1',
    source: unit.source.file,
    storage: { fields: ['entries', 'index'], fingerprint: sha256(JSON.stringify(actualLayout)),
      anchors: [fields.entries, fields.index, ctor].map(node => at(unit, node)), maxEntries: 50 },
    comparator: comparator(unit),
    actions, observations,
    boundary: { values: 'bounded plain JSON', effects: 'local injected clone notice plus throw', identity: 'isolated owned history',
      excludes: ['real deployment exceptions', 'arbitrary callbacks or aliases', 'module or React initialization', 'numeric and object runtime outside JSON'] },
  };
}
