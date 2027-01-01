import { createHash } from 'node:crypto';

export const dialect = 'ts-closed-subset/1';
export const sha256 = value => createHash('sha256').update(value).digest('hex');

const unsafeKeys = new Set(['__proto__', 'prototype', 'constructor', ...Object.getOwnPropertyNames(Object.prototype)]);
const builtinNames = new Set(['Math', 'Number', 'String', 'Boolean', 'parseInt', 'parseFloat', 'undefined']);
const math = ['abs', 'ceil', 'floor', 'round', 'trunc', 'min', 'max', 'sign', 'sqrt', 'pow', 'log', 'exp', 'imul', 'clz32'];
const number = ['isFinite', 'isNaN', 'isInteger', 'isSafeInteger'];
const string = ['fromCharCode', 'fromCodePoint'];
export const staticMethods = { Math: math, Number: number, String: string };
export const instanceMethods = {
  string: ['includes', 'startsWith', 'endsWith', 'indexOf', 'lastIndexOf', 'slice', 'substring', 'charAt',
    'charCodeAt', 'codePointAt', 'trim', 'trimStart', 'trimEnd', 'toLowerCase', 'toUpperCase', 'replace', 'split', 'concat'],
  array: ['includes', 'indexOf', 'slice', 'join'],
};
const methods = new Set(Object.values(instanceMethods).flat());
const globalCalls = new Set(['String', 'Number', 'Boolean', 'parseInt', 'parseFloat']);
const binaryOps = new Set(['===', '!==', '==', '!=', '<', '<=', '>', '>=', '&&', '||', '??', '+', '-', '*', '/', '%',
  '**', '|', '&', '^', '<<', '>>', '>>>']);
const unaryOps = new Set(['!', '+', '-', '~']);
const comparisons = new Set(['===', '!==', '==', '!=', '<', '<=', '>', '>=']);
const inputType = { string: 'string', number: 'number', boolean: 'boolean', undefined: 'undefined', null: 'null' };

export class OutsideSubset extends Error {
  constructor(reason, effect = 'unknown') {
    super(reason);
    this.effect = effect;
  }
}

function refused(reason, effect) {
  throw new OutsideSubset(reason, effect);
}

export function discover(ts, file, text) {
  const ast = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const bindings = new Map();
  const candidates = [];
  function add(name, candidate) {
    if (bindings.has(name)) {
      bindings.set(name, { kind: 'ambiguous' });
      return;
    }
    bindings.set(name, candidate);
    if (candidate.kind === 'function') candidates.push(name);
  }
  function collectPattern(name) {
    if (ts.isIdentifier(name)) add(name.text, { kind: 'unmodeled-declaration' });
    else for (const element of name.elements) if (ts.isBindingElement(element)) collectPattern(element.name);
  }
  for (const statement of ast.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name) {
      add(statement.name.text, { kind: 'function', node: statement, statement, exported: exported(ts, statement) });
    }
    if (ts.isVariableStatement(statement)) {
      const constant = Boolean(statement.declarationList.flags & ts.NodeFlags.Const);
      for (const node of statement.declarationList.declarations) {
        if (!ts.isIdentifier(node.name)) {
          collectPattern(node.name);
          continue;
        }
        const fn = node.initializer && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer));
        // Mutable and destructured top-level declarations never enter an isolated closure.
        const declared = statement.modifiers?.some(item => item.kind === ts.SyntaxKind.DeclareKeyword);
        const kind = declared ? 'unmodeled-declaration' : fn ? 'function' : constant ? 'constant' : 'mutable';
        add(node.name.text, { kind, node: fn ? node.initializer : node, statement, declaration: node,
          constant, exported: exported(ts, statement) });
      }
    }
    if (ts.isImportDeclaration(statement) && statement.importClause && !statement.importClause.isTypeOnly) {
      const clause = statement.importClause;
      if (clause.name) add(clause.name.text, { kind: 'import' });
      if (clause.namedBindings && ts.isNamespaceImport(clause.namedBindings)) add(clause.namedBindings.name.text, { kind: 'import' });
      if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
        for (const item of clause.namedBindings.elements) if (!item.isTypeOnly) add(item.name.text, { kind: 'import' });
      }
    }
    if ((ts.isClassDeclaration(statement) || ts.isEnumDeclaration(statement) || ts.isModuleDeclaration(statement)
        || ts.isImportEqualsDeclaration(statement)) && statement.name && ts.isIdentifier(statement.name)) {
      add(statement.name.text, { kind: 'unmodeled-declaration' });
    }
  }
  return { ast, text, file, bindings, candidates, source: sha256(text) };
}

function exported(ts, node) {
  return Boolean(node.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword));
}

function location(unit, node) {
  return unit.ast.getLineAndCharacterOfPosition(node.getStart(unit.ast)).line + 1;
}

export function candidateSummary(unit, name) {
  const binding = unit.bindings.get(name);
  const node = binding?.node;
  return { name, line: node ? location(unit, node) : 1, exported: binding?.exported ?? false,
    signature: node?.parameters?.map(parameter => parameter.type?.getText(unit.ast) ?? null) ?? [] };
}

function literalKey(ts, node) {
  if (ts.isIdentifier(node) || ts.isStringLiteral(node) || ts.isNumericLiteral(node)) {
    if (!unsafeKeys.has(node.text)) return node.text;
  }
  return refused('computed or sensitive property name');
}

function regexp(node) {
  const raw = node.text;
  const slash = raw.lastIndexOf('/');
  const pattern = raw.slice(1, slash);
  const flags = raw.slice(slash + 1);
  if (pattern.length > 52 || !/^[gimu]*$/.test(flags)) refused('regular expression outside bounded subset');
  // No groups, branches, counted repetitions or backreferences. Forbid chained broad quantifiers.
  const unescaped = pattern.replace(/\\./g, '');
  if (/[(){}|]/.test(unescaped) || /\\[1-9]/.test(pattern)
      || [...unescaped].filter(token => '*+?'.includes(token)).length > 1) refused('regular expression outside bounded subset');
  return ['regex', pattern, flags];
}

function typeDomain(ts, type) {
  if (!type) refused('untyped parameter');
  if (ts.isParenthesizedTypeNode(type)) return typeDomain(ts, type.type);
  if (ts.isUnionTypeNode(type)) return type.types.flatMap(part => typeDomain(ts, part));
  const name = type.getText();
  if (Object.hasOwn(inputType, name)) return [[inputType[name]]];
  if (ts.isLiteralTypeNode(type)) {
    const value = type.literal;
    if (ts.isStringLiteral(value)) return [['literal', value.text]];
    if (ts.isNumericLiteral(value)) return [['literal', Number(value.text)]];
    if (value.kind === ts.SyntaxKind.TrueKeyword || value.kind === ts.SyntaxKind.FalseKeyword) {
      return [['literal', value.kind === ts.SyntaxKind.TrueKeyword]];
    }
    if (value.kind === ts.SyntaxKind.NullKeyword) return [['null']];
  }
  return refused('parameter type outside primitive subset: ' + name.slice(0, 100));
}

function normalLiteral(ts, node) {
  if (ts.isStringLiteralLike(node)) return ['literal', node.text];
  if (ts.isNumericLiteral(node)) {
    const value = Number(node.text);
    if (Number.isFinite(value)) return ['literal', value];
    return refused('non-finite numeric literal');
  }
  if (node.kind === ts.SyntaxKind.TrueKeyword) return ['literal', true];
  if (node.kind === ts.SyntaxKind.FalseKeyword) return ['literal', false];
  if (node.kind === ts.SyntaxKind.NullKeyword) return ['literal', null];
}

export function inspect(ts, unit, name) {
  const summary = candidateSummary(unit, name);
  try {
    if (unit.ast.parseDiagnostics.length) refused('source contains parse errors');
    const analyzer = new Lowering(ts, unit);
    analyzer.add(name, 'function');
    const units = Object.fromEntries([...analyzer.units].sort(([a], [b]) => a < b ? -1 : Number(a > b)));
    const root = units[name];
    const fragments = [...analyzer.fragments].sort((a, b) => a.at - b.at).map(fragment => fragment.text);
    return { ...summary, effect: 'closed', reason: 'closed primitive and literal-data subset', units, params: root.params,
      fragments, reads: [...analyzer.reads].sort(), calls: [...analyzer.calls].sort(), guards: analyzer.guards,
      hints: analyzer.hints };
  } catch (error) {
    if (!(error instanceof OutsideSubset)) throw error;
    return { ...summary, effect: error.effect, reason: error.message, units: null };
  }
}

class Lowering {
  constructor(ts, unit) {
    this.ts = ts;
    this.unit = unit;
    this.units = new Map();
    this.active = new Set();
    this.fragments = [];
    this.reads = new Set();
    this.calls = new Set();
    this.guards = [];
    this.hints = [];
    this.nodes = 0;
  }

  budget() {
    if (++this.nodes > 750) refused('AST closure exceeds node budget');
  }

  add(name, kind) {
    if (this.active.has(name)) refused('recursive or cyclic binding ' + name);
    const binding = this.unit.bindings.get(name);
    if (!binding || ['import', 'mutable', 'unmodeled-declaration'].includes(binding.kind)) {
      refused('unclosed binding ' + name, 'external');
    }
    if (binding.kind !== kind) refused('unexpected declaration kind for ' + name);
    if (this.units.has(name)) return;
    if (this.active.size > 12) refused('AST closure depth exceeds budget');
    this.active.add(name);
    const { ts } = this;
    if (kind === 'constant') {
      const declaration = binding.node;
      const value = this.literalData(declaration.initializer);
      this.units.set(name, { kind, value });
      this.fragments.push({ at: declaration.pos, text: 'const ' + declaration.getText() + ';' });
    } else {
      const fn = binding.node;
      if (!fn.body || fn.asteriskToken || fn.typeParameters || (binding.declaration && !binding.constant)
          || (ts.isFunctionExpression(fn) && fn.name)
          || fn.modifiers?.some(item => item.kind === ts.SyntaxKind.AsyncKeyword)) refused('asynchronous, mutable or unsupported function ' + name);
      const scope = new Set();
      const params = fn.parameters.map(parameter => {
        if (!ts.isIdentifier(parameter.name) || parameter.dotDotDotToken || parameter.name.text === 'this') refused('rest or bound parameter');
        const id = parameter.name.text;
        if (scope.has(id) || this.unit.bindings.has(id) || builtinNames.has(id)) refused('shadowed parameter ' + id);
        const domain = typeDomain(ts, parameter.type);
        if (parameter.questionToken || parameter.initializer) domain.push(['undefined']);
        const initial = parameter.initializer ? this.expr(parameter.initializer, scope) : null;
        scope.add(id);
        return { name: id, domain, initial };
      });
      const body = ts.isBlock(fn.body) ? this.statements(fn.body, scope) : [['return', this.expr(fn.body, scope)]];
      this.units.set(name, { kind, params, body });
      const fragment = binding.declaration ? 'const ' + binding.declaration.getText() + ';'
        : fn.getText().replace(/^export\s+(?:default\s+)?/, '');
      this.fragments.push({ at: fn.pos, text: fragment });
    }
    this.active.delete(name);
  }

  literalData(node) {
    if (!node) refused('top-level binding without initializer');
    this.budget();
    const { ts } = this;
    const leaf = normalLiteral(ts, node);
    if (leaf) return leaf;
    if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node)) {
      return this.literalData(node.expression);
    }
    if (ts.isArrayLiteralExpression(node) && node.elements.length <= 64) {
      return ['array', node.elements.map(item => this.literalData(item))];
    }
    if (ts.isObjectLiteralExpression(node) && node.properties.length <= 64) {
      return ['object', node.properties.map(item => {
        if (!ts.isPropertyAssignment(item)) refused('top-level spread, accessor or nonliteral field');
        return [literalKey(ts, item.name), this.literalData(item.initializer)];
      })];
    }
    return refused('top-level binding is not literal data');
  }

  statements(block, scope) {
    const local = new Set(scope);
    return block.statements.map(statement => this.statement(statement, local));
  }

  statement(node, scope) {
    this.budget();
    const { ts } = this;
    if (ts.isBlock(node)) return ['block', this.statements(node, scope)];
    if (ts.isReturnStatement(node)) return ['return', node.expression ? this.expr(node.expression, scope) : ['undefined']];
    if (ts.isIfStatement(node)) {
      this.guards.push({ line: location(this.unit, node), kind: 'if' });
      return ['if', this.expr(node.expression, scope),
        this.statement(node.thenStatement, new Set(scope)), node.elseStatement ? this.statement(node.elseStatement, new Set(scope)) : null];
    }
    if (ts.isVariableStatement(node) && node.declarationList.flags & ts.NodeFlags.Const) {
      return ['locals', node.declarationList.declarations.map(parameter => {
        if (!ts.isIdentifier(parameter.name) || !parameter.initializer) refused('local destructuring or uninitialized declaration');
        const id = parameter.name.text;
        if (scope.has(id) || this.unit.bindings.has(id) || builtinNames.has(id)) refused('shadowed local ' + id);
        const value = this.expr(parameter.initializer, scope);
        scope.add(id);
        return [id, value];
      })];
    }
    if (ts.isThrowStatement(node) || ts.isExpressionStatement(node)) refused('throw or observable statement outside pure subset');
    return refused('unsupported statement ' + ts.SyntaxKind[node.kind]);
  }

  expr(node, scope) {
    this.budget();
    const { ts } = this;
    const leaf = normalLiteral(ts, node);
    if (leaf) return leaf;
    if (node.flags & ts.NodeFlags.OptionalChain) refused('optional chain outside subset');
    if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node)
        || ts.isNonNullExpression(node)) return this.expr(node.expression, scope);
    if (ts.isIdentifier(node)) {
      const id = node.text;
      if (scope.has(id)) return ['local', id];
      if (id === 'undefined' && !this.unit.bindings.has(id)) return ['undefined'];
      this.add(id, 'constant');
      this.reads.add(id);
      return ['constant', id];
    }
    if (ts.isBinaryExpression(node)) {
      const operator = node.operatorToken.getText();
      if (!binaryOps.has(operator)) refused('operator outside subset ' + operator);
      if (comparisons.has(operator)) {
        for (const item of [node.left, node.right]) {
          const atom = normalLiteral(ts, item);
          if (atom) this.hints.push(atom[1]);
          if (ts.isPrefixUnaryExpression(item) && item.operator === ts.SyntaxKind.MinusToken) {
            const literal = normalLiteral(ts, item.operand);
            if (typeof literal?.[1] === 'number') this.hints.push(-literal[1]);
          }
        }
      }
      return ['binary', operator, this.expr(node.left, scope), this.expr(node.right, scope)];
    }
    if (ts.isPrefixUnaryExpression(node)) {
      const operator = ts.tokenToString(node.operator);
      if (!unaryOps.has(operator)) refused('mutation or unary operator outside subset');
      return ['unary', operator, this.expr(node.operand, scope)];
    }
    if (ts.isConditionalExpression(node)) {
      this.guards.push({ line: location(this.unit, node), kind: 'conditional' });
      return ['choice', this.expr(node.condition, scope), this.expr(node.whenTrue, scope), this.expr(node.whenFalse, scope)];
    }
    if (ts.isTemplateExpression(node)) return ['template', node.head.text, node.templateSpans.map(span =>
      [this.expr(span.expression, scope), span.literal.text])];
    if (ts.isArrayLiteralExpression(node) && node.elements.length <= 64) return ['array', node.elements.map(item => this.expr(item, scope))];
    if (ts.isObjectLiteralExpression(node) && node.properties.length <= 64) return ['object', node.properties.map(item => {
      if (!ts.isPropertyAssignment(item)) refused('spread, accessor or shorthand field outside subset');
      return [literalKey(ts, item.name), this.expr(item.initializer, scope)];
    })];
    if (ts.isRegularExpressionLiteral(node)) return regexp(node);
    if (ts.isPropertyAccessExpression(node)) return ['field', this.expr(node.expression, scope), literalKey(ts, node.name)];
    if (ts.isElementAccessExpression(node)
        && (ts.isNumericLiteral(node.argumentExpression) || ts.isStringLiteral(node.argumentExpression))) {
      return ['field', this.expr(node.expression, scope), literalKey(ts, node.argumentExpression)];
    }
    if (ts.isCallExpression(node)) return this.call(node, scope);
    return refused('unsupported expression ' + ts.SyntaxKind[node.kind]);
  }

  call(node, scope) {
    const { ts } = this;
    if (node.arguments.length > 12) refused('too many call arguments');
    const operands = node.arguments.map(item => this.expr(item, scope));
    const callee = node.expression;
    if (ts.isIdentifier(callee)) {
      const id = callee.text;
      if (scope.has(id)) refused('unknown local call target');
      if (!this.unit.bindings.has(id) && globalCalls.has(id)) {
        this.calls.add(id);
        return ['global', id, operands];
      }
      this.add(id, 'function');
      this.calls.add(id);
      return ['call', id, operands];
    }
    if (ts.isPropertyAccessExpression(callee)) {
      const method = literalKey(ts, callee.name);
      const owner = callee.expression;
      if (ts.isIdentifier(owner) && !scope.has(owner.text) && !this.unit.bindings.has(owner.text)
          && Object.hasOwn(staticMethods, owner.text)) {
        if (!staticMethods[owner.text].includes(method)) refused('unmodeled intrinsic ' + owner.text + '.' + method, 'external');
        this.calls.add(owner.text + '.' + method);
        return ['static', owner.text, method, operands];
      }
      if (methods.has(method)) {
        this.calls.add('value.' + method);
        return ['method', this.expr(owner, scope), method, operands];
      }
    }
    return refused('unmodeled call ' + callee.getText().slice(0, 100), 'external');
  }
}
