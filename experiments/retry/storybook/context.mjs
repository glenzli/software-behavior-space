import { at, here, identifier, need, property } from './source.mjs';

function bindings(ts, statements) {
  return statements.flatMap(statement => ts.isVariableStatement(statement) ? [...statement.declarationList.declarations] : []);
}

function bound(ts, statements, name) {
  const candidates = bindings(ts, statements).filter(item => identifier(ts, item.name, name));
  need(candidates.length === 1, '找不到唯一的局部绑定 ' + name);
  return candidates[0].initializer;
}

export function inspectContext(unit) {
  const { ts, ast } = unit;
  const imports = ast.statements.filter(ts.isImportDeclaration);
  const importNames = item => {
    const named = item.importClause?.namedBindings;
    return [item.importClause?.name?.text, ...(!named ? [] : ts.isNamespaceImport(named) ? [named.name.text]
      : named.elements.map(binding => binding.name.text))];
  };
  need(imports.some(item => item.moduleSpecifier.text === './project/history' && importNames(item).includes('ProjectHistory')),
    'ProjectHistory 导入绑定未确认');
  const provider = bound(ts, ast.statements, 'ProjectProvider');
  need(provider && ts.isArrowFunction(provider) && ts.isBlock(provider.body), 'ProjectProvider 形状变了');
  const ref = bound(ts, provider.body.statements, 'history');
  need(ref && ts.isCallExpression(ref) && identifier(ts, ref.expression, 'useRef') && ref.arguments.length === 1,
    'history 不再是单一引用');
  const instance = ref.arguments[0];
  need(ts.isNewExpression(instance) && identifier(ts, instance.expression, 'ProjectHistory') && instance.arguments?.length === 3,
    'ProjectHistory 构造位置未确认');
  const [clone, maximum, equivalence] = instance.arguments;
  need(ts.isArrowFunction(clone) && clone.parameters.length === 1 && ts.isIdentifier(clone.parameters[0].name)
    && ts.isCallExpression(clone.body) && identifier(ts, clone.body.expression, 'structuredClone') && clone.body.arguments.length === 1
    && identifier(ts, clone.body.arguments[0], clone.parameters[0].name.text), '不是直接 structuredClone 闭包');
  need(ts.isNumericLiteral(maximum) && identifier(ts, equivalence, 'sameProjectContent'), '实际容量或等价函数形状未确认');
  need(!imports.some(item => importNames(item).includes('structuredClone'))
    && ![...bindings(ts, ast.statements), ...bindings(ts, provider.body.statements)].some(item => identifier(ts, item.name, 'structuredClone')),
  'structuredClone 被局部绑定覆盖');

  const callback = bound(ts, provider.body.statements, 'stepHistory');
  need(callback && ts.isCallExpression(callback) && identifier(ts, callback.expression, 'useCallback'), 'stepHistory 注册点未确认');
  const [outer] = callback.arguments;
  need(outer && ts.isArrowFunction(outer) && ts.isBlock(outer.body) && outer.parameters.length === 1
    && identifier(ts, outer.parameters[0].name, 'direction'), 'stepHistory 的动作参数未确认');
  const step = bound(ts, outer.body.statements, 'step');
  need(step && ts.isArrowFunction(step) && ts.isBlock(step.body) && step.parameters.length === 0, '直接 step 闭包形状未确认');
  const snapshot = bound(ts, step.body.statements, 'snapshot');
  const dispatch = snapshot?.expression;
  need(snapshot && ts.isCallExpression(snapshot) && !snapshot.questionDotToken && snapshot.arguments.length === 0
    && dispatch && ts.isElementAccessExpression(dispatch) && identifier(ts, dispatch.argumentExpression, 'direction')
    && property(ts, dispatch.expression, 'current') && identifier(ts, dispatch.expression.expression, 'history'),
  'step 的历史调用点未确认');
  const writes = step.body.statements.flatMap(statement => {
    if (!ts.isExpressionStatement(statement)) return [];
    const expr = statement.expression;
    if (ts.isBinaryExpression(expr) && property(ts, expr.left, 'state') && identifier(ts, expr.left.expression, 'project')) {
      return [{ name: 'project.state', ...here(unit, statement) }];
    }
    if (ts.isCallExpression(expr) && ts.isIdentifier(expr.expression)) return [{ name: expr.expression.text, ...here(unit, statement) }];
    return [];
  });
  need(writes.map(row => row.name).join(',') === 'project.state,setProjectState,setIsDirty,refreshHistoryAvailability,dispatchExternalProjectUpdate'
    && writes.every(row => row.line > at(unit, snapshot).line), '发布边界的写入顺序未确认');
  return { step: step.getText(ast), clone: clone.getText(ast), report: { constructor: here(unit, instance),
    clone: { capability: 'structuredClone', ...here(unit, clone) }, maxEntries: Number(maximum.text), equivalence: equivalence.text,
    step: here(unit, step), consumesSnapshot: here(unit, snapshot), writes, asynchronousScheduling: 'unmodeled-transfer-queue' } };
}
