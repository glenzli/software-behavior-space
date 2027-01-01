import { bind } from './bindings.mjs';

const samePath = (a, b) => Boolean(a?.kind === 'path' && b?.kind === 'path'
  && a.decl === b.decl && a.members.join('') === b.members.join(''));

export function scan(ts, file, source) {
  return recognize(bind(ts, file, source));
}

export function recognize(unit) {
  const { ts, ast, visits, location, textAt, peel, method, key, storage, identity } = unit;
  const changedNodes = new Set(unit.modifications.map(item => item.node));

  function owner(call) {
    for (let node = call.parent; node; node = node.parent) {
      if (!ts.isFunctionLike(node)) continue;
      if (node.name && ts.isIdentifier(node.name)) return { owner: node.name.text, ownerAt: location(node.name) };
      let possible = node.parent;
      while (possible && (ts.isParenthesizedExpression(possible) || ts.isCallExpression(possible)
          && unit.reactImport(possible.expression, 'useCallback'))) {
        possible = possible.parent;
      }
      if (possible && ts.isVariableDeclaration(possible) && ts.isIdentifier(possible.name)) {
        return { owner: possible.name.text, ownerAt: location(possible.name) };
      }
    }
    return { owner: '<module>', ownerAt: null };
  }

  function effect(node, membership) {
    if (ts.isAwaitExpression(node) || ts.isYieldExpression(node)) return 'suspension';
    if (changedNodes.has(node)) return 'mutation';
    if (ts.isCallExpression(node)) {
      if (node === membership || unit.keyHelper(node, new Map(), 0)) return null;
      return 'call';
    }
    if (ts.isNewExpression(node) && (!unit.fresh(node) || node.arguments?.length)) return 'construction';
    if (ts.isTaggedTemplateExpression(node) || ts.isSpreadElement(node)
        || ts.isClassExpression(node) || ts.isClassDeclaration(node)) return 'unresolved-evaluation';
    return null;
  }

  function effects(parts, membership) {
    const evidence = [];
    const seen = new Set();
    function inspect(node) {
      if (!node || seen.has(node) || ts.isFunctionLike(node)) return;
      seen.add(node);
      const kind = effect(node, membership);
      if (kind) evidence.push({ ...location(node), kind });
      ts.forEachChild(node, inspect);
    }
    for (const part of parts) inspect(part);
    const gap = evidence.some(item => item.kind === 'suspension') ? 'suspend' : evidence.length ? 'opaque' : 'clear';
    return { gap, blockers: evidence };
  }

  function aliases(term) {
    if (!term) return [];
    return [...(term.aliases ?? []), ...(term.entries ?? []).flatMap(aliases)];
  }

  function timedAliases(term, operand, membership) {
    if (!term || term.kind === 'literal') return Boolean(term);
    const finish = operand.getStart(ast);
    const scope = unit.operationScope(operand);
    return aliases(term).every(decl => decl.end < finish && unit.operationScope(decl) === scope
      && !visits.some(node => node.pos >= decl.end && node.end <= finish
        && unit.operationScope(node) === scope && effect(node, membership)));
  }

  function termEquals(a, b) {
    if (a?.kind !== b?.kind || !a) return false;
    if (a.kind === 'path') return samePath(a, b);
    if (a.kind === 'literal') return a.value === b.value;
    return a.entries.length === b.entries.length && a.entries.every((item, i) => termEquals(item, b.entries[i]));
  }

  function operandRelation(left, right, membership, changed) {
    const a = key(left), b = key(right);
    if (a?.kind === 'literal' && b?.kind === 'literal') return a.value === b.value ? 'same' : 'different';
    if (changed) return 'unknown';
    if (samePath(identity(left), identity(right))) return 'same';
    return termEquals(a, b) && timedAliases(a, left, membership) && timedAliases(b, right, membership)
      ? 'same' : 'unknown';
  }

  function receiverRelation(left, right, changed) {
    const a = storage(left), b = storage(right);
    if (!a || !b || changed) return 'unknown';
    if (samePath(identity(left), identity(right))) return 'same';
    if (a.kind !== b.kind || a.distinct && b.distinct && a.origin !== b.origin) return 'different';
    return 'unknown';
  }

  function keyInfo(term) {
    if (!term) return { fields: null, encoding: null, keyParts: null, keyDependencies: [] };
    const parts = term.kind === 'json-tuple' ? term.entries : [term];
    const deps = [];
    function add(role, node) {
      if (node && !deps.some(item => item.role === role && item.at === node)) deps.push({ role, at: node });
    }
    for (const node of aliases(term)) add('const-snapshot', node);
    add('tuple-helper', term.helper);
    for (const part of parts) {
      if (part.kind === 'path') add('field-root', part.decl);
    }
    return {
      fields: parts.every(part => part.kind === 'path') ? parts.map(part => part.path) : null,
      encoding: term.kind === 'json-tuple' ? 'json-tuple' : 'direct',
      keyParts: parts.map(part => part.kind === 'path' ? { path: part.path } : { value: part.value }),
      keyDependencies: deps.map(({ role, at }) => ({ role, ...location(at) })),
    };
  }

  function storageInfo(info) {
    if (!info) return null;
    return {
      family: info.kind,
      mode: info.mode,
      origin: location(info.origin),
      binding: info.binding ? location(info.binding) : null,
      import: info.imported ? location(info.imported) : null,
      outer: info.outer ? location(info.outer) : null,
    };
  }

  function condition(call) {
    let node = call;
    let yes = 'present', no = 'absent';
    const suffix = [];
    while (node.parent) {
      const parent = node.parent;
      if (ts.isParenthesizedExpression(parent)) {
        node = parent;
        continue;
      }
      if (ts.isPrefixUnaryExpression(parent) && parent.operator === ts.SyntaxKind.ExclamationToken) {
        [yes, no] = [no, yes];
        node = parent;
        continue;
      }
      if (ts.isBinaryExpression(parent)) {
        const op = parent.operatorToken.kind;
        if (op === ts.SyntaxKind.AmpersandAmpersandToken) no = 'unknown';
        else if (op === ts.SyntaxKind.BarBarToken) yes = 'unknown';
        else return null;
        if (parent.left === node) suffix.push(parent.right);
        node = parent;
        continue;
      }
      if (ts.isIfStatement(parent) && parent.expression === node) return { at: parent, yes, no, suffix };
      return null;
    }
    return null;
  }

  function list(statement) {
    if (!statement) return [];
    return ts.isBlock(statement) ? [...statement.statements] : [statement];
  }

  function exit(statement) {
    const items = list(statement);
    return items.length === 1 && (ts.isReturnStatement(items[0]) || ts.isThrowStatement(items[0]));
  }

  function writer(statement) {
    const write = ts.isExpressionStatement(statement) && method(statement.expression);
    if (!write || !(write.name === 'add' && write.args.length === 1
        || write.name === 'set' && write.args.length === 2)) return null;
    return write;
  }

  function sequence(statements) {
    const prefix = [];
    for (const [index, statement] of statements.entries()) {
      const write = writer(statement);
      if (write) return { write, at: statement, following: statements.slice(index + 1), prefix };
      if (ts.isVariableStatement(statement) || ts.isExpressionStatement(statement)) prefix.push(statement);
      else if (ts.isIfStatement(statement) && !statement.elseStatement && exit(statement.thenStatement)) {
        prefix.push(statement.expression);
      } else if (!ts.isEmptyStatement(statement)) break;
    }
    return null;
  }

  function guardedWrite(gate) {
    if (!gate) return null;
    const { at, yes, no } = gate;
    const yesWrite = sequence(list(at.thenStatement)), noWrite = sequence(list(at.elseStatement));
    if (yesWrite && noWrite) return null;
    if (yesWrite) return yes === 'unknown' ? null : { ...yesWrite, guard: yes };
    if (noWrite) return no === 'unknown' ? null : { ...noWrite, guard: no };
    if (!ts.isBlock(at.parent)) return null;
    const following = [...at.parent.statements].slice(at.parent.statements.indexOf(at) + 1);
    let guard = 'unknown';
    if (exit(at.thenStatement) && !at.elseStatement) guard = no;
    else if (at.elseStatement && exit(at.elseStatement) && ts.isEmptyStatement(at.thenStatement)) guard = yes;
    if (guard === 'unknown') return null;
    const candidate = sequence(following);
    return candidate && { ...candidate, guard };
  }

  function deletion(node) {
    const removed = method(node, 'delete');
    return removed?.args.length === 1 ? removed : null;
  }

  function enclosingFinally(statement) {
    let at = statement;
    for (; at.parent && !ts.isFunctionLike(at.parent); at = at.parent) {
      if (ts.isTryStatement(at.parent) && at.parent.tryBlock === at && at.parent.finallyBlock) return at.parent;
    }
    return null;
  }

  function promiseDeletion(statement) {
    if (!statement || !ts.isExpressionStatement(statement)) return null;
    let expression = peel(statement.expression);
    if (ts.isVoidExpression(expression)) expression = peel(expression.expression);
    const final = method(expression, 'finally');
    if (!final) return null;
    let chain = method(final.object), then = false;
    while (chain && ['then', 'catch'].includes(chain.name)) {
      then ||= chain.name === 'then';
      chain = method(chain.object);
    }
    const callback = final.args.length === 1 && peel(final.args[0]);
    if (!then || !callback || !(ts.isArrowFunction(callback) || ts.isFunctionExpression(callback))
        || callback.parameters.length || callback.asteriskToken
        || callback.modifiers?.some(item => item.kind === ts.SyntaxKind.AsyncKeyword)) return { removed: null };
    let body = callback.body;
    if (ts.isBlock(body)) {
      const items = list(body);
      body = items.length === 1 && (ts.isExpressionStatement(items[0]) || ts.isReturnStatement(items[0]))
        ? items[0].expression : undefined;
    }
    return { removed: deletion(body), chain: location(final.call), held: final.object };
  }

  function hasCleanup(nodes) {
    return nodes.some(root => visits.some(node => node.pos >= root.pos && node.end <= root.end
      && ts.isCallExpression(node) && ts.isPropertyAccessExpression(peel(node.expression))
      && ['delete', 'clear', 'finally'].includes(peel(node.expression).name.text)));
  }

  function protectionFor({ write, following }, membership) {
    const next = following.findIndex(statement => ts.isTryStatement(statement) && statement.finallyBlock);
    if (next < 0) return null;
    const attempt = following[next];
    const before = following.slice(0, next);
    const evaluation = effects(before, membership);
    const control = before.filter(statement => !ts.isVariableStatement(statement) && !ts.isExpressionStatement(statement)
      && !ts.isFunctionDeclaration(statement) && !ts.isEmptyStatement(statement));
    const blockers = [...evaluation.blockers, ...control.map(statement => ({
      ...location(statement), kind: 'unresolved-control-flow',
    }))].sort((a, b) => a.line - b.line || a.column - b.column);
    const gap = control.length && evaluation.gap === 'clear' ? 'opaque' : evaluation.gap;
    const first = attempt.finallyBlock.statements[0];
    const removed = first && ts.isExpressionStatement(first) ? deletion(first.expression) : null;
    let finallyFirstDelete = null;
    if (removed) {
      const receiver = receiverRelation(write.object, removed.object, false);
      const operand = operandRelation(write.args[0], removed.args[0], membership, false);
      finallyFirstDelete = { at: location(removed.call), receiver, operand,
        candidate: receiver === 'same' && operand === 'same' };
    }
    return { writeAt: location(write.call), tryAt: location(attempt), statements: before.map(location),
      gap, blockers, finallyFirstDelete };
  }

  function releaseFor(candidate, membership, gate) {
    const { write, following, at } = candidate;
    const next = following[0];
    const ownFinally = next && ts.isTryStatement(next) && next.finallyBlock ? next : null;
    const final = ownFinally ?? enclosingFinally(at);
    const promise = promiseDeletion(next);
    let removed, release, releaseChain;
    if (final && !promise) {
      const rows = list(final.finallyBlock);
      removed = rows.length === 1 && ts.isExpressionStatement(rows[0]) ? deletion(rows[0].expression) : null;
      release = 'finally';
      releaseChain = location(final.finallyBlock);
    } else if (promise && !final) {
      removed = promise.removed;
      release = 'promise-finally';
      releaseChain = promise.chain;
    } else {
      const afterGuard = ts.isBlock(gate.parent) || ts.isSourceFile(gate.parent)
        ? [...gate.parent.statements].slice(gate.parent.statements.indexOf(gate) + 1)
        : [];
      const delayedCleanup = hasCleanup([...following, ...afterGuard].filter(statement => statement.end > at.end));
      return { release: (promise && final) || delayedCleanup ? 'unknown' : 'none', releaseAt: null };
    }
    const writeRoot = unit.addressed(write.object)?.decl;
    const keyNode = unit.addressed(write.args[0])?.decl;
    const collectionMutation = unit.modifications.some(({ node, assigned }) => node.getStart(ast) > write.call.end
      && node.end < (removed?.call.getStart(ast) ?? 0)
      && [writeRoot, keyNode].some(decl => decl && unit.target(assigned) === unit.symbol(decl.name)));
    const held = final ? [final.tryBlock, final.catchClause?.block].filter(Boolean) : [promise.held].filter(Boolean);
    const explicitEarlyDrop = held.some(root => visits.some(node => node.pos >= root.pos && node.end <= root.end
      && node.getStart(ast) > write.call.end && ts.isCallExpression(node)
      && ['delete', 'clear'].includes(method(node)?.name)
      && receiverRelation(write.object, method(node).object, false) === 'same'));
    if (!removed || explicitEarlyDrop || receiverRelation(write.object, removed.object, collectionMutation) !== 'same'
        || operandRelation(write.args[0], removed.args[0], membership, collectionMutation) !== 'same') {
      return { release: 'unknown', releaseAt: removed ? location(removed.call) : null };
    }
    return { release, releaseAt: location(removed.call), releaseChain };
  }

  function site(call, name) {
    const test = { store: textAt(name.expression), key: call.arguments.length === 1 ? textAt(call.arguments[0]) : '<unsupported arity>' };
    const where = location(call), testBinding = storage(name.expression);
    const shape = keyInfo(call.arguments.length === 1 ? key(call.arguments[0]) : null);
    const gate = !ts.isOptionalChain(call) && call.arguments.length === 1 ? condition(call) : null;
    const candidate = guardedWrite(gate);
    const base = { ...where, ...owner(call), test, ...shape, testStorage: storageInfo(testBinding) };
    if (!candidate) return { ...base, guard: 'unknown', write: null, receiver: 'unknown', operand: 'unknown',
      gap: 'opaque', release: 'unknown', releaseAt: null, blockers: [],
      reason: gate ? 'no-unique-local-write-on-a-known-branch' : 'no-supported-if-guard' };

    const { write, guard, prefix } = candidate;
    const effectInfo = effects([...gate.suffix, ...prefix, write.object, ...write.args], call);
    const changed = effectInfo.blockers.some(item => item.kind === 'mutation');
    const writeBinding = storage(write.object);
    const family = write.name === 'add' ? 'set' : 'map';
    const receiver = writeBinding?.kind === family ? receiverRelation(name.expression, write.object, changed) : 'unknown';
    const operand = operandRelation(call.arguments[0], write.args[0], call, changed);
    const cleanup = releaseFor(candidate, call, gate.at);
    const protection = protectionFor(candidate, call);
    const release = ['finally', 'promise-finally'].includes(cleanup.release)
      && (guard !== 'absent' || receiver !== 'same' || operand !== 'same' || effectInfo.gap !== 'clear')
      ? 'unknown' : cleanup.release;
    return {
      ...base, guard, write: { ...location(write.call), store: textAt(write.object), key: textAt(write.args[0]), op: write.name },
      writeStorage: storageInfo(writeBinding), writeKey: keyInfo(key(write.args[0])),
      receiver, operand, ...effectInfo, ...cleanup, release, ...(protection ? { protection } : {}),
      reason: receiver === 'different' ? 'different-native-stores'
        : operand === 'different' ? 'different-literal-operands'
          : receiver === 'unknown' || operand === 'unknown' ? 'unresolved-store-or-key-relation'
            : effectInfo.gap !== 'clear' ? 'intervening-evaluation' : null,
    };
  }

  const sites = [];
  for (const node of visits) {
    if (!ts.isCallExpression(node)) continue;
    const member = peel(node.expression);
    if (ts.isPropertyAccessExpression(member) && member.name.text === 'has') sites.push(site(node, member));
  }
  return sites.sort((a, b) => a.line - b.line || a.column - b.column);
}
