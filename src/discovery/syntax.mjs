// The parser is supplied by the host. All offsets refer to unmodified sources.
export function inspect(ts, file, source) {
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  if (ast.parseDiagnostics.length) throw Error(file + ' parse error');
  const line = (n) => ast.getLineAndCharacterOfPosition(n.getStart(ast)).line + 1;
  const normalized = (n) => n.getText(ast).replace(/\s+/g, ' ').trim();
  const locals = [],
    sites = [],
    guards = [],
    functions = [],
    inserts = [],
    reads = new Map(),
    comparisons = [];
  function names(node) {
    if (ts.isIdentifier(node)) return [node.text];
    return node.elements.flatMap((e) => (e.name ? names(e.name) : []));
  }
  function walk(n) {
    if (ts.isPropertyAccessExpression(n)) {
      const path = normalized(n).replaceAll('?.', '.');
      if (/^\w+(\.\w+){1,3}$/.test(path) && !reads.has(path)) reads.set(path, line(n));
    }
    if (ts.isBinaryExpression(n) && ['<', '>', '>=', '<='].includes(n.operatorToken.getText(ast))) {
      const left = normalized(n.left),
        right = normalized(n.right);
      const m = right.match(/^([\w.]+)(?: ([-+]) (\d+))?$/);
      if (/^[\w.]+$/.test(left) && m)
        comparisons.push({
          left,
          op: n.operatorToken.getText(ast),
          right: m[1],
          offset: Number((m[2] ?? '') + (m[3] ?? '0')),
          line: line(n),
        });
    }
    if ((ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n)) && n.name && n.body) {
      const owner = n.name.text;
      const params = n.parameters.flatMap((p) => names(p.name));
      const vars = n.body.statements.flatMap((st) =>
        ts.isVariableStatement(st)
          ? st.declarationList.declarations.flatMap((d) => names(d.name).map((k) => [k, line(d)]))
          : [],
      );
      const exit = n.body.statements.at(-1);
      if (
        ts.isReturnStatement(exit) &&
        exit.expression &&
        /^(?:\(?\s*<)/.test(exit.expression.getText(ast)) &&
        /^[A-Z]/.test(owner)
      ) {
        const seen = new Set();
        for (const [name, row] of [...params.map((k) => [k, line(n)]), ...vars]) {
          if (!seen.has(name)) locals.push({ owner, name, line: row });
          seen.add(name);
        }
        inserts.push([
          exit.getStart(ast),
          '__observe(' + JSON.stringify(owner) + ',{' + [...seen].join(',') + '});',
        ]);
      }
      functions.push({
        name: owner,
        line: line(n),
        end: ast.getLineAndCharacterOfPosition(n.getEnd()).line + 1,
        text: normalized(n),
      });
    }
    if (ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) {
      const attrs = Object.fromEntries(
        n.attributes.properties
          .filter((a) => ts.isJsxAttribute(a))
          .map((a) => [normalized(a.name), a.initializer ? normalized(a.initializer) : 'true']),
      );
      const events = Object.keys(attrs).filter((k) => /^on[A-Z]|^change$|^commit$|^add$/.test(k));
      if (events.length) {
        const column = ast.getLineAndCharacterOfPosition(n.getStart(ast)).character + 1;
        const ancestors = [];
        for (let p = n.parent; p && !ts.isFunctionLike(p); p = p.parent) {
          if (ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken)
            ancestors.push(normalized(p.left));
          if (ts.isConditionalExpression(p)) ancestors.push(normalized(p.condition));
        }
        const caption = ts.isJsxOpeningElement(n)
          ? n.parent.children
              .filter((c) => ts.isJsxText(c) || ts.isJsxExpression(c))
              .map(normalized)
              .join(' ')
              .trim()
          : '';
        sites.push({
          file,
          line: line(n),
          column,
          tag: normalized(n.tagName),
          events,
          label: attrs.label ?? attrs['aria-label'] ?? caption,
          css: attrs.className ?? '',
          disabled: attrs.disabled ?? '',
          ancestors,
          handlers: events.map((e) => attrs[e]),
        });
      }
    }
    if (ts.isIfStatement(n)) guards.push({ line: line(n), expression: normalized(n.expression) });
    ts.forEachChild(n, walk);
  }
  walk(ast);
  let instrumented = source;
  for (const [pos, code] of inserts.sort((a, b) => b[0] - a[0]))
    instrumented = instrumented.slice(0, pos) + code + instrumented.slice(pos);
  return { sites, locals, guards, functions, instrumented, reads, comparisons };
}
