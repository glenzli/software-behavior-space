import { inspectContext } from './context.mjs';
import { afterCloneControl, at, here, identifier, inspectClass, need, parse, property, receiver,
  compiler, compilerSha256, contextFile, historyFile, readGit, revision, testFile, Unsupported } from './source.mjs';

export const valueFields = ['entry_0', 'entry_1', 'entry_2', 'entry_3'];
const state = [{ name: 'length', type: 'int', min: 1, max: 4 }, { name: 'index', type: 'int', min: 0, max: 3 },
  ...valueFields.map(name => ({ name, type: 'string' }))];
const literal = value => ['lit', value];
const variable = name => ['var', name];

function lower(unit, structure) {
  const { ts, ast } = unit;
  const nodeAt = (node, statement) => ({ ...statement, at: at(unit, node) });
  const getters = new Map();
  const active = new Set();
  function getter(name) {
    if (getters.has(name)) return getters.get(name);
    const node = structure.getters[name];
    need(node && !active.has(name) && node.parameters.length === 0 && node.body?.statements.length === 1,
      '访问器包含未支持控制流 ' + name);
    const [ret] = node.body.statements;
    need(ts.isReturnStatement(ret) && ret.expression, '访问器必须返回封闭表达式');
    active.add(name);
    const result = expression(ret.expression, new Set());
    active.delete(name);
    getters.set(name, result);
    return result;
  }

  function expression(node, locals) {
    if (ts.isParenthesizedExpression(node)) return expression(node.expression, locals);
    if (receiver(ts, node, 'index')) return variable('index');
    if (property(ts, node, 'length') && receiver(ts, node.expression, 'entries')) return variable('length');
    for (const name of Object.keys(structure.getters)) if (receiver(ts, node, name)) return getter(name);
    if (ts.isIdentifier(node) && locals.has(node.text)) return variable(node.text);
    if (node.kind === ts.SyntaxKind.TrueKeyword || node.kind === ts.SyntaxKind.FalseKeyword) {
      return literal(node.kind === ts.SyntaxKind.TrueKeyword);
    }
    if (ts.isNumericLiteral(node)) {
      const numeric = Number(node.text);
      need(Number.isSafeInteger(numeric), '表达式含未建模整数');
      return literal(numeric);
    }
    if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.ExclamationToken) {
      return ['not', expression(node.operand, locals)];
    }
    if (ts.isBinaryExpression(node)) {
      const operator = ({ '+': 'add', '-': 'sub', '<': 'lt', '<=': 'le', '>': 'gt', '>=': 'ge',
        '===': 'eq', '!==': 'ne', '&&': 'and', '||': 'or' })[node.operatorToken.getText(ast)];
      if (operator) return [operator, expression(node.left, locals), expression(node.right, locals)];
    }
    throw new Unsupported('无法机械解析表达式 ' + ts.SyntaxKind[node.kind]);
  }

  const indexInDomain = expr => ['and', ['ge', expr, literal(0)], ['lt', expr, variable('length')]];
  function entryAt(expr) {
    let value = variable(valueFields.at(-1));
    for (let index = valueFields.length - 2; index >= 0; index--) {
      value = ['if', ['eq', expr, literal(index)], variable(valueFields[index]), value];
    }
    return value;
  }

  function emitIfEnabled(original, arg) {
    return nodeAt(original, { op: 'if', test: variable('cloneEmits'),
      then: [nodeAt(original, { op: 'emit', event: 'clone-observed', values: [arg] })], else: [] });
  }

  let serial = 0;
  const isClone = node => node && ts.isCallExpression(node) && !node.questionDotToken && receiver(ts, node.expression, 'clone');
  function cloneCall(node, locals, after) {
    const [arg] = node.arguments;
    need(node.arguments.length === 1 && ts.isElementAccessExpression(arg) && !arg.questionDotToken
      && receiver(ts, arg.expression, 'entries'), '克隆调用未能绑定到同一历史数组');
    const location = `retry_index_${serial++}`;
    const snapshot = `retry_snapshot_${serial++}`;
    const selected = variable(snapshot);
    return [nodeAt(arg.argumentExpression, { op: 'let', target: location, expr: expression(arg.argumentExpression, locals) }),
      nodeAt(arg, { op: 'if', test: indexInDomain(variable(location)), then: [
        nodeAt(arg, { op: 'let', target: snapshot, expr: entryAt(variable(location)) }),
        nodeAt(node, { op: 'call', name: 'clone', args: [selected], ok: [emitIfEnabled(node, selected)],
          fail: [emitIfEnabled(node, selected), nodeAt(node, { op: 'throw', reason: 'clone-rejected' })] }),
        ...after(selected),
      ], else: [nodeAt(arg, { op: 'unknown', reason: 'history-entry-outside-projected-array' })] })];
  }

  function statements(nodes, locals = new Set()) {
    const [first, ...next] = nodes;
    if (!first) return [];
    if (ts.isIfStatement(first)) {
      const branch = node => !node ? [] : ts.isBlock(node) ? statements(node.statements, new Set(locals)) : statements([node], new Set(locals));
      return [nodeAt(first, { op: 'if', test: expression(first.expression, locals), then: branch(first.thenStatement),
        else: branch(first.elseStatement) }), ...statements(next, locals)];
    }
    if (ts.isReturnStatement(first)) {
      need(next.length === 0, 'return 后还有未支持语句');
      const value = first.expression;
      if (!value || value.kind === ts.SyntaxKind.NullKeyword) return [nodeAt(first, { op: 'return' })];
      if (isClone(value)) return cloneCall(value, locals, arg => [nodeAt(first, { op: 'return', value: arg })]);
      return [nodeAt(first, { op: 'return', value: expression(value, locals) })];
    }
    if (ts.isExpressionStatement(first) && ts.isBinaryExpression(first.expression)) {
      const { left, operatorToken, right } = first.expression;
      need(receiver(ts, left, 'index'), '写入不是已投影的私有游标');
      const expr = expression(right, locals);
      const kind = operatorToken.kind;
      need([ts.SyntaxKind.EqualsToken, ts.SyntaxKind.PlusEqualsToken, ts.SyntaxKind.MinusEqualsToken].includes(kind),
        '游标赋值形式未支持');
      const assigned = kind === ts.SyntaxKind.EqualsToken ? expr
        : [kind === ts.SyntaxKind.PlusEqualsToken ? 'add' : 'sub', variable('index'), expr];
      return [nodeAt(first, { op: 'write', target: 'index', expr: assigned }), ...statements(next, locals)];
    }
    if (ts.isVariableStatement(first)) {
      const list = first.declarationList;
      need((list.flags & ts.NodeFlags.Const) !== 0 && list.declarations.length === 1, '只支持单一 const 局部');
      const [item] = list.declarations;
      need(ts.isIdentifier(item.name) && item.initializer && /^[A-Za-z][\w]*$/.test(item.name.text)
        && !locals.has(item.name.text) && !state.some(field => field.name === item.name.text)
        && !item.name.text.startsWith('retry_') && item.name.text !== 'cloneEmits', '局部绑定命名冲突或可能逃逸');
      const target = item.name.text;
      const expanded = new Set([...locals, target]);
      const tail = expr => [nodeAt(item, { op: 'let', target, expr }), ...statements(next, expanded)];
      if (isClone(item.initializer)) return cloneCall(item.initializer, locals, tail);
      return tail(expression(item.initializer, locals));
    }
    throw new Unsupported('未支持的语句或接收者间接访问 ' + ts.SyntaxKind[first.kind]);
  }

  function wrap(node, body) {
    return [nodeAt(node, { op: 'if', test: indexInDomain(variable('index')), then: body,
      else: [nodeAt(node, { op: 'unknown', reason: 'history-initial-index-outside-project-domain' })] })];
  }
  const operations = {};
  for (const [name, node] of Object.entries(structure.methods)) {
    need(node.parameters.length === 0 && node.body && !node.asteriskToken
      && !node.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.AsyncKeyword), '只支持同步无参历史方法');
    operations[name] = { params: [{ name: 'cloneEmits', type: 'bool' }], body: wrap(node, statements(node.body.statements)) };
  }
  for (const [name, node] of Object.entries(structure.getters)) {
    operations[name] = { body: wrap(node, [nodeAt(node.body.statements[0], { op: 'return', value: getter(name) })]) };
  }
  return { format: 'sbs.retry-ir/1', state, operations };
}

export function extract(repo) {
  const ts = compiler(repo);
  const unit = parse(ts, readGit(repo, historyFile));
  const contextUnit = parse(ts, readGit(repo, contextFile));
  const tests = parse(ts, readGit(repo, testFile));
  const structure = inspectClass(unit);
  const context = inspectContext(contextUnit);
  const control = parse(ts, afterCloneControl(unit, structure));
  const moved = inspectClass(control);
  const source = ({ source: { file, sha256, blob } }) => ({ file, sha256, ...(blob ? { blob } : {}) });
  const anchors = Object.fromEntries(Object.entries({ ...structure.fields, ...structure.getters, ...structure.methods, clone: structure.clone })
    .map(([name, node]) => [name, here(unit, node)]));
  return { ts, unit, structure, context, contextUnit, control, moved, tests,
    report: { format: 'sbs.storybook-retry-extraction/1', revision, compiler: { version: ts.version, sha256: compilerSha256 },
      sources: [source(unit), source(contextUnit), source(tests)], anchors, caller: context.report,
      ir: lower(unit, structure), control: { kind: 'synthetic-move-index-after-clone', source: source(control), ir: lower(control, moved) },
      capability: { name: 'clone', normal: 'preserves-projected-snapshot', canEmit: 'injected-fixture-flag',
        exceptional: 'propagates', mayReenter: 'unsupported', sharingOrExternalEffects: 'unsupported' } } };
}

export async function compile({ repo, revision: expected } = {}) {
  try {
    need(expected === undefined || expected === revision, 'Storybook 提交与登记不同');
    const { report } = extract(repo);
    return { ok: true, ...report };
  } catch (error) {
    return { ok: false, reason: error instanceof Unsupported ? error.message : 'Storybook AST 或工具链不可用' };
  }
}
