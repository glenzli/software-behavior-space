import { qualify } from '../feedback/typescript/frontend.mjs';
import { bind } from '../../experiments/recognition/ts/bindings.mjs';
import { sha256 } from '../../experiments/recognition/judge/slices.mjs';
import { inspectCallers } from './callers.mjs';

function need(condition, code) {
  if (!condition) throw Object.assign(new Error(code), { code });
}

function declaration({ ts, symbol }, node) {
  const declarations = node && ts.isIdentifier(node) && symbol(node)?.declarations;
  return declarations?.length === 1 ? declarations[0] : null;
}

function property({ ts }, node, name, optional = false) {
  return node && ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.name) && node.name.text === name
    && Boolean(node.questionDotToken) === optional && ts.isOptionalChain(node) === optional ? node.expression : null;
}

function call({ ts }, node, length) {
  return node && ts.isCallExpression(node) && !ts.isOptionalChain(node) && node.arguments.length === length;
}

function plainParameter({ ts }, param, name) {
  return param && ts.isIdentifier(param.name) && param.name.text === name && !param.dotDotDotToken && !param.modifiers?.length;
}

function localConst(unit, owner, name) {
  const { ts } = unit;
  const declarations = owner.body.statements.flatMap(stmt => ts.isVariableStatement(stmt) ? [...stmt.declarationList.declarations] : []);
  const matches = declarations.filter(node => ts.isIdentifier(node.name) && node.name.text === name);
  need(matches.length === 1 && unit.constant(matches[0]), 'CLOSURE_LOCAL_BINDING');
  return matches[0];
}

function refInitializer(unit, decl) {
  const init = decl.initializer;
  need(call(unit, init, 1) && unit.reactImport(init.expression, 'useRef'), 'CLOSURE_REF_BINDING');
  return init;
}

function translation(unit, node, hook, tag) {
  const { ts } = unit;
  need(call(unit, node, 1) && !node.typeArguments?.length && ts.isStringLiteral(node.arguments[0])
    && node.arguments[0].text === tag, 'CLOSURE_TRANSLATION');
  const t = declaration(unit, node.expression);
  need(t && ts.isBindingElement(t) && ts.isIdentifier(t.name) && t.name.text === 't' && !t.propertyName
    && ts.isObjectBindingPattern(t.parent), 'CLOSURE_TRANSLATION_BINDING');
  const variable = t.parent.parent;
  const initializer = variable.initializer;
  need(ts.isVariableDeclaration(variable) && variable.parent.flags & ts.NodeFlags.Const
    && variable.parent.parent.parent === hook.body && call(unit, initializer, 0), 'CLOSURE_TRANSLATION_BINDING');
  const imported = declaration(unit, initializer.expression);
  need(imported && ts.isImportSpecifier(imported) && !imported.isTypeOnly
    && (imported.propertyName ?? imported.name).text === 'useTranslation', 'CLOSURE_TRANSLATION_BINDING');
  const clause = imported.parent.parent;
  const specifier = clause.parent.moduleSpecifier;
  need(!clause.isTypeOnly && ts.isStringLiteral(specifier) && specifier.text === 'react-i18next', 'CLOSURE_TRANSLATION_BINDING');
  return t;
}

function inspectOuter(unit, reviewed, version) {
  const { ts, ast, location } = unit;
  const promotion = reviewed.sourceReceipt.slices.promote;
  const matches = unit.visits.filter(node => ts.isArrowFunction(node) && location(node).line === promotion.line
    && location(node).column === promotion.column);
  need(matches.length === 1 && sha256(matches[0].getText(ast)) === promotion.sha256, 'CLOSURE_PROMOTE_ANCHOR');
  const entry = matches[0];
  const register = entry.parent;
  const binding = register.parent;
  need(call(unit, register, 2) && register.arguments[0] === entry && unit.reactImport(register.expression, 'useCallback')
    && unit.constant(binding) && declaration(unit, binding.name) === binding && binding.name.text === 'promote'
    && ts.isBlock(entry.body) && entry.body.statements.length === 4
    && entry.modifiers?.length === 1 && entry.modifiers[0].kind === ts.SyntaxKind.AsyncKeyword, 'CLOSURE_PROMOTE_ENTRY');
  const hookBody = binding.parent.parent.parent;
  const hook = hookBody.parent;
  need(ts.isFunctionDeclaration(hook) && hook.name?.text === 'useIllustrationQueue' && hook.parent === ast
    && hook.body === hookBody && hook.parameters[0]?.name.text === 'getProps', 'CLOSURE_HOOK_SCOPE');

  const [job, candidate, automatic, current] = entry.parameters;
  need(entry.parameters.length === (version === 'book1' ? 3 : 4) && plainParameter(unit, job, 'job')
    && plainParameter(unit, candidate, 'candidate') && plainParameter(unit, automatic, 'automatic')
    && automatic.initializer?.kind === ts.SyntaxKind.FalseKeyword && !automatic.questionToken, 'CLOSURE_PROMOTE_PARAMETERS');
  if (version === 'book2') {
    need(plainParameter(unit, current, 'isCurrent') && current.questionToken && !current.initializer
      && current.type && ts.isFunctionTypeNode(current.type) && current.type.parameters.length === 0
      && current.type.type.kind === ts.SyntaxKind.BooleanKeyword, 'CLOSURE_CURRENT_PARAMETER');
  }

  const [keyStatement, guard, write, attempt] = entry.body.statements;
  need(ts.isVariableStatement(keyStatement) && keyStatement.declarationList.declarations.length === 1, 'CLOSURE_KEY');
  const key = keyStatement.declarationList.declarations[0];
  const shape = key.initializer && unit.key(key.initializer);
  const paths = { workspaceId: 'job.workspaceId', pageId: 'job.page.id', regionId: 'job.region?.id' };
  need(unit.constant(key) && shape?.kind === 'json-tuple' && shape.entries.length === reviewed.ir.fields.length
    && shape.entries.every((value, i) => value.kind === 'path' && value.decl === job
      && value.path === paths[reviewed.ir.fields[i]]), 'CLOSURE_KEY');

  need(ts.isIfStatement(guard) && !guard.elseStatement && ts.isThrowStatement(guard.thenStatement)
    && guard.thenStatement.expression && ts.isNewExpression(guard.thenStatement.expression), 'CLOSURE_BUSY_THROW');
  const throwing = guard.thenStatement.expression;
  need(ts.isIdentifier(throwing.expression) && throwing.expression.text === 'Error' && !unit.symbol(throwing.expression)
    && throwing.arguments?.length === 1, 'CLOSURE_BUSY_THROW');
  const busyTranslate = throwing.arguments[0];
  const translator = translation(unit, busyTranslate, hook, 'studio.alreadyQueued');

  need(ts.isExpressionStatement(write) && ts.isTryStatement(attempt) && !attempt.catchClause
    && attempt.tryBlock.statements.length === 1 && attempt.finallyBlock?.statements.length === 1, 'CLOSURE_CLEANUP_SCOPE');
  const tryWork = attempt.tryBlock.statements[0];
  const finallyWork = attempt.finallyBlock.statements[0];
  need(ts.isExpressionStatement(tryWork) && ts.isAwaitExpression(tryWork.expression)
    && ts.isExpressionStatement(finallyWork), 'CLOSURE_CLEANUP_SCOPE');
  const awaited = tryWork.expression;
  const invocation = awaited.expression;
  need(call(unit, invocation, 5) && !invocation.typeArguments?.length, 'CLOSURE_CAPABILITY');
  const capability = declaration(unit, invocation.expression);
  const [sourceJob, sourceCandidate, props, callback, staleTranslate] = invocation.arguments;
  const deferred = reviewed.sourceReceipt.dependencies.deferredCallback;
  need(capability && ts.isFunctionDeclaration(capability) && capability.parent === ast
    && capability.name?.text === 'promoteStudioIllustration' && declaration(unit, sourceJob) === job
    && declaration(unit, sourceCandidate) === candidate && declaration(unit, props) === hook.parameters[0]
    && ts.isArrowFunction(callback) && !callback.modifiers?.length && !ts.isBlock(callback.body)
    && callback.parameters.length === 1 && plainParameter(unit, callback.parameters[0], 'live')
    && !callback.parameters[0].initializer && !callback.parameters[0].questionToken
    && location(callback).line === deferred.line && location(callback).column === deferred.column
    && translation(unit, staleTranslate, hook, 'studio.staleImage') === translator, 'CLOSURE_CAPABILITY_BINDINGS');

  const promoting = localConst(unit, hook, 'promoting');
  const storage = unit.fresh(refInitializer(unit, promoting).arguments[0]);
  need(storage?.kind === 'set' && storage.origin.arguments?.length === 0, 'CLOSURE_SET_BINDING');
  const storeCalls = [guard.expression, write.expression, finallyWork.expression];
  for (const [index, method] of ['has', 'add', 'delete'].entries()) {
    const node = storeCalls[index];
    need(call(unit, node, 1) && declaration(unit, node.arguments[0]) === key
      && declaration(unit, property(unit, property(unit, node.expression, method), 'current')) === promoting,
    'CLOSURE_SET_OPERANDS');
  }
  const [has, add, remove] = storeCalls;
  need([has, add, awaited, remove].every((node, i) => {
    const at = reviewed.ir.at[['guard', 'add', 'await', 'release'][i]];
    const actual = location(node);
    return at.line === actual.line && at.column === actual.column;
  }), 'CLOSURE_PROVENANCE');
  return { hook, job, automatic, current, callback,
    nodes: { key: key.initializer, has, busyTranslate, busyThrow: guard.thenStatement, add, staleTranslate,
      invoke: invocation, await: awaited, delete: remove } };
}

function invalidatedAccess(unit, node, jobs, job) {
  const { ts } = unit;
  const find = property(unit, node, 'transferInvalidated', true);
  if (!call(unit, find, 1) || find.typeArguments?.length
      || declaration(unit, property(unit, property(unit, find.expression, 'find'), 'current')) !== jobs) return false;
  const match = find.arguments[0];
  if (!ts.isArrowFunction(match) || match.modifiers?.length || match.parameters.length !== 1
      || !plainParameter(unit, match.parameters[0], 'item') || match.parameters[0].initializer
      || match.parameters[0].questionToken || !ts.isBinaryExpression(match.body)
      || match.body.operatorToken.kind !== ts.SyntaxKind.EqualsEqualsEqualsToken) return false;
  return declaration(unit, property(unit, match.body.left, 'id')) === match.parameters[0]
    && declaration(unit, property(unit, match.body.right, 'id')) === job;
}

function lowerCallback(unit, outer, version, anchor) {
  const { ts } = unit;
  const { hook, job, callback, automatic, current } = outer;
  const live = callback.parameters[0];
  const mounted = localConst(unit, hook, 'mounted');
  need(refInitializer(unit, mounted).arguments[0].kind === ts.SyntaxKind.FalseKeyword, 'CLOSURE_MOUNTED_REF');
  let liveJobs;
  if (version === 'book2') {
    liveJobs = localConst(unit, hook, 'liveJobs');
    const init = refInitializer(unit, liveJobs);
    const array = init.arguments[0];
    const type = init.typeArguments?.[0];
    need(ts.isArrayLiteralExpression(array) && !array.elements.length && init.typeArguments?.length === 1
      && type && ts.isArrayTypeNode(type) && ts.isTypeReferenceNode(type.elementType)
      && job.type && ts.isTypeReferenceNode(job.type) && declaration(unit, job.type.typeName)
      && declaration(unit, type.elementType.typeName) === declaration(unit, job.type.typeName), 'CLOSURE_LIVE_JOBS_REF');
  }

  const predicateAnchors = [];
  const inputs = [];
  function leaf(op, name) {
    inputs.push(name);
    return [op, name];
  }
  function lower(node, path = []) {
    if (ts.isParenthesizedExpression(node)) return lower(node.expression, path);
    predicateAnchors.push({ path, ...anchor(node) });
    if (ts.isBinaryExpression(node) && [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken].includes(node.operatorToken.kind)) {
      const op = node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ? 'and' : 'or';
      return [op, lower(node.left, [...path, 1]), lower(node.right, [...path, 2])];
    }
    if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.ExclamationToken) {
      return ['not', lower(node.operand, [...path, 1])];
    }
    if (declaration(unit, property(unit, node, 'current')) === mounted) return leaf('read', 'mounted');
    if (declaration(unit, node) === automatic) return leaf('read', 'automatic');
    if (declaration(unit, property(unit, node, 'enabled')) === live) return leaf('read', 'enabled');
    if (current && declaration(unit, node) === current) return leaf('read', 'hasCurrent');
    if (current && call(unit, node, 0) && !node.typeArguments?.length && declaration(unit, node.expression) === current) {
      return leaf('call', 'current');
    }
    if (liveJobs && invalidatedAccess(unit, node, liveJobs, job)) return leaf('read', 'invalidated');
    need(false, 'CLOSURE_PREDICATE_EXPRESSION');
  }

  const predicate = lower(callback.body);
  const required = ['mounted', 'automatic', 'enabled'];
  if (current) required.push('hasCurrent', 'current', 'invalidated');
  need(inputs.length === required.length && inputs.every((input, index) => input === required[index]), 'CLOSURE_PREDICATE_INPUTS');
  const bound = { job, automatic, live, mounted, current, liveJobs };
  return {
    predicate, predicateAnchors,
    bindingAnchors: Object.fromEntries(Object.entries(bound).filter(([, node]) => node).map(([key, node]) => [key, anchor(node)])),
    inputs: {
      reads: inputs.filter(name => name !== 'current'),
      calls: current ? { current: { whenPresent: true, canThrow: true } } : {},
      lookup: liveJobs ? { collection: 'liveJobs.current', compare: 'item.id === job.id', field: 'transferInvalidated',
        records: 'plain', uniqueMatch: true, missingMeansFalse: true } : null,
    },
  };
}

export function extract(bytes) {
  const reviewed = qualify(bytes);
  const { assumptions: _priorScope, ...sourceReceipt } = reviewed.sourceReceipt;
  const { variant: version, sourceSHA, file } = sourceReceipt;
  need(version === 'book1' || version === 'book2', 'CLOSURE_UNREVIEWED_VERSION');
  try {
    const unit = bind(reviewed.ts, file, bytes.toString('utf8'));
    const { ast, location } = unit;
    const anchor = node => {
      const end = ast.getLineAndCharacterOfPosition(node.getEnd());
      return { file, ...location(node), endLine: end.line + 1, endColumn: end.character + 1, sha256: sha256(node.getText(ast)) };
    };
    const outer = inspectOuter(unit, reviewed, version);
    const { nodes } = outer;
    return {
      format: 'sbs.closure-ir/1', version, sourceSHA, sourceReceipt: { ...sourceReceipt, syntaxOnly: true },
      ops: Object.keys(nodes), anchors: Object.fromEntries(Object.entries(nodes).map(([name, node]) => [name, anchor(node)])),
      ...lowerCallback(unit, outer, version, anchor), callers: inspectCallers(unit, outer.hook),
    };
  } catch (error) {
    if (error.code?.startsWith('CLOSURE_')) throw error;
    need(false, 'CLOSURE_FRONTEND');
  }
}
