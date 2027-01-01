import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isAbsolute, join, resolve } from 'node:path';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const pinnedCompiler = '569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const safeInt = Number.MAX_SAFE_INTEGER;
const gitEnv = { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1',
  GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };

class Unsupported extends Error {}
function need(value, reason) {
  if (!value) throw new Unsupported(reason);
}

function compiler(repo) {
  const override = process.env.SBS_COMPILE_TYPESCRIPT ?? process.env.SBS_PROSPECTIVE_TYPESCRIPT;
  if (override) need(isAbsolute(override), 'typescript-toolchain-path');
  const search = [repo, join(repo, 'app'), import.meta.dirname, resolve(repo, '../storybook-co-editor/app')];
  const locations = override ? [override] : search.flatMap(folder => {
    try { return [require.resolve('typescript', { paths: [folder] })]; } catch { return []; }
  });
  const path = locations.find(file => sha256(readFileSync(file)) === pinnedCompiler);
  need(path, 'typescript-toolchain-sha256');
  const ts = require(path);
  need(ts.version === '6.0.3', 'typescript-toolchain-version');
  return ts;
}

function readSource({ repo, revision, file }) {
  need(isAbsolute(repo) && /^[a-f0-9]{40}$/.test(revision), 'fixed-repository-revision-required');
  need(/^[A-Za-z0-9_.@/-]+\.ts$/.test(file) && file.split('/').every(part => part && part !== '.' && part !== '..'),
    'invalid-relative-typescript-file');
  const bytes = execFileSync('git', ['--no-replace-objects', '-C', repo, 'cat-file', 'blob', revision + ':' + file],
    { env: gitEnv, maxBuffer: 2_000_000, timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] });
  const source = bytes.toString('utf8');
  need(bytes.equals(Buffer.from(source)), 'invalid-source-utf8');
  return { source, hash: sha256(bytes) };
}

function declarationIndex(ts, ast) {
  const bindings = new Map();
  function add(name, node) {
    if (!name) return;
    if (ts.isIdentifier(name)) {
      const matches = bindings.get(name.text) ?? [];
      matches.push(node);
      bindings.set(name.text, matches);
    } else if (ts.isObjectBindingPattern(name) || ts.isArrayBindingPattern(name)) {
      for (const item of name.elements) if (ts.isBindingElement(item)) add(item.name, node);
    }
  }
  for (const statement of ast.statements) {
    if (ts.isVariableStatement(statement)) {
      for (const item of statement.declarationList.declarations) add(item.name, item);
    } else if (ts.isImportDeclaration(statement)) {
      const clause = statement.importClause;
      add(clause?.name, statement);
      const names = clause?.namedBindings;
      if (names && ts.isNamespaceImport(names)) add(names.name, statement);
      if (names && ts.isNamedImports(names)) for (const item of names.elements) add(item.name, statement);
    } else add(statement.name, statement);
  }
  return bindings;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const literals = node => ({ type: typeof node === 'boolean' ? 'bool' : typeof node === 'number' ? 'int' : 'string',
  expr: ['lit', node], values: [node], ...(typeof node === 'number' ? { min: node, max: node } : {}) });

function fieldInspection(ts, classNode, body, anchor) {
  const fields = new Map();
  const methods = new Set();
  const hidden = [];
  function field(node, source) {
    if (!node.name || !ts.isIdentifier(node.name)) return;
    fields.set(node.name.text, { name: node.name.text, kind: source, declaredAt: anchor(node).line, reads: [], writes: [] });
  }
  for (const member of classNode.members) {
    if (ts.isPropertyDeclaration(member)) field(member, 'property');
    else if (ts.isGetAccessorDeclaration(member)) field(member, 'getter');
    else if (ts.isMethodDeclaration(member) && member.name && ts.isIdentifier(member.name)) methods.add(member.name.text);
    else if (ts.isConstructorDeclaration(member)) {
      for (const param of member.parameters) if (param.modifiers?.length) field(param, 'constructor-property');
    }
  }
  function visit(node) {
    if (ts.isPropertyAccessExpression(node) && node.expression.kind === ts.SyntaxKind.ThisKeyword) {
      const name = node.name.text;
      const loc = anchor(node).line;
      const parent = node.parent;
      const assignment = ts.isBinaryExpression(parent) && parent.left === node
        && parent.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && parent.operatorToken.kind <= ts.SyntaxKind.LastAssignment;
      const increment = (ts.isPrefixUnaryExpression(parent) || ts.isPostfixUnaryExpression(parent))
        && (parent.operator === ts.SyntaxKind.PlusPlusToken || parent.operator === ts.SyntaxKind.MinusMinusToken);
      const isRead = !assignment || parent.operatorToken.kind !== ts.SyntaxKind.EqualsToken;
      const info = fields.get(name);
      if (info) {
        if (isRead) info.reads.push(loc);
        if (assignment || increment) info.writes.push(loc);
        if (info.kind === 'getter') hidden.push({ line: loc, kind: 'getter', field: name });
      } else hidden.push({ line: loc, kind: methods.has(name) ? 'receiver-method' : 'unresolved-field', field: name });
    }
    if (ts.isCallExpression(node)) hidden.push({ line: anchor(node).line, kind: 'call-can-capture-or-return-alias' });
    if (ts.isElementAccessExpression(node)) hidden.push({ line: anchor(node).line, kind: 'computed-element-access' });
    if (node.kind === ts.SyntaxKind.ThisKeyword && (!ts.isPropertyAccessExpression(node.parent) || node.parent.expression !== node)) {
      hidden.push({ line: anchor(node).line, kind: 'receiver-escape' });
    }
    ts.forEachChild(node, visit);
  }
  visit(body);
  return { fields: [...fields.values()], hidden, closedReceiver: false };
}

function build({ repo, revision, file, entry }) {
  const { source, hash } = readSource({ repo, revision, file });
  const ts = compiler(repo);
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
  need(ast.parseDiagnostics.length === 0, 'typescript-parse-error');
  const index = declarationIndex(ts, ast);
  const anchor = node => ({ file, line: ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1, sha256: hash });
  const named = name => {
    const found = index.get(name);
    need(found?.length === 1, 'unbound-or-ambiguous-declaration:' + name);
    return found[0];
  };
  const [owner, method, ...extra] = entry.split(/[.:]+/);
  need(!extra.length && /^[A-Za-z_$][\w$]*$/.test(owner) && (!method || /^[A-Za-z_$][\w$]*$/.test(method)), 'invalid-entry');
  const original = named(owner);
  if (method) {
    need(ts.isClassDeclaration(original), 'entry-is-not-class');
    const matches = original.members.filter(member => ts.isMethodDeclaration(member) && member.name?.getText(ast) === method && member.body);
    need(matches.length === 1, 'unbound-or-ambiguous-method');
    return { result: { ok: false, reason: 'receiver-alias-and-effects-not-closed', sources: [anchor(matches[0])],
      analysis: fieldInspection(ts, original, matches[0].body, anchor) } };
  }

  const consulted = new Set();
  const functions = new Set();
  const active = new Set();
  function primitive(typeNode) {
    if (!typeNode) return null;
    if (typeNode.kind === ts.SyntaxKind.NumberKeyword) return { type: 'int', min: -safeInt, max: safeInt };
    if (typeNode.kind === ts.SyntaxKind.BooleanKeyword) return { type: 'bool' };
    if (typeNode.kind === ts.SyntaxKind.StringKeyword) return { type: 'string' };
    return null;
  }
  function parameter(param) {
    need(ts.isIdentifier(param.name) && param.type && !param.initializer && !param.questionToken && !param.dotDotDotToken,
      'parameter-shape-not-closed');
    const name = param.name.text;
    need(!['__proto__', 'constructor', 'prototype'].includes(name), 'unsafe-parameter-name');
    const scalar = primitive(param.type);
    if (scalar) return { name, ...scalar };
    need(ts.isTypeReferenceNode(param.type) && !param.type.typeArguments && ts.isIdentifier(param.type.typeName), 'unsupported-parameter-type');
    const type = named(param.type.typeName.text);
    need(ts.isTypeAliasDeclaration(type) && !type.typeParameters && ts.isIndexedAccessTypeNode(type.type), 'unsupported-type-alias');
    const { objectType: indexed, indexType } = type.type;
    need(ts.isLiteralTypeNode(indexType) && ts.isStringLiteral(indexType.literal) && ts.isIndexedAccessTypeNode(indexed)
      && indexed.indexType.kind === ts.SyntaxKind.NumberKeyword && ts.isTypeQueryNode(indexed.objectType)
      && ts.isIdentifier(indexed.objectType.exprName), 'unsupported-indexed-type');
    const initializer = named(indexed.objectType.exprName.text);
    need(ts.isVariableDeclaration(initializer) && Boolean(initializer.parent.flags & ts.NodeFlags.Const)
      && initializer.initializer && ts.isAsExpression(initializer.initializer)
      && initializer.initializer.type.getText(ast) === 'const' && ts.isArrayLiteralExpression(initializer.initializer.expression),
    'literal-finite-domain-required');
    const values = initializer.initializer.expression.elements.map(element => {
      need(ts.isObjectLiteralExpression(element) && element.properties.every(ts.isPropertyAssignment), 'literal-domain-row-required');
      const field = element.properties.filter(item => item.name.getText(ast).replace(/^['"]|['"]$/g, '') === indexType.literal.text);
      need(field.length === 1 && ts.isStringLiteral(field[0].initializer), 'literal-domain-field-required');
      return field[0].initializer.text;
    });
    need(values.length > 0 && new Set(values).size === values.length, 'unique-finite-domain-required');
    consulted.add(type);
    consulted.add(initializer);
    return { name, type: 'string', values };
  }

  function numeric(op, left, right) {
    need(left.type === 'int' && right.type === 'int', 'integer-operands-required');
    const a = [left.min, left.max].map(BigInt), b = [right.min, right.max].map(BigInt);
    const extrema = a.flatMap(x => b.map(y => op === 'add' ? x + y : op === 'sub' ? x - y : x * y));
    need(extrema.every(value => value >= -BigInt(safeInt) && value <= BigInt(safeInt)), 'integer-overflow-not-ruled-out');
    return { type: 'int', min: Math.min(...extrema.map(Number)), max: Math.max(...extrema.map(Number)), expr: [op, left.expr, right.expr] };
  }

  function expression(node, env) {
    if (ts.isParenthesizedExpression(node)) return expression(node.expression, env);
    if (node.kind === ts.SyntaxKind.TrueKeyword || node.kind === ts.SyntaxKind.FalseKeyword) return literals(node.kind === ts.SyntaxKind.TrueKeyword);
    if (ts.isStringLiteral(node)) return literals(node.text);
    if (ts.isNumericLiteral(node)) {
      const value = Number(node.text);
      need(Number.isSafeInteger(value), 'integer-literal-required');
      return literals(value);
    }
    if (ts.isIdentifier(node)) {
      need(env.has(node.text), 'free-or-effectful-identifier:' + node.text);
      return env.get(node.text);
    }
    if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.ExclamationToken) {
      const value = expression(node.operand, env);
      need(value.type === 'bool', 'boolean-operand-required');
      return { type: 'bool', expr: ['not', value.expr] };
    }
    if (ts.isConditionalExpression(node)) {
      const guard = expression(node.condition, env);
      const yes = expression(node.whenTrue, env);
      const no = expression(node.whenFalse, env);
      need(guard.type === 'bool' && yes.type === no.type, 'conditional-types-not-closed');
      return { type: yes.type, expr: ['if', guard.expr, yes.expr, no.expr],
        ...(yes.type === 'int' ? { min: Math.min(yes.min, no.min), max: Math.max(yes.max, no.max) } : {}) };
    }
    if (ts.isBinaryExpression(node)) {
      const op = ({ '&&': 'and', '||': 'or', '===': 'eq', '!==': 'ne', '<': 'lt', '<=': 'le', '>': 'gt', '>=': 'ge',
        '+': 'add', '-': 'sub', '*': 'mul' })[node.operatorToken.getText(ast)];
      need(op, 'unsupported-binary-operator');
      const left = expression(node.left, env), right = expression(node.right, env);
      if (['add', 'sub', 'mul'].includes(op)) return numeric(op, left, right);
      need(left.type === right.type && (['eq', 'ne'].includes(op) || left.type === (['and', 'or'].includes(op) ? 'bool' : 'int')),
        'unsupported-binary-types');
      return { type: 'bool', expr: [op, left.expr, right.expr] };
    }
    if (ts.isCallExpression(node) && !node.questionDotToken && !node.typeArguments) {
      const args = node.arguments.map(argument => expression(argument, env));
      const callee = node.expression;
      if (ts.isPropertyAccessExpression(callee) && !callee.questionDotToken && ts.isIdentifier(callee.expression)
          && callee.expression.text === 'Number' && callee.name.text === 'isInteger') {
        need(!env.has('Number') && !index.has('Number') && args.length === 1 && args[0].type === 'int', 'integer-intrinsic-not-resolved');
        return literals(true);
      }
      need(ts.isIdentifier(callee) && !env.has(callee.text), 'external-or-indirect-call');
      return lower(named(callee.text), args).body;
    }
    throw new Unsupported('unsupported-expression:' + ts.SyntaxKind[node.kind]);
  }

  function lower(node, actual) {
    need(ts.isFunctionDeclaration(node) && node.name && node.body && !node.typeParameters && !node.asteriskToken
      && (node.modifiers ?? []).every(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword), 'ordinary-local-function-required');
    need(!active.has(node), 'recursive-call');
    const params = node.parameters.map(parameter);
    need(new Set(params.map(param => param.name)).size === params.length, 'duplicate-parameter');
    need(!actual || actual.length === params.length, 'argument-arity-mismatch');
    const env = new Map(params.map((param, i) => {
      if (!actual) return [param.name, { ...param, expr: ['var', param.name] }];
      const value = actual[i];
      need(value.type === param.type && (!param.values || value.values?.every(member => param.values.includes(member))), 'helper-argument-outside-domain');
      return [param.name, value];
    }));
    const [ret] = node.body.statements;
    need(node.body.statements.length === 1 && ts.isReturnStatement(ret) && ret.expression, 'only-single-return-body-supported');
    active.add(node);
    functions.add(node);
    consulted.add(node);
    const body = expression(ret.expression, env);
    active.delete(node);
    const declared = primitive(node.type);
    need(!node.type || declared?.type === body.type || (ts.isTypePredicateNode(node.type) && body.type === 'bool'),
      'return-type-not-represented');
    return { params, body };
  }

  const { params, body } = lower(original);
  const ir = { params, result: body.type, expr: body.expr, effects: [] };
  const sources = [...consulted].map(anchor).sort((a, b) => a.line - b.line);
  const declaration = [...functions].map(node => node.getText(ast)).join('\n');
  return { ts, declaration, result: { ok: true, ir, sources,
    analysis: { externalEffects: [], isolatedFunctions: [...functions].map(node => node.name.text),
      compileTool: { version: ts.version, sha256: pinnedCompiler }, sourceClosure: sha256(declaration), receiver: null } } };
}

export async function compile(options) {
  try { return build(options).result; }
  catch (error) {
    return { ok: false, reason: error instanceof Unsupported ? error.message : 'typescript-source-or-toolchain-unavailable' };
  }
}

function fits(parameter, value) {
  return (parameter.type === 'int' ? Number.isSafeInteger(value) && value >= parameter.min && value <= parameter.max
    : typeof value === (parameter.type === 'bool' ? 'boolean' : 'string'))
    && (!parameter.values || parameter.values.includes(value));
}

export async function run(options) {
  const { entry, work, inputs } = options;
  need(isAbsolute(work) && Array.isArray(inputs) && inputs.length <= 1000, 'isolated-batch-required');
  const { ts, declaration, result } = build(options);
  need(result.ok, result.reason);
  const { params } = result.ir;
  const calls = inputs.map(input => {
    need(input && typeof input === 'object' && same(Object.keys(input).sort(), params.map(param => param.name).sort())
      && params.every(param => fits(param, input[param.name])), 'original-input-outside-declared-domain');
    return 'exports[' + JSON.stringify(entry) + '](' + params.map(param => JSON.stringify(input[param.name])).join(',') + ')';
  });
  const { outputText, diagnostics } = ts.transpileModule(declaration, { fileName: 'slice.ts', reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } });
  need(diagnostics.length === 0 && !/\brequire\s*\(/.test(outputText), 'original-slice-not-isolated');
  const text = '"use strict"; const exports = Object.create(null);\n' + outputText + '\n[' + calls.join(',\n') + '];';
  writeFileSync(join(work, 'slice.ts'), declaration + '\n', { flag: 'wx' });
  writeFileSync(join(work, 'slice.cjs'), text, { flag: 'wx' });
  const context = vm.createContext(Object.create(null), { codeGeneration: { strings: false, wasm: false } });
  const resultValues = new vm.Script(text, { filename: 'slice.cjs' }).runInContext(context, { timeout: 500 });
  return Array.from(resultValues, value => {
    need(result.ir.result === 'int' ? Number.isSafeInteger(value) : typeof value === (result.ir.result === 'bool' ? 'boolean' : 'string'),
      'original-result-outside-common-scalar');
    return value;
  });
}
