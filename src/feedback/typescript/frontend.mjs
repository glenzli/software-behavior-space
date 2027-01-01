import { bind } from '../../../experiments/recognition/ts/bindings.mjs';
import { loadTypeScript } from '../../../experiments/recognition/ts/index.mjs';
import { recognize } from '../../../experiments/recognition/ts/scan.mjs';
import { locate, sha256 } from '../../../experiments/recognition/judge/slices.mjs';
import { jsonDigest } from '../../transfer/challenge.mjs';

const file = 'app/src/components/studio/useIllustrationQueue.ts';
const reviewed = [
  { id: 'book0', revision: '4e02c4ba73f99f635909b29bf05b0863659f4d12', blob: '4bfd1a6b4f1413883f4f74695fd0099df407b7be',
    sha256: '29b75c634eeea5f604973b5ca2522fd9cb03b15dda09c1d7d7a3bba2c6ab9dbe', bytes: 28427 },
  { id: 'book1', revision: '20acd8960ae4be26166aeda07c6f507dee2dc8bd', blob: 'c005b076c6e1a9ef022a931ddbf4c5df8c5b4ff4',
    sha256: 'c927dcbea3af0fbe242312c239e7a3377be30ce37212cee1592588b68550638c', bytes: 41305 },
  { id: 'book2', revision: '9e3353d39418f1577248dfe74d986099ebd4e16f', blob: '9d3ec6cd19b918790cc14124407c6bd29838075d',
    sha256: 'c9d93aa7c5fb32ca10fa59034d977f6964ad77ceee0ac772d58ddc5994fa1e50', bytes: 91505 },
];
const compiler = {
  version: '6.0.3', sha256: '569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39',
};
const inputs = new Map([['job.page.id', 'pageId'], ['job.region?.id', 'regionId'], ['job.workspaceId', 'workspaceId']]);
const assumptions = [
  'One isolated closure with a stable promoting.current native Set. No other writers or replacements.',
  'Plain immutable job records and primitive string identifiers, with region either absent or a record with a string id.',
  'Native Set, Error, JSON.stringify and Promise behavior without getters, proxies or custom coercion.',
  'Localization is a pure nonthrowing stub. The promotion capability is explicit and never reenters or invokes supplied callbacks.',
  'A controlled capability can stay pending or settle. Nothing here establishes progress, external effects or application-wide isolation.',
];

function need(condition, code) {
  if (!condition) {
    const error = new Error(code);
    error.code = code;
    throw error;
  }
}

function sourceReview(bytes) {
  need(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= 100_000, 'TS_SOURCE_BYTES');
  const text = bytes.toString('utf8');
  need(Buffer.from(text, 'utf8').equals(bytes), 'TS_SOURCE_ENCODING');
  const pin = reviewed.find(row => bytes.length >= row.bytes && sha256(bytes.subarray(0, row.bytes)) === row.sha256);
  need(pin, 'TS_UNREVIEWED_SOURCE');
  const suffix = bytes.subarray(pin.bytes).toString('utf8');
  if (suffix) {
    // Plain terminal line comments only. Directives, line separators in comment text and code are outside the review.
    const lines = suffix.split(/\r?\n/);
    const comment = /^[ \t]*\/\/[ \t]+[\p{L}\p{N} .,_():-]+$/u;
    need(suffix.length <= 4096 && lines.length <= 32 && lines.some(line => comment.test(line))
      && lines.every(line => /^[ \t]*$/.test(line) || comment.test(line)), 'TS_UNREVIEWED_SUFFIX');
  }
  return { pin, text, suffixBytes: bytes.length - pin.bytes };
}

function locatePromotion(unit, slices) {
  const { ts, ast, visits, location, reactImport } = unit;
  const choose = visits.filter(node => ts.isArrowFunction(node)
    && location(node).line === slices.promote.line && location(node).column === slices.promote.column);
  need(choose.length === 1, 'TS_PROMOTE_ANCHOR');
  const arrow = choose[0];
  const registration = arrow.parent;
  const binding = registration.parent;
  need(ts.isCallExpression(registration) && registration.arguments[0] === arrow
    && reactImport(registration.expression, 'useCallback') && ts.isVariableDeclaration(binding)
    && ts.isIdentifier(binding.name) && binding.name.text === 'promote'
    && sha256(arrow.getText(ast)) === slices.promote.sha256
    && arrow.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.AsyncKeyword)
    && ts.isBlock(arrow.body) && arrow.body.statements.length === 4, 'TS_PROMOTE_ENTRY');
  return arrow;
}

function directCall(unit, statement, method) {
  return statement && unit.ts.isExpressionStatement(statement) ? unit.method(statement.expression, method) : null;
}

function checkKey(unit, promotion, declaration, site, slices) {
  const first = declaration.initializer && unit.key(declaration.initializer);
  const fields = first?.kind === 'json-tuple' ? first.entries : first ? [first] : [];
  const encoding = first?.kind === 'json-tuple' ? 'json-tuple' : 'direct';
  need(fields.length > 0 && fields.every(field => field.kind === 'path' && field.decl === promotion.parameters[0]
    && inputs.has(field.path)), 'TS_PROMOTE_KEY');
  const names = fields.map(field => inputs.get(field.path));
  need(site.encoding === encoding && site.fields?.join('|') === fields.map(field => field.path).join('|')
    && new Set(names).size === names.length
    && (encoding === 'direct' ? names.join('|') === 'pageId'
      : ['pageId|regionId', 'workspaceId|pageId|regionId'].includes(names.join('|'))), 'TS_PROMOTE_KEY_DOMAIN');
  const helper = first.helper?.name?.text ?? null;
  if (encoding === 'json-tuple') {
    need(helper && slices[helper] && sha256(first.helper.getText(unit.ast)) === slices[helper].sha256,
      'TS_PROMOTE_KEY_HELPER');
  }
  return { fields: names, encoding, helper };
}

function namedScope(unit, node, name) {
  const { ts, symbol } = unit;
  const declarations = ts.isIdentifier(node) && node.text === name && symbol(node)?.declarations;
  need(declarations?.length === 1, 'TS_PROMOTE_BINDING');
  return declarations[0];
}

function typedKeyDeclaration(unit, statement) {
  const { ts } = unit;
  need(ts.isVariableStatement(statement) && statement.declarationList.flags & ts.NodeFlags.Const
    && statement.declarationList.declarations.length === 1, 'TS_PROMOTE_KEY_DECLARATION');
  const declaration = statement.declarationList.declarations[0];
  need(ts.isIdentifier(declaration.name) && declaration.initializer, 'TS_PROMOTE_KEY_DECLARATION');
  return declaration;
}

function translation(unit, node) {
  const { ts } = unit;
  need(ts.isCallExpression(node) && !ts.isOptionalChain(node) && node.arguments.length === 1
    && ts.isStringLiteral(node.arguments[0]), 'TS_PROMOTE_TRANSLATION');
  const binding = namedScope(unit, node.expression, 't');
  need(ts.isBindingElement(binding), 'TS_PROMOTE_TRANSLATION_BINDING');
  return { binding, tag: node.arguments[0].text };
}

function workInsideTry(unit, attempt, promotion, localized) {
  const { ts } = unit;
  need(ts.isTryStatement(attempt) && !attempt.catchClause && attempt.finallyBlock
    && attempt.tryBlock.statements.length === 1 && attempt.finallyBlock.statements.length === 1, 'TS_PROMOTE_FINALLY');
  const statement = attempt.tryBlock.statements[0];
  need(ts.isExpressionStatement(statement) && ts.isAwaitExpression(statement.expression)
    && ts.isCallExpression(statement.expression.expression), 'TS_PROMOTE_AWAIT');
  const pending = statement.expression;
  const invocation = pending.expression;
  need(!ts.isOptionalChain(invocation) && invocation.arguments.length === 5, 'TS_PROMOTE_CAPABILITY');
  const capability = namedScope(unit, invocation.expression, 'promoteStudioIllustration');
  const [job, candidate, props, callback, stale] = invocation.arguments;
  const getProps = namedScope(unit, props, 'getProps');
  need(ts.isFunctionDeclaration(capability) && capability.parent === unit.ast
    && namedScope(unit, job, 'job') === promotion.parameters[0]
    && namedScope(unit, candidate, 'candidate') === promotion.parameters[1]
    && ts.isParameter(getProps) && ts.isArrowFunction(callback)
    && callback.parameters.length === 1 && !callback.modifiers?.length
    && translation(unit, stale).binding === localized.binding, 'TS_PROMOTE_CAPABILITY_ARGUMENTS');
  return { pending, capability, getProps, callback };
}

function inspect(unit, promotion, sites, slices) {
  const { ts, location, addressed } = unit;
  const [makeKey, guard, write, attempt] = promotion.body.statements;
  const declaration = typedKeyDeclaration(unit, makeKey);
  need(ts.isIfStatement(guard) && !guard.elseStatement && ts.isThrowStatement(guard.thenStatement)
    && guard.thenStatement.expression && ts.isNewExpression(guard.thenStatement.expression), 'TS_PROMOTE_GUARD');
  const error = guard.thenStatement.expression;
  need(ts.isIdentifier(error.expression) && error.expression.text === 'Error' && !unit.symbol(error.expression)
    && error.arguments?.length === 1, 'TS_PROMOTE_GUARD_THROW');
  const message = translation(unit, error.arguments[0]);
  const { pending, capability, getProps, callback } = workInsideTry(unit, attempt, promotion, message);
  const test = unit.method(guard.expression, 'has');
  const add = directCall(unit, write, 'add');
  const remove = directCall(unit, attempt.finallyBlock.statements[0], 'delete');
  need([test, add, remove].every(call => call && call.args.length === 1
    && addressed(call.args[0])?.decl === declaration && !addressed(call.args[0]).members.length), 'TS_PROMOTE_STORAGE_OPERANDS');

  const atGuard = location(test.call);
  const candidates = sites.filter(site => site.owner === 'promote');
  need(candidates.length === 1 && candidates[0].line === atGuard.line && candidates[0].column === atGuard.column,
    'TS_PROMOTE_SITE');
  const [site] = candidates;
  need(site.guard === 'absent' && site.receiver === 'same' && site.operand === 'same' && site.gap === 'clear'
    && site.testStorage?.family === 'set' && site.testStorage.mode === 'react-ref'
    && site.release === 'finally' && site.protection?.gap === 'clear' && !site.protection.statements.length
    && site.protection.finallyFirstDelete?.candidate === true
    && site.write.line === location(add.call).line && site.releaseAt.line === location(remove.call).line,
  'TS_PROMOTE_REGISTRATION');
  const { fields, encoding, helper } = checkKey(unit, promotion, declaration, site, slices);
  const anchor = node => ({ file, ...location(node) });
  return {
    fields, encoding, helper,
    at: { guard: anchor(test.call), add: anchor(add.call), await: anchor(pending), release: anchor(remove.call) },
    ops: [
      { op: test.name, onPresent: 'throw', tag: message.tag },
      { op: add.name },
      { op: 'await', capability: capability.name.text },
      { op: remove.name, phase: 'finally' },
    ],
    dependencies: {
      store: site.testStorage, key: site.keyDependencies, localization: anchor(message.binding),
      capability: anchor(capability), getProps: anchor(getProps), deferredCallback: anchor(callback),
    },
  };
}

export function qualify(bytes) {
  const { pin, text, suffixBytes } = sourceReview(bytes);
  const sourceSHA = sha256(bytes);
  let ts;
  try {
    ({ ts } = loadTypeScript());
  } catch {
    need(false, 'TS_COMPILER_UNAVAILABLE');
  }

  let located, sites, plan;
  try {
    located = locate(ts, { ...pin, file }, bytes);
    const unit = bind(ts, file, text);
    sites = recognize(unit);
    const promotion = locatePromotion(unit, located.source.slices);
    plan = inspect(unit, promotion, sites, located.source.slices);
  } catch (error) {
    if (error.code?.startsWith('TS_')) throw error;
    need(false, 'TS_FRONTEND_UNQUALIFIED');
  }
  const { fields, encoding, helper, at, ops, dependencies } = plan;
  const ir = { format: 'sbs.feedback.typescript-promote/1', sourceSHA, fields, encoding, at, ops };
  const slices = { promote: located.source.slices.promote };
  if (helper) slices[helper] = located.source.slices[helper];
  return {
    ir,
    sourceReceipt: {
      format: 'sbs.feedback.typescript-source/1', file, sourceSHA, variant: pin.id,
      origin: { ...pin }, suffixBytes, compiler: { ...compiler },
      assumptions: [...assumptions], irDigest: jsonDigest(ir), slices, dependencies,
      coverage: { membershipCalls: sites.length, admitted: 1, unhandled: sites.length - 1 },
    },
    code: located.code,
    ts,
  };
}
