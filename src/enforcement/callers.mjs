import { inspectCallers } from '../closure/callers.mjs';
import { original } from '../closure/source.mjs';
import { qualify } from '../feedback/typescript/frontend.mjs';
import { sources } from '../../experiments/recognition/judge/fixtures.mjs';
import { sha256 } from '../../experiments/recognition/judge/slices.mjs';
import { bind } from '../../experiments/recognition/ts/bindings.mjs';
import { recognize } from '../../experiments/recognition/ts/scan.mjs';

const pin = sources.find(source => source.id === 'book2');

function need(condition, reason) {
  if (!condition) throw new Error(reason);
}

function unique(items, reason) {
  need(items.length === 1, reason);
  return items[0];
}

export function analyze(bytes) {
  need(Buffer.isBuffer(bytes) && sha256(bytes) === pin.sha256, 'CALLER_SOURCE_PIN_CHANGED');
  const review = qualify(bytes);
  need(review.sourceReceipt.variant === pin.id && review.sourceReceipt.sourceSHA === pin.sha256, 'CALLER_SOURCE_UNREVIEWED');
  const { ts } = review;
  const unit = bind(ts, pin.file, bytes.toString('utf8'));
  const { ast, visits, location, symbol, method, operationScope } = unit;
  const K = ts.SyntaxKind;
  const at = node => ({ ...location(node), sha256: sha256(node.getText(ast)) });
  const sameAt = (node, loc) => {
    const actual = location(node);
    return actual.line === loc.line && actual.column === loc.column;
  };
  const call = (node, arity) => node && ts.isCallExpression(node) && !ts.isOptionalChain(node)
    && (arity === undefined || node.arguments.length === arity);
  const prop = (node, name) => node && ts.isPropertyAccessExpression(node) && !ts.isOptionalChain(node)
    && node.name.text === name ? node.expression : null;
  const identifier = (node, name) => node && ts.isIdentifier(node) && node.text === name;
  const same = (node, binding) => Boolean(node && binding && ts.isIdentifier(node) && symbol(binding) && symbol(node) === symbol(binding));
  const string = (node, value) => node && ts.isStringLiteral(node) && node.text === value;
  const binary = (node, kind) => node && ts.isBinaryExpression(node) && node.operatorToken.kind === kind;
  const split = (node, kind) => binary(node, kind) ? [...split(node.left, kind), ...split(node.right, kind)] : [node];
  const expression = node => node && ts.isExpressionStatement(node) ? node.expression : null;
  const declaration = node => node && ts.isIdentifier(node) && symbol(node)?.declarations?.length === 1
    ? symbol(node).declarations[0] : null;
  const direct = (node, binding, arity) => call(node, arity) && same(node.expression, binding);
  const onRef = (operation, binding) => operation && same(prop(operation.object, 'current'), binding);
  const liesIn = (node, part) => node.pos >= part.pos && node.end <= part.end;

  const hook = unique(ast.statements.filter(node => ts.isFunctionDeclaration(node)
    && identifier(node.name, 'useIllustrationQueue') && node.body), 'CALLER_HOOK_SCOPE');
  const locals = hook.body.statements.filter(ts.isVariableStatement).flatMap(node => [...node.declarationList.declarations]);
  const local = name => unique(locals.filter(node => unit.constant(node) && identifier(node.name, name)), 'CALLER_LOCAL_BINDING');
  const callback = (binding, registered) => {
    const init = binding.initializer;
    const node = registered && call(init, 2) && unit.reactImport(init.expression, 'useCallback') ? init.arguments[0] : init;
    need(ts.isArrowFunction(node) && ts.isBlock(node.body), 'CALLER_CALLBACK_SHAPE');
    return node;
  };

  const promote = local('promote');
  const outer = callback(promote, true);
  const outerBlock = review.sourceReceipt.slices.promote;
  need(sameAt(outer, outerBlock) && at(outer).sha256 === outerBlock.sha256, 'CALLER_PROMOTE_ANCHOR');
  const promoting = local('promoting');
  const init = promoting.initializer;
  const fresh = call(init, 1) && unit.reactImport(init.expression, 'useRef') && unit.fresh(init.arguments[0]);
  need(fresh?.kind === 'set' && fresh.origin.arguments?.length === 0, 'CALLER_STORAGE_INIT');
  const jobs = local('liveJobs').name;
  const inflight = local('inflight').name;
  const update = local('updateJob');
  const replace = local('replaceJobs');
  const keyDeclaration = outer.body.statements[0].declarationList.declarations[0];
  const outerKey = unit.key(keyDeclaration.initializer);
  need(outerKey?.kind === 'json-tuple' && outerKey.helper, 'CALLER_OUTER_KEY');
  const members = outerKey.entries.map(entry => entry.members.join(''));
  function jobKey(operand, job) {
    const key = unit.key(operand);
    return key?.kind === 'json-tuple' && key.helper === outerKey.helper && key.entries.length === members.length
      && key.entries.every((entry, index) => entry.kind === 'path' && entry.decl === declaration(job)
        && entry.members.join('') === members[index]);
  }

  function owner(node) {
    for (let fn = operationScope(node); fn !== hook && fn !== ast; fn = operationScope(fn.parent)) {
      const registration = fn.parent;
      if (call(registration) && registration.arguments[0] === fn
          && unit.reactImport(registration.expression, 'useEffect')) return { name: 'useEffect', fn };
      const decl = call(registration) && registration.arguments[0] === fn
        && unit.reactImport(registration.expression, 'useCallback') ? registration.parent : registration;
      if (ts.isVariableDeclaration(decl) && ts.isIdentifier(decl.name)) return { name: decl.name.text, fn };
    }
    return { name: 'useIllustrationQueue', fn: hook };
  }

  const occurrences = visits.filter(node => node !== promoting.name && same(node, promoting.name));
  const accesses = occurrences.map(node => {
    const member = node.parent;
    const operation = method(member.parent?.parent);
    need(operation?.object === member && onRef(operation, promoting.name)
      && prop(member, 'current') === node && operation.args.length === 1
      && ['has', 'add', 'delete'].includes(operation.name), 'CALLER_STORAGE_ESCAPE_OR_DRIFT');
    const key = unit.key(operation.args[0]);
    need(key?.kind === 'json-tuple' && key.helper === outerKey.helper
      && key.entries.length === members.length && key.entries.every(entry => entry.kind === 'path'),
    'CALLER_STORAGE_KEY');
    return { node: operation.call, op: operation.name, operand: operation.args[0],
      owner: owner(operation.call).name, fields: key.entries.map(entry => entry.path) };
  });
  const reads = accesses.filter(item => item.op === 'has');
  const writes = accesses.filter(item => item.op !== 'has');
  const showAccess = item => ({ owner: item.owner, op: item.op, ...at(item.node), fields: item.fields });
  const write = (name, op) => unique(writes.filter(item => item.owner === name && item.op === op), 'CALLER_WRITE_INVENTORY');
  const outerAdd = write('promote', 'add');
  const outerDelete = write('promote', 'delete');
  const baselineAdd = write('setIllustrationBaseline', 'add');
  const baselineDelete = write('setIllustrationBaseline', 'delete');
  need(writes.length === 4, 'CALLER_UNREVIEWED_WRITER');
  const outerHas = unique(reads.filter(item => item.owner === 'promote'), 'CALLER_OUTER_READ');
  const makeTry = outer.body.statements[3];
  const outerAwait = expression(makeTry.tryBlock.statements[0]);
  need([outerHas.node, outerAdd.node, outerAwait, outerDelete.node]
    .every((node, index) => sameAt(node, review.ir.at[['guard', 'add', 'await', 'release'][index]])),
  'CALLER_OUTER_ORDER');

  const baselineHas = unique(reads.filter(item => item.owner === baselineAdd.owner), 'CALLER_BASELINE_READ');
  const baselineSite = unique(recognize(unit).filter(site => sameAt(baselineHas.node, site)), 'CALLER_BASELINE_SITE');
  need(baselineSite.write && sameAt(baselineAdd.node, baselineSite.write)
    && baselineSite.protection?.finallyFirstDelete?.candidate && sameAt(baselineDelete.node, baselineSite.protection.finallyFirstDelete.at),
  'CALLER_BASELINE_PROTECTION');
  const baselineTry = unique(visits.filter(node => ts.isTryStatement(node)
    && sameAt(node, baselineSite.protection.tryAt)), 'CALLER_BASELINE_TRY');
  const baselineAwaits = visits.filter(node => ts.isAwaitExpression(node) && liesIn(node, baselineTry.tryBlock)
    && operationScope(node) === operationScope(baselineTry)).map(at);
  need(baselineAwaits.length > 0, 'CALLER_BASELINE_AWAIT');

  function gap(statements) {
    const blocking = [];
    function visit(node) {
      if (ts.isFunctionLike(node)) return;
      if (ts.isAwaitExpression(node) || ts.isYieldExpression(node)) blocking.push({ kind: 'suspension', ...at(node) });
      if (ts.isCallExpression(node)) blocking.push({ kind: 'call', ...at(node) });
      ts.forEachChild(node, visit);
    }
    statements.forEach(visit);
    return { kind: blocking.some(item => item.kind === 'suspension') ? 'suspend' : blocking.length ? 'opaque' : 'unclassified', blockers: blocking };
  }

  function applyingAt(node, job) {
    const statement = node.parent.parent;
    need(expression(statement) === node.parent && ts.isBlock(statement.parent), 'CALLER_AWAIT_STATEMENT');
    const block = statement.parent;
    const before = ts.isTryStatement(block.parent) && block.parent.tryBlock === block && block.statements[0] === statement
      ? block.parent : statement;
    need(ts.isBlock(before.parent), 'CALLER_APPLYING_ORDER');
    const prefix = before.parent.statements.slice(0, before.parent.statements.indexOf(before));
    const apply = expression(prefix.at(-1));
    need(direct(apply, update.name, 2) && same(prop(apply.arguments[0], 'id'), job)
      && ts.isObjectLiteralExpression(apply.arguments[1]), 'CALLER_APPLYING_UPDATE');
    const status = unique(apply.arguments[1].properties.filter(entry => ts.isPropertyAssignment(entry)
      && identifier(entry.name, 'status')), 'CALLER_APPLYING_STATUS');
    need(string(status.initializer, 'applying'), 'CALLER_APPLYING_STATUS');
    return { applying: { ...at(apply), status: status.initializer.text }, prefix, before };
  }

  function priorGuard(name, job, prefix) {
    const read = unique(reads.filter(item => item.owner === name), 'CALLER_MANUAL_READ');
    const condition = unique(prefix.filter(node => ts.isIfStatement(node)
      && split(node.expression, K.BarBarToken).at(-1) === read.node), 'CALLER_MANUAL_GUARD');
    const exit = condition.thenStatement;
    need(!condition.elseStatement && ts.isReturnStatement(exit) && exit.expression?.kind === K.FalseKeyword
      && jobKey(read.operand, job), 'CALLER_MANUAL_GUARD_KEY_OR_EXIT');
    return { ...at(read.node), exitAt: at(exit), onPresent: 'return-false', fields: read.fields,
      gap: gap(prefix.slice(prefix.indexOf(condition) + 1)) };
  }

  function queueFilter(node, job, applying) {
    const read = unique(reads.filter(item => item.owner === 'useEffect'), 'CALLER_QUEUE_READ');
    const filter = operationScope(read.node);
    const find = method(filter.parent, 'find');
    const picked = find?.call.parent;
    const retained = declaration(find?.object);
    const copied = declaration(job);
    need(find?.args.length === 1 && find.args[0] === filter && ts.isArrowFunction(filter)
      && filter.parameters.length === 1 && jobKey(read.operand, filter.parameters[0].name)
      && ts.isPrefixUnaryExpression(read.node.parent) && read.node.parent.operator === K.ExclamationToken
      && split(filter.body, K.AmpersandAmpersandToken).includes(read.node.parent)
      && unit.constant(picked) && picked.initializer === find.call && unit.constant(retained)
      && same(prop(retained.initializer, 'current'), jobs) && unit.constant(copied)
      && ts.isObjectLiteralExpression(copied.initializer) && copied.initializer.properties.length === 3,
    'CALLER_QUEUE_KEY_PATH');
    const [spread, ...overrides] = copied.initializer.properties;
    need(ts.isSpreadAssignment(spread) && same(spread.expression, picked.name)
      && overrides.every((entry, i) => ts.isPropertyAssignment(entry)
        && identifier(entry.name, ['selection', 'appearance'][i])), 'CALLER_QUEUE_SPREAD');

    const branch = applying.before.parent.parent;
    need(ts.isIfStatement(branch) && branch.elseStatement === applying.before.parent && ts.isBlock(branch.parent)
      && owner(node).fn === owner(read.node).fn, 'CALLER_QUEUE_BRANCH');
    const candidate = node.arguments[1];
    const beforeReview = branch.parent.statements.slice(0, branch.parent.statements.indexOf(branch));
    const drawing = unique(beforeReview.map(expression).filter(item => binary(item, K.EqualsToken)
      && same(item.left, candidate) && ts.isAwaitExpression(item.right)), 'CALLER_QUEUE_DRAW_AWAIT');
    need(call(drawing.right.expression) && identifier(drawing.right.expression.expression, 'dispatch')
      && declaration(drawing.right.expression.expression), 'CALLER_QUEUE_DRAW_BINDING');
    const phase = expression(applying.prefix.at(-2));
    need(binary(phase, K.EqualsToken) && prop(phase.left, 'phase') && string(phase.right, 'applying'), 'CALLER_PHASE_WRITE');
    return { ...at(read.node), onPresent: 'skip-item', fields: read.fields, selectedAt: at(find.call),
      copiedAt: at(spread), interveningAwait: at(drawing.right), phaseApplying: at(phase), refreshAtPromote: true };
  }

  const inventory = inspectCallers(unit, hook);
  need(inventory.sites.length === 3 && inventory.outside.length === 0, 'CALLER_DIRECT_COVERAGE');
  const callers = inventory.sites.map(site => {
    const node = unique(visits.filter(node => direct(node, promote.name) && sameAt(node, site)), 'CALLER_AWAIT_ANCHOR');
    need(at(node).sha256 === site.sha256, 'CALLER_AWAIT_ANCHOR');
    const [job, , , current] = node.arguments;
    const applying = applyingAt(node, job);
    const context = owner(node);
    const automatic = site.automatic;
    const id = automatic ? 'automatic' : context.name;
    need(automatic ? context.name === 'useEffect' && !current
      : ['accept', 'acceptRenderedAttempt'].includes(id) && current && ts.isArrowFunction(current), 'CALLER_CLASSIFICATION');
    return { id, automatic, await: at(node.parent), applying: applying.applying,
      currentCallback: current ? { ...at(current), evidence: site.evidence } : null,
      priorGuard: automatic ? null : priorGuard(id, job, applying.prefix),
      queueFilter: automatic ? queueFilter(node, job, applying) : null };
  });
  need(new Set(callers.map(site => site.id)).size === callers.length, 'CALLER_DUPLICATE_CLASS');

  const updateFn = callback(update, true);
  const forwarding = expression(updateFn.body.statements[0]);
  need(updateFn.body.statements.length === 1 && direct(forwarding, replace.name, 1), 'CALLER_UPDATE_FORWARDING');
  const merge = method(forwarding.arguments[0], 'map');
  const mapped = merge?.args[0];
  need(onRef(merge, jobs) && merge.args.length === 1 && ts.isArrowFunction(mapped)
    && ts.isConditionalExpression(mapped.body) && ts.isObjectLiteralExpression(mapped.body.whenTrue), 'CALLER_UPDATE_MERGE');
  const [existing, patch] = mapped.body.whenTrue.properties;
  need(mapped.body.whenTrue.properties.length === 2 && ts.isSpreadAssignment(existing) && ts.isSpreadAssignment(patch)
    && same(existing.expression, mapped.parameters[0].name) && same(patch.expression, updateFn.parameters[1].name)
    && same(mapped.body.whenFalse, mapped.parameters[0].name), 'CALLER_UPDATE_PATCH');
  const replaceFn = callback(replace, true);
  const publish = unique(replaceFn.body.statements.map(expression).filter(item => binary(item, K.EqualsToken)
    && same(prop(item.left, 'current'), jobs) && same(item.right, replaceFn.parameters[0].name)), 'CALLER_JOB_REF_WRITE');

  const stop = local('stopJob');
  const stopFn = callback(stop, false);
  const cancel = local('cancelDrawing');
  const cancelFn = callback(cancel, true);
  const stopIf = stopFn.body.statements[0];
  need(stopFn.body.statements.length === 1 && ts.isIfStatement(stopIf), 'CALLER_STOP_GUARD');
  const [running, drawingJob, requestCancel] = split(stopIf.expression, K.AmpersandAmpersandToken);
  const has = method(running, 'has');
  const some = method(drawingJob, 'some');
  const id = stopFn.parameters[0].name;
  need(onRef(has, inflight) && has.args.length === 1 && same(has.args[0], id)
    && onRef(some, jobs) && some.args.length === 1 && ts.isArrowFunction(some.args[0])
    && direct(requestCancel, cancel.name, 2) && string(requestCancel.arguments[0], 'requested')
    && same(requestCancel.arguments[1], id), 'CALLER_STOP_BINDINGS');
  const [matchingId, drawing] = split(some.args[0].body, K.AmpersandAmpersandToken);
  const item = some.args[0].parameters[0].name;
  need(binary(matchingId, K.EqualsEqualsEqualsToken) && same(prop(matchingId.left, 'id'), item)
    && same(matchingId.right, id) && binary(drawing, K.EqualsEqualsEqualsToken)
    && same(prop(drawing.left, 'status'), item) && string(drawing.right, 'drawing'), 'CALLER_STOP_DRAWING_ONLY');
  const loop = unique(cancelFn.body.statements.filter(ts.isForOfStatement), 'CALLER_CANCEL_LOOP');
  const values = method(loop.expression, 'values');
  need(onRef(values, inflight) && values.args.length === 0 && ts.isVariableDeclarationList(loop.initializer)
    && loop.initializer.declarations.length === 1 && ts.isBlock(loop.statement), 'CALLER_CANCEL_LOOP_BINDING');
  const [skip, mark] = loop.statement.statements;
  const current = loop.initializer.declarations[0].name;
  need(ts.isIfStatement(skip) && ts.isContinueStatement(skip.thenStatement) && !skip.elseStatement, 'CALLER_CANCEL_SKIP');
  const phaseTest = split(skip.expression, K.BarBarToken)[0];
  const markCancelled = expression(mark);
  need(binary(phaseTest, K.ExclamationEqualsEqualsToken) && same(prop(phaseTest.left, 'phase'), current)
    && string(phaseTest.right, 'drawing') && binary(markCancelled, K.EqualsToken)
    && same(prop(markCancelled.left, 'cancelled'), current) && markCancelled.right.kind === K.TrueKeyword,
  'CALLER_CANCEL_DRAWING_ONLY');
  const nativeCancel = unique(visits.filter(node => call(node, 2) && identifier(node.expression, 'invoke')
    && string(node.arguments[0], 'storyboard_cancel') && operationScope(node) === cancelFn), 'CALLER_DRAWING_CANCEL_REQUEST');
  const hookReturn = unique(hook.body.statements.filter(ts.isReturnStatement), 'CALLER_HOOK_RETURN');
  need(hookReturn.expression && ts.isObjectLiteralExpression(hookReturn.expression), 'CALLER_HOOK_RETURN');
  const exported = unique(hookReturn.expression.properties.filter(node => ts.isShorthandPropertyAssignment(node)
    && identifier(node.name, 'stopJob')), 'CALLER_STOP_EXPORTED');

  return {
    format: 'sbs.enforcement.callers/1',
    source: { ...pin, compiler: review.sourceReceipt.compiler },
    promote: { guard: at(outerHas.node), add: at(outerAdd.node), tryAt: at(makeTry), await: at(outerAwait),
      release: at(outerDelete.node), fields: review.ir.fields, encoding: review.ir.encoding, keyHelper: at(outerKey.helper),
      capability: review.ir.ops.find(item => item.op === 'await').capability,
      deferredCallback: review.sourceReceipt.dependencies.deferredCallback,
      busy: 'throw', releaseWhen: 'protected-try-exits', settlement: 'UNKNOWN' },
    callers,
    storage: { binding: at(promoting.name), reads: reads.map(showAccess), writes: writes.map(showAccess),
      baseline: { guard: at(baselineHas.node), add: at(baselineAdd.node), beforeAdd: baselineSite.blockers,
        protection: baselineSite.protection, awaits: baselineAwaits, release: at(baselineDelete.node), guarantee: baselineSite.release } },
    controls: {
      updateJob: { binding: at(update.name), merge: at(merge.call), jobRefWrite: at(publish), queueAdmission: false },
      stopJob: { binding: at(stop.name), exposed: at(exported), inflightPresence: at(has.call),
        drawingStatus: at(drawing), callsCancelDrawing: at(requestCancel), drawingPhase: at(phaseTest),
        markCancelled: at(markCancelled), drawingCancelRequest: at(nativeCancel),
        applyingAbort: 'UNESTABLISHED' },
    },
    limits: [
      'Lexical bindings within one pinned source file. Cross-instance ordering, actual callback effects and application reachability remain unknown.',
      'Key comparison assumes stable ordinary job values, primitive identifiers and native Set and JSON behavior.',
      'Prior reads and applying updates describe their source positions. Atomic admission and native abort authority remain unknown.',
    ],
  };
}

export function capture() {
  return analyze(original(pin.id));
}

if (import.meta.main) {
  if (process.argv.length !== 2) {
    console.error('Usage: node src/enforcement/callers.mjs');
    process.exitCode = 2;
  } else {
    try {
      console.log(JSON.stringify(capture()));
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}
