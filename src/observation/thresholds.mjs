// Syntactic hints only. Runtime labels are not available during extraction.
export function upperBounds(ts, file, source) {
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const numbers = new Map(),
    guards = [];
  for (const node of ast.statements)
    if (ts.isVariableStatement(node) && node.declarationList.flags & ts.NodeFlags.Const)
      for (const item of node.declarationList.declarations) {
        if (ts.isIdentifier(item.name) && item.initializer && ts.isNumericLiteral(item.initializer))
          numbers.set(item.name.text, Number(item.initializer.text));
      }
  function visit(n, owner) {
    if (ts.isFunctionDeclaration(n)) owner = n.name?.text;
    if (ts.isIfStatement(n) && ts.isBinaryExpression(n.expression)) {
      const { left, right, operatorToken } = n.expression;
      const limit = ts.isNumericLiteral(right) ? Number(right.text) : numbers.get(right.getText(ast));
      if (
        Number.isInteger(limit) &&
        ts.isPropertyAccessExpression(left) &&
        left.name.text === 'length' &&
        operatorToken.kind === ts.SyntaxKind.GreaterThanEqualsToken &&
        ts.isThrowStatement(n.thenStatement)
      ) {
        guards.push({
          owner,
          limit,
          field: left.getText(ast),
          expression: n.expression.getText(ast),
          line: ast.getLineAndCharacterOfPosition(n.getStart(ast)).line + 1,
        });
      }
    }
    ts.forEachChild(n, (child) => visit(child, owner));
  }
  visit(ast, null);
  return guards;
}
