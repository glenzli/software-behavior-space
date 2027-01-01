import { extract } from '../closure/frontend.mjs';
import { loadTypeScript } from '../../experiments/recognition/ts/index.mjs';
import { bind } from '../../experiments/recognition/ts/bindings.mjs';
import { sources } from '../../experiments/recognition/judge/fixtures.mjs';
import { sha256 } from '../../experiments/recognition/judge/slices.mjs';

const command = 'storyboard_promote';
const stale = 'STALE_PROJECT_STATE';
const invalidFilename = 'CODEX_IMAGE_VARIANT_INVALID';

function need(condition, code) {
  if (!condition) throw Object.assign(new Error(code), { code });
}

function binding({ ts, symbol }, node) {
  const declarations = node && ts.isIdentifier(node) && symbol(node)?.declarations;
  return declarations?.length === 1 ? declarations[0] : null;
}

function same(unit, node, decl) {
  return Boolean(decl) && binding(unit, node) === decl;
}

function builtin({ ts, symbol }, node, name) {
  return node && ts.isIdentifier(node) && node.text === name && !(symbol(node)?.declarations?.length);
}

function literal({ ts }, node, value) {
  return node && ts.isStringLiteral(node) && node.text === value;
}

function property({ ts }, node, name) {
  return node && ts.isPropertyAccessExpression(node) && !ts.isOptionalChain(node)
    && ts.isIdentifier(node.name) && node.name.text === name ? node.expression : null;
}

function path(unit, expression, decl, ...members) {
  for (const name of members.reverse()) expression = property(unit, expression, name);
  return same(unit, expression, decl);
}

function isCall({ ts }, node, count, optional = false) {
  return node && ts.isCallExpression(node) && node.arguments.length === count
    && Boolean(node.questionDotToken) === optional && ts.isOptionalChain(node) === optional;
}

function awaited({ ts }, node) {
  return node && ts.isAwaitExpression(node) ? node.expression : null;
}

function expr({ ts }, stmt) {
  return stmt && ts.isExpressionStatement(stmt) ? stmt.expression : null;
}

function declaration({ ts }, stmt, name, flags = ts.NodeFlags.Const) {
  const list = stmt && ts.isVariableStatement(stmt) && stmt.declarationList;
  const decl = list?.declarations?.[0];
  need(list && Boolean(list.flags & flags) && list.declarations.length === 1 && decl
    && (name === null ? ts.isObjectBindingPattern(decl.name) : ts.isIdentifier(decl.name) && decl.name.text === name),
  'COMMITMENT_DECLARATION');
  return decl;
}

function fields({ ts }, pattern, ...names) {
  need(ts.isObjectBindingPattern(pattern) && pattern.elements.length === names.length
    && pattern.elements.every((element, i) => ts.isIdentifier(element.name) && element.name.text === names[i]
      && !element.propertyName && !element.initializer && !element.dotDotDotToken), 'COMMITMENT_DESTRUCTURING');
  return [...pattern.elements];
}

function parameters({ ts }, fn, names) {
  need(fn.parameters.length === names.length && fn.parameters.every((param, i) => !param.dotDotDotToken
    && !param.questionToken && !param.modifiers?.length && (names[i] === null
      ? ts.isObjectBindingPattern(param.name) : ts.isIdentifier(param.name) && param.name.text === names[i])),
  'COMMITMENT_PARAMETERS');
  return fn.parameters;
}

function binary({ ts }, node, kind) {
  return node && ts.isBinaryExpression(node) && node.operatorToken.kind === kind;
}

function negated({ ts }, node) {
  return node && ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.ExclamationToken ? node.operand : null;
}

function plainIf({ ts }, stmt) {
  return stmt && ts.isIfStatement(stmt) && !stmt.elseStatement;
}

function errorArgument(unit, stmt) {
  const { ts } = unit;
  if (stmt && ts.isBlock(stmt) && stmt.statements.length === 1) stmt = stmt.statements[0];
  const thrown = stmt && ts.isThrowStatement(stmt) && stmt.expression;
  return thrown && ts.isNewExpression(thrown) && thrown.arguments?.length === 1
    && builtin(unit, thrown.expression, 'Error') ? thrown.arguments[0] : null;
}

function imported(unit, node, name, module) {
  const { ts } = unit;
  const decl = binding(unit, node);
  if (!decl || !ts.isImportSpecifier(decl) || decl.isTypeOnly || (decl.propertyName ?? decl.name).text !== name) return false;
  const clause = decl.parent.parent;
  return !clause.isTypeOnly && literal(unit, clause.parent.moduleSpecifier, module);
}

function parseInvoke(unit, wrapped, job, candidate) {
  const { ts } = unit;
  const node = wrapped && isCall(unit, wrapped, 1) && property(unit, wrapped.expression, 'catch') || wrapped;
  need(isCall(unit, node, 2) && imported(unit, node.expression, 'invoke', '@tauri-apps/api/core')
    && literal(unit, node.arguments[0], command), 'COMMITMENT_NATIVE_INVOKE');
  const payload = node.arguments[1];
  need(ts.isObjectLiteralExpression(payload) && payload.properties.length === 2, 'COMMITMENT_NATIVE_PAYLOAD');
  const [workspace, filename] = payload.properties;
  need(ts.isPropertyAssignment(workspace) && ts.isIdentifier(workspace.name) && workspace.name.text === 'workspaceId'
    && path(unit, workspace.initializer, job, 'workspaceId') && ts.isPropertyAssignment(filename)
    && ts.isIdentifier(filename.name) && filename.name.text === 'filename' && same(unit, filename.initializer, candidate),
  'COMMITMENT_NATIVE_PAYLOAD');
  return node;
}

function filenameGuard(unit, stmt, filename, candidate) {
  need(plainIf(unit, stmt) && binary(unit, stmt.expression, unit.ts.SyntaxKind.ExclamationEqualsEqualsToken)
    && same(unit, stmt.expression.left, filename) && same(unit, stmt.expression.right, candidate)
    && literal(unit, errorArgument(unit, stmt.thenStatement), invalidFilename), 'COMMITMENT_RECEIPT_CHECK');
}

function checkedSnapshot(unit, exprNode, snapshot, mayApply, job, reader, scope) {
  const { ts } = unit;
  need(exprNode && ts.isConditionalExpression(exprNode) && exprNode.whenFalse.kind === ts.SyntaxKind.NullKeyword
    && isCall(unit, exprNode.condition, 1) && same(unit, exprNode.condition.expression, mayApply)
    && same(unit, exprNode.condition.arguments[0], snapshot) && isCall(unit, exprNode.whenTrue, job ? 2 : 1), scope);
  const args = exprNode.whenTrue.arguments;
  const target = binding(unit, exprNode.whenTrue.expression);
  need(target && ts.isFunctionDeclaration(target) && target.parent === unit.ast && target.name?.text === reader
    && (job ? same(unit, args[0], job) && same(unit, args[1], snapshot) : same(unit, args[0], snapshot)), scope);
}

function book1Preparation(unit, stmt, job, getProps, mayApply, staleMessage) {
  const { ts } = unit;
  const verify = declaration(unit, stmt, 'verify');
  const fn = verify.initializer;
  need(fn && ts.isArrowFunction(fn) && fn.parameters.length === 0 && fn.modifiers?.length === 1
    && fn.modifiers[0].kind === ts.SyntaxKind.AsyncKeyword && ts.isBlock(fn.body) && fn.body.statements.length === 8,
  'COMMITMENT_BOOK1_PREPARATION');
  const [read, checked, check, prepare, readFresh, checkedFresh, checkFresh, done] = fn.body.statements;
  const live = declaration(unit, read, 'live');
  const fresh = declaration(unit, readFresh, 'fresh');
  const context = declaration(unit, checked, 'context');
  const current = declaration(unit, checkedFresh, 'current');
  for (const decl of [live, fresh]) {
    need(isCall(unit, decl.initializer, 0) && same(unit, decl.initializer.expression, getProps), 'COMMITMENT_BOOK1_PROPS');
  }
  checkedSnapshot(unit, context.initializer, live, mayApply, job, 'matchingLiveContext', 'COMMITMENT_BOOK1_TARGET');
  checkedSnapshot(unit, current.initializer, fresh, mayApply, job, 'matchingLiveContext', 'COMMITMENT_BOOK1_TARGET');
  for (const [guard, bound] of [[check, context], [checkFresh, current]]) {
    need(plainIf(unit, guard) && same(unit, negated(unit, guard.expression), bound)
      && same(unit, errorArgument(unit, guard.thenStatement), staleMessage), 'COMMITMENT_BOOK1_TARGET');
  }
  const call = plainIf(unit, prepare) && awaited(unit, expr(unit, prepare.thenStatement));
  need(plainIf(unit, prepare) && path(unit, prepare.expression, live, 'prepareGeneration') && isCall(unit, call, 2)
    && path(unit, call.expression, live, 'prepareGeneration') && path(unit, call.arguments[0], job, 'workspaceId')
    && path(unit, call.arguments[1], context, 'lastModified'), 'COMMITMENT_BOOK1_PREPARE_CALL');
  const result = ts.isReturnStatement(done) && done.expression;
  const props = result && ts.isObjectLiteralExpression(result) ? result.properties : [];
  need(props.length === 2 && props.every((prop, i) => ts.isPropertyAssignment(prop) && ts.isIdentifier(prop.name)
    && prop.name.text === ['live', 'context'][i] && same(unit, prop.initializer, [fresh, current][i])), 'COMMITMENT_BOOK1_RETURN');
  return { verify, nodes: { prepareTarget: fn, prepareCall: call, prepareFirstCheck: check, prepareFreshCheck: checkFresh } };
}

function errorMessage(unit, node, error, stringify) {
  const { ts } = unit;
  if (node && ts.isParenthesizedExpression(node)) node = node.expression;
  if (!node || !ts.isConditionalExpression(node) || !binary(unit, node.condition, ts.SyntaxKind.InstanceOfKeyword)
      || !same(unit, node.condition.left, error) || !builtin(unit, node.condition.right, 'Error')
      || !path(unit, node.whenTrue, error, 'message')) return false;
  return stringify ? isCall(unit, node.whenFalse, 1) && builtin(unit, node.whenFalse.expression, 'String')
    && same(unit, node.whenFalse.arguments[0], error) : same(unit, node.whenFalse, error);
}

function mappedRejection(unit, wrapped, native) {
  const { ts } = unit;
  need(isCall(unit, wrapped, 1) && property(unit, wrapped.expression, 'catch') === native, 'COMMITMENT_REJECTION_CATCH');
  const fn = wrapped.arguments[0];
  need(ts.isArrowFunction(fn) && !fn.modifiers?.length && ts.isBlock(fn.body) && fn.body.statements.length === 3,
    'COMMITMENT_REJECTION_CATCH');
  const [error] = parameters(unit, fn, ['error']);
  const [readMessage, classify, propagate] = fn.body.statements;
  const message = declaration(unit, readMessage, 'message');
  need(errorMessage(unit, message.initializer, error, true) && ts.isThrowStatement(propagate)
    && same(unit, propagate.expression, error) && plainIf(unit, classify) && isCall(unit, classify.expression, 1),
  'COMMITMENT_REJECTION_CLASSIFY');
  const gate = classify.expression;
  const set = binding(unit, property(unit, gate.expression, 'has'));
  const collection = set && unit.constant(set) && unit.fresh(set.initializer);
  const values = collection?.origin.arguments?.[0];
  need(collection?.kind === 'set' && set.name.text === 'PROMOTION_ASSET_ERRORS' && set.parent.parent.parent === unit.ast
    && collection.origin.arguments.length === 1 && ts.isArrayLiteralExpression(values)
    && values.elements.length > 0 && values.elements.every(value => ts.isStringLiteral(value)), 'COMMITMENT_REJECTION_CODES');
  const entry = gate.arguments[0];
  const split = ts.isElementAccessExpression(entry) && !ts.isOptionalChain(entry) ? entry.expression : null;
  need(isCall(unit, split, 2) && path(unit, split.expression, message, 'split')
    && literal(unit, split.arguments[0], '|') && ts.isNumericLiteral(split.arguments[1]) && split.arguments[1].text === '1'
    && ts.isNumericLiteral(entry.argumentExpression) && entry.argumentExpression.text === '0', 'COMMITMENT_REJECTION_CODES');
  const thrown = ts.isThrowStatement(classify.thenStatement) && classify.thenStatement.expression;
  const errorType = thrown && ts.isNewExpression(thrown) && binding(unit, thrown.expression);
  need(errorType && ts.isClassDeclaration(errorType) && errorType.parent === unit.ast
    && errorType.name?.text === 'CandidateAssetError' && thrown.arguments?.length === 1
    && same(unit, thrown.arguments[0], message) && errorType.members.length === 0
    && errorType.heritageClauses?.length === 1 && errorType.heritageClauses[0].token === ts.SyntaxKind.ExtendsKeyword
    && errorType.heritageClauses[0].types.length === 1
    && builtin(unit, errorType.heritageClauses[0].types[0].expression, 'Error'), 'COMMITMENT_REJECTION_MAPPING');
  return { assetCodes: values.elements.map(value => value.text), nodes: { nativeRejection: fn, nativeRejectionCodes: values } };
}

function book2Target(unit, stmt, job, mayApply, staleMessage) {
  const { ts } = unit;
  const readTarget = declaration(unit, stmt, 'readTarget');
  const fn = readTarget.initializer;
  need(fn && ts.isArrowFunction(fn) && !fn.modifiers?.length && ts.isBlock(fn.body) && fn.body.statements.length === 3,
    'COMMITMENT_BOOK2_TARGET');
  const [live] = parameters(unit, fn, ['live']);
  const [read, guard, done] = fn.body.statements;
  const snapshot = declaration(unit, read, 'snapshot');
  checkedSnapshot(unit, snapshot.initializer, live, mayApply, null, 'readIllustrationSnapshot', 'COMMITMENT_BOOK2_TARGET');
  const test = plainIf(unit, guard) && guard.expression;
  const match = binary(unit, test, ts.SyntaxKind.BarBarToken) && negated(unit, test.right);
  const matching = isCall(unit, match, 2) && binding(unit, match.expression);
  need(matching && ts.isFunctionDeclaration(matching) && matching.parent === unit.ast
    && matching.name?.text === 'illustrationTargetMatches' && same(unit, negated(unit, test.left), snapshot)
    && same(unit, match.arguments[0], job) && same(unit, match.arguments[1], snapshot)
    && same(unit, errorArgument(unit, guard.thenStatement), staleMessage) && ts.isReturnStatement(done)
    && same(unit, done.expression, snapshot), 'COMMITMENT_BOOK2_TARGET');
  return readTarget;
}

function preparationRetry(unit, helper) {
  const { ts } = unit;
  const kinds = ts.SyntaxKind;
  const [getProps, readTarget, run, revision] = parameters(unit, helper, ['getProps', 'readTarget', 'run', 'revision']);
  need(literal(unit, revision.initializer, 'exact') && helper.modifiers?.some(item => item.kind === kinds.AsyncKeyword)
    && helper.body?.statements.length === 2, 'COMMITMENT_RETRY_SCOPE');
  const [previous, loop] = helper.body.statements;
  const rejected = declaration(unit, previous, 'rejectedRevision', ts.NodeFlags.Let);
  need(!rejected.initializer && ts.isForStatement(loop) && !loop.initializer && !loop.condition && !loop.incrementor
    && ts.isBlock(loop.statement) && loop.statement.statements.length === 4, 'COMMITMENT_RETRY_SCOPE');
  const [liveStmt, beforeStmt, attemptedStmt, attempt] = loop.statement.statements;
  const live = declaration(unit, liveStmt, 'live');
  const before = declaration(unit, beforeStmt, 'before');
  const attempted = declaration(unit, attemptedStmt, 'attemptedRevision', ts.NodeFlags.Let);
  const get = node => isCall(unit, node, 0) && same(unit, node.expression, getProps);
  const read = node => isCall(unit, node, 1) && same(unit, node.expression, readTarget);
  need(get(live.initializer) && read(before.initializer) && same(unit, before.initializer.arguments[0], live)
    && path(unit, attempted.initializer, before, 'context', 'lastModified') && ts.isTryStatement(attempt)
    && !attempt.finallyBlock && attempt.tryBlock.statements.length === 7 && attempt.catchClause?.block.statements.length === 3,
  'COMMITMENT_RETRY_FIRST_READ');

  const [expectedStmt, prepareStmt, currentStmt, freshStmt, exactCheck, attemptUpdate, runStmt] = attempt.tryBlock.statements;
  const expected = declaration(unit, expectedStmt, 'expected');
  const versionTest = expected.initializer;
  need(versionTest && ts.isConditionalExpression(versionTest) && binary(unit, versionTest.condition, kinds.EqualsEqualsEqualsToken)
    && same(unit, versionTest.condition.left, revision) && literal(unit, versionTest.condition.right, 'exact')
    && same(unit, versionTest.whenTrue, attempted) && builtin(unit, versionTest.whenFalse, 'undefined'), 'COMMITMENT_RETRY_REVISION');
  const prepare = awaited(unit, expr(unit, prepareStmt));
  const current = declaration(unit, currentStmt, 'current');
  const fresh = declaration(unit, freshStmt, 'fresh');
  need(isCall(unit, prepare, 2, true) && path(unit, prepare.expression, live, 'prepareGeneration')
    && path(unit, prepare.arguments[0], before, 'context', 'workspaceId') && same(unit, prepare.arguments[1], expected)
    && get(current.initializer) && read(fresh.initializer) && same(unit, fresh.initializer.arguments[0], current),
  'COMMITMENT_RETRY_PREPARE_CALL');
  const exact = plainIf(unit, exactCheck) && exactCheck.expression;
  need(binary(unit, exact, kinds.AmpersandAmpersandToken) && binary(unit, exact.left, kinds.ExclamationEqualsEqualsToken)
    && same(unit, exact.left.left, expected) && builtin(unit, exact.left.right, 'undefined')
    && binary(unit, exact.right, kinds.ExclamationEqualsEqualsToken) && same(unit, exact.right.left, expected)
    && path(unit, exact.right.right, fresh, 'context', 'lastModified')
    && literal(unit, errorArgument(unit, exactCheck.thenStatement), stale), 'COMMITMENT_RETRY_EXACT_CHECK');
  const update = expr(unit, attemptUpdate);
  const runCall = ts.isReturnStatement(runStmt) && awaited(unit, runStmt.expression);
  need(binary(unit, update, kinds.EqualsToken) && same(unit, update.left, attempted)
    && path(unit, update.right, fresh, 'context', 'lastModified') && isCall(unit, runCall, 2)
    && same(unit, runCall.expression, run) && same(unit, runCall.arguments[0], current)
    && same(unit, runCall.arguments[1], fresh), 'COMMITMENT_RETRY_RUN');

  const caught = attempt.catchClause;
  const error = caught.variableDeclaration;
  const [classify, repeated, remember] = caught.block.statements;
  const check = plainIf(unit, classify) && classify.expression;
  const rethrows = stmt => stmt && ts.isThrowStatement(stmt) && same(unit, stmt.expression, error);
  need(error && binary(unit, check, kinds.ExclamationEqualsEqualsToken) && errorMessage(unit, check.left, error, false)
    && literal(unit, check.right, stale) && rethrows(classify.thenStatement), 'COMMITMENT_RETRY_ERROR');
  const pair = plainIf(unit, repeated) && repeated.expression;
  need(binary(unit, pair, kinds.AmpersandAmpersandToken) && binary(unit, pair.left, kinds.EqualsEqualsEqualsToken)
    && same(unit, pair.left.left, rejected) && same(unit, pair.left.right, attempted)
    && binary(unit, pair.right, kinds.EqualsEqualsEqualsToken) && same(unit, pair.right.right, attempted)
    && rethrows(repeated.thenStatement), 'COMMITMENT_RETRY_REPEATED');
  const reread = property(unit, property(unit, pair.right.left, 'lastModified'), 'context');
  const record = expr(unit, remember);
  need(read(reread) && get(reread.arguments[0]) && binary(unit, record, kinds.EqualsToken)
    && same(unit, record.left, rejected) && same(unit, record.right, attempted), 'COMMITMENT_RETRY_REPEATED');
  return { retryLoop: loop, prepareCall: prepare, prepareFirstCheck: before.initializer,
    prepareFreshCheck: fresh.initializer, localRun: runCall, staleFilter: classify, repeatedStale: repeated, rememberStale: remember };
}

function baselineGuard(unit, stmt, job, manual, candidate, staleMessage) {
  const kinds = unit.ts.SyntaxKind;
  const condition = plainIf(unit, stmt) && stmt.expression;
  need(binary(unit, condition, kinds.AmpersandAmpersandToken) && binary(unit, condition.left, kinds.AmpersandAmpersandToken)
    && path(unit, condition.left.left, job, 'baseline') && binary(unit, condition.left.right, kinds.EqualsEqualsEqualsToken)
    && same(unit, condition.left.right.left, manual) && builtin(unit, condition.left.right.right, 'undefined')
    && same(unit, errorArgument(unit, stmt.thenStatement), staleMessage), 'COMMITMENT_BASELINE_GUARD');
  const gate = negated(unit, condition.right);
  need(isCall(unit, gate, 2) && imported(unit, gate.expression, 'hasPassedIllustrationBaseline', './illustrationRefinement')
    && path(unit, gate.arguments[0], job, 'autoProgress') && same(unit, gate.arguments[1], candidate), 'COMMITMENT_BASELINE_GUARD');
}

function preparedCall(unit, stmt, getProps, readTarget, helper) {
  const { ts, ast } = unit;
  const node = awaited(unit, expr(unit, stmt));
  need(isCall(unit, node, 4) && same(unit, node.arguments[0], getProps) && same(unit, node.arguments[1], readTarget)
    && literal(unit, node.arguments[3], 'latest'), 'COMMITMENT_LATEST_PREPARATION');
  const target = binding(unit, node.expression);
  need(target && (helper ? target === helper : ts.isFunctionDeclaration(target) && target.parent === ast
    && target.name?.text === 'withPreparedArtwork'), 'COMMITMENT_LATEST_BINDING');
  return { node, helper: target, run: node.arguments[2] };
}

function outputApply(unit, node, live, actions, revision, members) {
  need(isCall(unit, node, 2) && path(unit, node.expression, live, 'apply') && same(unit, node.arguments[0], actions)
    && path(unit, node.arguments[1], revision, ...members), 'COMMITMENT_LOCAL_APPLY');
}

function versionPlan(unit, fn, version) {
  const { ts } = unit;
  const [job, candidateParam, getProps, mayApply, staleMessage] = parameters(unit, fn, ['job', null, 'getProps', 'mayApply', 'staleMessage']);
  const [candidate, extra] = fields(unit, candidateParam.name, 'candidate', version === 'book1' ? 'proposedScene' : 'manualAttempt');
  const statements = fn.body.statements;
  need(statements.length === (version === 'book1' ? 8 : 15), 'COMMITMENT_FUNCTION_ORDER');
  const beforeIndex = version === 'book1' ? 1 : 2;
  const filename = declaration(unit, statements[beforeIndex + 1], 'filename');
  const wrapped = awaited(unit, filename.initializer);
  const native = parseInvoke(unit, wrapped, job, candidate);
  const receiptCheck = statements[beforeIndex + 2];
  filenameGuard(unit, receiptCheck, filename, candidate);
  const actionsAt = 5;
  const actions = declaration(unit, statements[actionsAt], 'actions');
  const actionBranch = statements.at(-2);
  need(actions.initializer && ts.isArrayLiteralExpression(actions.initializer) && actions.initializer.elements.length === 0
    && ts.isIfStatement(actionBranch) && actionBranch.elseStatement && path(unit, actionBranch.expression, job, 'region'),
  'COMMITMENT_ACTIONS');
  const common = { capability: fn, nativeInvoke: native, nativeAwait: filename.initializer, receiptCheck,
    actionArray: actions, actionBranch };

  if (version === 'book1') {
    const { verify, nodes } = book1Preparation(unit, statements[0], job, getProps, mayApply, staleMessage);
    const prePrepare = awaited(unit, expr(unit, statements[1]));
    const after = declaration(unit, statements[4], null);
    const [live, context] = fields(unit, after.name, 'live', 'context');
    const postPrepare = awaited(unit, after.initializer);
    const apply = expr(unit, statements.at(-1));
    need(wrapped === native && [prePrepare, postPrepare].every(node => isCall(unit, node, 0)
      && same(unit, node.expression, verify)), 'COMMITMENT_BOOK1_PREPARE_ORDER');
    outputApply(unit, apply, live, actions, context, ['lastModified']);
    return { nodes: { ...common, ...nodes, prePrepare, postPrepare, apply }, assetCodes: [],
      preparation: { helper: 'verify', before: 'checked-revision', after: 'checked-revision', retry: null } };
  }

  baselineGuard(unit, statements[0], job, extra, candidate, staleMessage);
  const readTarget = book2Target(unit, statements[1], job, mayApply, staleMessage);
  const pre = preparedCall(unit, statements[2], getProps, readTarget);
  const post = preparedCall(unit, statements.at(-1), getProps, readTarget, pre.helper);
  need(ts.isArrowFunction(pre.run) && !pre.run.modifiers?.length && pre.run.parameters.length === 0
    && builtin(unit, pre.run.body, 'undefined') && ts.isArrowFunction(post.run) && !post.run.modifiers?.length,
  'COMMITMENT_PREPARATION_CALLBACK');
  const [live, fresh] = parameters(unit, post.run, ['live', 'fresh']);
  outputApply(unit, post.run.body, live, actions, fresh, ['context', 'lastModified']);
  const mapped = mappedRejection(unit, wrapped, native);
  return { nodes: { ...common, ...mapped.nodes, ...preparationRetry(unit, pre.helper), baselineGuard: statements[0],
    prepareTarget: readTarget.initializer, prePrepare: pre.node, postPrepare: post.node, apply: post.run.body }, assetCodes: mapped.assetCodes,
    preparation: { helper: 'withPreparedArtwork', before: 'latest', after: 'latest', retry: {
      caughtError: stale, repeatedUnchanged: 'rethrow', scope: ['prepareGeneration', 'freshTargetChecks', 'run'],
      outside: ['initialTargetRead', 'nativeInvoke', 'filenameCheck'], repeats: ['preparation', 'apply'], eventualCompletion: 'UNKNOWN',
    } } };
}

export function extractEffect(bytes) {
  need(Buffer.isBuffer(bytes), 'COMMITMENT_SOURCE_BYTES');
  const sourceSHA = sha256(bytes);
  const pin = sources.find(row => (row.id === 'book1' || row.id === 'book2') && row.sha256 === sourceSHA);
  need(pin, 'COMMITMENT_UNREVIEWED_SOURCE');
  const version = pin.id;
  try {
    const outer = extract(bytes);
    need(outer.version === version && outer.sourceSHA === sourceSHA && outer.sourceReceipt.suffixBytes === 0,
      'COMMITMENT_SOURCE_BINDING');
    const { ts } = loadTypeScript();
    const unit = bind(ts, pin.file, bytes.toString('utf8'));
    const at = outer.sourceReceipt.dependencies.capability;
    const fn = unit.ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'promoteStudioIllustration'
      && unit.location(node).line === at.line && unit.location(node).column === at.column);
    const pending = outer.anchors.invoke;
    need(fn && fn.body && fn.modifiers?.some(part => part.kind === ts.SyntaxKind.AsyncKeyword)
      && unit.visits.some(node => ts.isCallExpression(node) && same(unit, node.expression, fn)
        && unit.location(node).line === pending.line && unit.location(node).column === pending.column), 'COMMITMENT_OUTER_CAPABILITY');
    const { nodes, assetCodes, preparation } = versionPlan(unit, fn, version);
    const { ast, location } = unit;
    const nativeSites = unit.visits.filter(node => isCall(unit, node, 2) && node.getStart(ast) >= fn.getStart(ast)
      && node.getEnd() <= fn.getEnd() && imported(unit, node.expression, 'invoke', '@tauri-apps/api/core')
      && literal(unit, node.arguments[0], command));
    need(nativeSites.length === 1 && nativeSites[0] === nodes.nativeInvoke, 'COMMITMENT_NATIVE_SITE_COUNT');
    const anchor = node => {
      const end = ast.getLineAndCharacterOfPosition(node.getEnd());
      return { file: pin.file, ...location(node), endLine: end.line + 1, endColumn: end.character + 1,
        sha256: sha256(node.getText(ast)) };
    };
    const order = ['prePrepare', 'nativeInvoke', 'receiptCheck', 'postPrepare', 'apply'];
    need(order.every((part, i) => i === 0 || nodes[order[i - 1]].getStart(ast) < nodes[part].getStart(ast)),
      'COMMITMENT_EFFECT_ORDER');
    return {
      format: 'sbs.commitment-effect/1', version, sourceSHA, sourceReceipt: outer.sourceReceipt,
      localRetry: preparation.retry ? 'stale-revision' : 'none', order,
      anchors: { outerRegister: outer.anchors.add, outerInvoke: pending, outerCleanup: outer.anchors.delete,
        ...Object.fromEntries(Object.entries(nodes).map(([name, node]) => [name, anchor(node)])) },
      preparation,
      receipt: { command, directNativeSites: nativeSites.length, filename: 'equals-candidate', mismatch: invalidFilename, assetCodes,
        rejectionMapping: assetCodes.length ? 'CandidateAssetError' : null },
      authority: 'SYNTAX_ONLY',
      assumptions: [
        'Interpreting the boundary labels requires ordinary records and primitive strings, normal method dispatch, and unmodified intrinsics.',
        'A rejection-only interpretation of the catch path requires the invocation to return a standard Promise.',
      ],
      uncovered: [
        'Native durability, on-disk readback, acknowledgement loss, and the behavior of the actual IPC transport.',
        'The effects or rollback behavior of preparation, target helpers and live.apply, including any effect before a rejection.',
        'Other callers, other writers, reentry, and whether the local retry loop terminates.',
      ],
    };
  } catch (error) {
    if (['COMMITMENT_', 'CLOSURE_', 'TS_'].some(prefix => error.code?.startsWith(prefix))) throw error;
    need(false, 'COMMITMENT_FRONTEND');
  }
}
