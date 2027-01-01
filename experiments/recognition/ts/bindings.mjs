export function bind(ts, file, text) {
  const path = '/' + file;
  const ast = ts.createSourceFile(path, text, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
  if (ast.parseDiagnostics.length) throw new Error('TypeScript 源码含语法错误');
  const program = ts.createProgram([path], {
    noResolve: true, noLib: true, noEmit: true, target: ts.ScriptTarget.ES2022,
  }, {
    getSourceFile: name => name === path ? ast : undefined,
    readFile: name => name === path ? text : undefined,
    fileExists: name => name === path,
    getDefaultLibFileName: () => '',
    getCurrentDirectory: () => '/',
    getCanonicalFileName: name => name,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => '\n',
    writeFile: () => { throw new Error('前端不产生编译文件'); },
  });
  const checker = program.getTypeChecker();
  const location = node => {
    const { line, character } = ast.getLineAndCharacterOfPosition(node.getStart(ast));
    return { line: line + 1, column: character + 1 };
  };
  const textAt = node => node.getText(ast).replace(/\s+/g, ' ');
  const symbol = node => checker.getSymbolAtLocation(node);

  function peel(node) {
    while (node && (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)
      || ts.isNonNullExpression(node) || ts.isSatisfiesExpression(node) || ts.isTypeAssertionExpression(node))) {
      node = node.expression;
    }
    return node;
  }

  function method(node, name) {
    const call = peel(node);
    if (!call || !ts.isCallExpression(call) || ts.isOptionalChain(call)) return null;
    const callee = peel(call.expression);
    if (!ts.isPropertyAccessExpression(callee) || callee.questionDotToken
        || (name && callee.name.text !== name)) return null;
    return { call, object: callee.expression, name: callee.name.text, args: call.arguments };
  }

  function target(node) {
    node = peel(node);
    if (ts.isIdentifier(node)) return symbol(node);
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) return target(node.expression);
    return undefined;
  }

  const modifications = [];
  const visits = [];
  function visit(node) {
    visits.push(node);
    if (ts.isBinaryExpression(node) && ts.isAssignmentOperator(node.operatorToken.kind)) {
      modifications.push({ node, assigned: peel(node.left) });
    } else if ((ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node))
        && [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(node.operator)) {
      modifications.push({ node, assigned: peel(node.operand) });
    } else if (ts.isDeleteExpression(node)) {
      modifications.push({ node, assigned: peel(node.expression) });
    } else if ((ts.isForInStatement(node) || ts.isForOfStatement(node))
        && !ts.isVariableDeclarationList(node.initializer)) {
      modifications.push({ node, assigned: peel(node.initializer) });
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);

  function changed(binding, site) {
    return modifications.some(({ assigned }) => {
      if (ts.isIdentifier(assigned)) return symbol(assigned) === binding;
      if (!ts.isArrayLiteralExpression(assigned) && !ts.isObjectLiteralExpression(assigned)) return false;
      return visits.some(node => ts.isIdentifier(node) && node.pos >= assigned.pos && node.end <= assigned.end
        && symbol(node) === binding);
    }) || (site && binding.declarations?.some(node => ts.isVariableDeclaration(node)
      && node.getStart(ast) > site.getStart(ast)));
  }

  function declaration(node) {
    if (!ts.isIdentifier(node)) return undefined;
    const binding = symbol(node);
    if (binding?.declarations?.length !== 1 || changed(binding, node)) return undefined;
    return binding.declarations[0];
  }

  const constant = decl => decl && ts.isVariableDeclaration(decl) && ts.isIdentifier(decl.name)
    && decl.initializer && ts.isVariableDeclarationList(decl.parent) && decl.parent.flags & ts.NodeFlags.Const;
  function global(node, name) {
    return ts.isIdentifier(node) && node.text === name && !symbol(node)
      && !modifications.some(({ assigned }) => {
        let root = assigned;
        while (ts.isPropertyAccessExpression(root) || ts.isElementAccessExpression(root)) root = peel(root.expression);
        return ts.isIdentifier(root) && root.text === name && !symbol(root);
      });
  }

  function addressed(node, env = new Map()) {
    node = peel(node);
    if (!node) return null;
    if (ts.isIdentifier(node)) {
      const decl = declaration(node);
      if (env.has(decl)) return env.get(decl);
      if (!decl || (!constant(decl) && !(ts.isParameter(decl) && ts.isIdentifier(decl.name)
        && !decl.dotDotDotToken))) return null;
      return { kind: 'path', decl, path: node.text, members: [] };
    }
    if (!ts.isPropertyAccessExpression(node) || !ts.isIdentifier(node.name)) return null;
    const base = addressed(node.expression, env);
    if (base?.kind !== 'path') return null;
    const member = (node.questionDotToken ? '?.' : '.') + node.name.text;
    return { ...base, path: base.path + member, members: [...base.members, member] };
  }

  function literal(node) {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return { kind: 'literal', value: node.text };
    if (ts.isNumericLiteral(node)) {
      const value = Number(node.text);
      if (Number.isFinite(value)) return { kind: 'literal', value };
    }
    if (node.kind === ts.SyntaxKind.TrueKeyword) return { kind: 'literal', value: true };
    if (node.kind === ts.SyntaxKind.FalseKeyword) return { kind: 'literal', value: false };
    if (node.kind === ts.SyntaxKind.NullKeyword) return { kind: 'literal', value: null };
    return null;
  }

  function keyHelper(node, env, depth) {
    const callee = peel(node.expression);
    const decl = declaration(callee);
    const fn = decl && (ts.isFunctionDeclaration(decl) ? decl : constant(decl) ? peel(decl.initializer) : null);
    if (!fn || !(ts.isFunctionDeclaration(fn) || ts.isFunctionExpression(fn) || ts.isArrowFunction(fn))
        || !fn.body || fn.asteriskToken || fn.modifiers?.some(item => item.kind === ts.SyntaxKind.AsyncKeyword)
        || fn.parameters.length !== node.arguments.length
        || fn.parameters.some(item => !ts.isIdentifier(item.name) || item.name.text === 'this'
          || item.dotDotDotToken || item.initializer || changed(symbol(item.name)))) return null;
    const body = ts.isBlock(fn.body)
      ? fn.body.statements.length === 1 && ts.isReturnStatement(fn.body.statements[0]) && fn.body.statements[0].expression
      : fn.body;
    const call = method(body, 'stringify');
    if (!call || !global(peel(call.object), 'JSON') || call.args.length !== 1) return null;
    const array = peel(call.args[0]);
    if (!ts.isArrayLiteralExpression(array) || !array.elements.length) return null;
    const args = node.arguments.map(arg => key(arg, env, depth + 1));
    if (args.some(arg => !arg || arg.kind === 'json-tuple')) return null;
    const parameters = new Map(fn.parameters.map((param, index) => [param, args[index]]));
    const entries = array.elements.map(item => {
      const element = peel(item);
      if (ts.isIdentifier(element) && parameters.has(declaration(element))) return parameters.get(declaration(element));
      const path = addressed(element, parameters);
      return literal(element) ?? (path && fn.parameters.some(param => baseOf(element) === param) ? path : null);
    });
    return entries.every(Boolean) ? { kind: 'json-tuple', entries, helper: decl } : null;
  }

  function baseOf(node) {
    while (ts.isPropertyAccessExpression(node)) node = peel(node.expression);
    return declaration(node);
  }

  function key(node, env = new Map(), depth = 0) {
    node = peel(node);
    if (!node || depth > 12) return null;
    const value = literal(node);
    if (value) return value;
    if (ts.isCallExpression(node)) return node.questionDotToken ? null : keyHelper(node, env, depth);
    const address = addressed(node, env);
    if (!address || address.kind !== 'path' || address.members.length || !constant(address.decl)) return address;
    const resolved = key(address.decl.initializer, env, depth + 1);
    return resolved && { ...resolved, aliases: [address.decl, ...(resolved.aliases ?? [])] };
  }

  function operationScope(node) {
    for (let at = node; at; at = at.parent) if (ts.isFunctionLike(at)) return at;
    return ast;
  }

  function family(node) {
    node = peel(node);
    if (!node || !ts.isIdentifier(node)) return null;
    if (global(node, 'Set')) return 'set';
    if (global(node, 'Map')) return 'map';
    return null;
  }

  function fresh(node) {
    node = peel(node);
    if (!node || !ts.isNewExpression(node)) return null;
    const kind = family(node.expression);
    return kind && { kind, origin: node, distinct: true, mode: 'native-constructor' };
  }

  function reactImport(node, exported) {
    const imported = declaration(peel(node));
    if (!imported || !ts.isImportSpecifier(imported)
        || (imported.propertyName ?? imported.name).text !== exported || imported.isTypeOnly) return null;
    const clause = imported.parent.parent;
    const specifier = clause.parent.moduleSpecifier;
    if (clause.isTypeOnly || !ts.isStringLiteral(specifier) || specifier.text !== 'react') return null;
    return imported;
  }

  function refInitialization(node) {
    node = peel(node);
    if (!node || !ts.isCallExpression(node) || ts.isOptionalChain(node) || node.arguments.length !== 1) return null;
    const imported = reactImport(node.expression, 'useRef');
    if (!imported) return null;
    const collection = fresh(node.arguments[0]);
    return collection && { ...collection, distinct: false, mode: 'react-ref', imported };
  }

  function lookupStorage(node, declaring, depth) {
    if (!ts.isBinaryExpression(node) || node.operatorToken.kind !== ts.SyntaxKind.QuestionQuestionToken) return null;
    const fallback = fresh(node.right);
    const get = method(node.left, 'get');
    const outer = get && addressed(get.object);
    if (!fallback || !outer || outer.members.length || !constant(outer.decl)) return null;
    const initial = fresh(outer.decl.initializer);
    if (initial?.kind !== 'map' || initial.origin.arguments?.length) return null;
    const outerSymbol = symbol(outer.decl.name);
    const uses = visits.filter(item => ts.isIdentifier(item) && item !== outer.decl.name && symbol(item) === outerSymbol);
    const scopesAreLocal = uses.every(item => operationScope(item) === operationScope(outer.decl));
    if (!scopesAreLocal) return null;
    for (const usage of uses) {
      const parent = usage.parent;
      if (ts.isForOfStatement(parent) && parent.expression === usage) continue;
      if (!ts.isPropertyAccessExpression(parent) || parent.expression !== usage) return null;
      const call = method(parent.parent);
      if (!call || call.call.expression !== parent) return null;
      if (call.name === 'get' && call.args.length === 1) continue;
      if (call.name === 'set' && call.args.length === 2) {
        const value = addressed(call.args[1]);
        if (value?.decl === declaring && !value.members.length) continue;
        if (storage(call.args[1], depth + 1)?.kind === fallback.kind) continue;
      }
      return null;
    }
    return { ...fallback, distinct: false, mode: 'local-map-get-or-fresh', outer: outer.decl };
  }

  function replacedMember(decl, property) {
    return modifications.some(({ assigned }) => {
      let root = assigned;
      let member;
      while (ts.isPropertyAccessExpression(root) || ts.isElementAccessExpression(root)) {
        member = ts.isPropertyAccessExpression(root) ? root.name.text : null;
        root = peel(root.expression);
      }
      return (member === property || member === null) && identity(root)?.decl === decl;
    });
  }

  function storage(node, depth = 0) {
    if (depth > 8) return null;
    const construction = fresh(node);
    if (construction) return construction;
    const address = addressed(node);
    if (!address || !constant(address.decl)) return null;
    const init = peel(address.decl.initializer);
    if (!address.members.length) {
      const origin = storage(init, depth + 1) ?? lookupStorage(init, address.decl, depth);
      return origin && { ...origin, binding: address.decl };
    }
    if (address.members.length !== 1 || address.members[0].startsWith('?')) return null;
    const property = address.members[0].slice(1);
    if (replacedMember(address.decl, property)) return null;
    if (property === 'current') {
      const ref = refInitialization(init);
      if (ref) return { ...ref, binding: address.decl };
    }
    if (!ts.isObjectLiteralExpression(init)
        || init.properties.some(item => !ts.isPropertyAssignment(item) || !ts.isIdentifier(item.name))) return null;
    const matching = init.properties.filter(item => item.name.text === property);
    if (matching.length !== 1) return null;
    const member = fresh(matching[0].initializer);
    return member && { ...member, mode: 'fresh-object-member', binding: address.decl };
  }

  function identity(node) {
    let address = addressed(node);
    if (!address) return null;
    for (let depth = 0; depth < 12 && !address.members.length && constant(address.decl); depth++) {
      const init = addressed(address.decl.initializer);
      if (!init || init.members.length) break;
      address = init;
    }
    return address;
  }

  return { ts, ast, visits, location, textAt, peel, method, addressed, identity, constant, key, keyHelper, storage,
    target, symbol, operationScope, modifications, reactImport, fresh };
}
