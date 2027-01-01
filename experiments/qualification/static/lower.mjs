import { posix } from 'node:path';
import { types } from 'node:util';
import { Refusal, fingerprint, format, identifier, need, sha, validFile } from './common.mjs';

function sourceMap(modules) {
  need(modules && typeof modules === 'object' && !types.isProxy(modules)
    && [null, Object.prototype].includes(Object.getPrototypeOf(modules)), '源码必须由普通显式文件表提供');
  const names = Reflect.ownKeys(modules);
  need(names.length > 0 && names.length <= 32, '源码文件表大小超出范围');
  return new Map(names.map(file => {
    need(validFile(file), '源码路径不是仓内规范 TypeScript 路径');
    const value = Object.getOwnPropertyDescriptor(modules, file);
    need(Object.hasOwn(value, 'value') && typeof value.value === 'string' && value.value.length <= 1_000_000,
      '源码必须是有界的自有字符串');
    return [file, value.value];
  }));
}

function relativeFile(specifier, file, sources) {
  need(/^(?:\.\.?\/)[A-Za-z0-9_./-]+$/.test(specifier), '只支持相对命名导入');
  const base = posix.normalize(posix.join(posix.dirname(file), specifier));
  const candidates = (base.endsWith('.ts') ? [base] : [base + '.ts', base + '/index.ts'])
    .filter(path => validFile(path) && sources.has(path));
  need(candidates.length === 1, '相对导入没有唯一的显式 TypeScript 目标');
  return candidates[0];
}

function smallLiteral(ts, node) {
  return node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)
    || ts.isNumericLiteral(node) || [ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword].includes(node.kind));
}

function indexModule(ts, file, text) {
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
  need(tree.parseDiagnostics.length === 0, 'TypeScript AST 含语法错误');
  const names = new Map();
  const add = (name, binding) => {
    if (!name || !ts.isIdentifier(name)) return;
    const bucket = names.get(name.text) ?? [];
    bucket.push(binding);
    names.set(name.text, bucket);
  };
  const modifiers = node => node.modifiers?.map(value => value.kind) ?? [];
  const exported = node => modifiers(node).includes(ts.SyntaxKind.ExportKeyword);

  for (const node of tree.statements) {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      need(clause && ts.isStringLiteral(node.moduleSpecifier) && !node.attributes && !node.assertClause,
        '未支持的模块初始化方式');
      if (clause.isTypeOnly) continue;
      add(clause.name, { kind: 'opaque' });
      if (!clause.namedBindings) continue;
      if (!ts.isNamedImports(clause.namedBindings)) {
        add(clause.namedBindings.name, { kind: 'opaque' });
        continue;
      }
      for (const specifier of clause.namedBindings.elements) {
        if (!specifier.isTypeOnly) add(specifier.name, specifier.propertyName ? { kind: 'opaque' } : {
          kind: 'import', module: node.moduleSpecifier.text, name: specifier.name.text,
        });
      }
    } else if (ts.isFunctionDeclaration(node)) {
      add(node.name, { kind: 'function', node, exported: exported(node) });
    } else if (ts.isVariableStatement(node)) {
      need(modifiers(node).every(kind => kind === ts.SyntaxKind.ExportKeyword)
        && (node.declarationList.flags & ts.NodeFlags.BlockScoped) === ts.NodeFlags.Const,
      '左值或初始化超出给定模块切片');
      for (const variable of node.declarationList.declarations) {
        need(ts.isIdentifier(variable.name) && smallLiteral(ts, variable.initializer), '模块初始化超出原始字面量');
        add(variable.name, { kind: 'const', node: variable, exported: exported(node) });
      }
    } else {
      need(ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node) || ts.isEmptyStatement(node),
        '模块顶层存在未建模的执行或导出');
    }
  }
  return { tree, file, names };
}

function functionParams(ts, node) {
  need(!node.asteriskToken && !node.typeParameters?.length && node.modifiers?.every(
    modifier => modifier.kind === ts.SyntaxKind.ExportKeyword) !== false,
  '只支持普通同步函数声明');
  need(!node.type || node.type.kind === ts.SyntaxKind.BooleanKeyword, '函数返回声明不在布尔片段');
  need(node.parameters.length <= 16, '函数参数个数超出范围');
  const params = node.parameters.map(parameter => {
    need(ts.isIdentifier(parameter.name) && identifier.test(parameter.name.text)
      && !parameter.dotDotDotToken && !parameter.questionToken && !parameter.initializer && !parameter.modifiers?.length,
    '不支持参数缺省、展开、装饰或解构绑定');
    need(!['this', 'arguments', 'eval'].includes(parameter.name.text), '不支持特殊参数绑定');
    return parameter.name.text;
  });
  need(new Set(params).size === params.length, '参数绑定不唯一');
  return params;
}

function localOrOpaque(work) {
  try {
    return work();
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    return ['opaque', error.message];
  }
}

export function lower(ts, modules, file, entry) {
  try {
    need(typeof ts?.createSourceFile === 'function' && ts.SyntaxKind && ts.NodeFlags,
      '需要明确提供 TypeScript 语法 API');
    need(validFile(file) && typeof entry === 'string' && identifier.test(entry), '静态入口名称或路径无效');
    const sources = sourceMap(modules);
    const indexed = new Map();
    const declarations = new Map();
    const active = new Set();

    function moduleFor(path) {
      need(sources.has(path), '声明所在源文件未提供');
      if (!indexed.has(path)) indexed.set(path, indexModule(ts, path, sources.get(path)));
      return indexed.get(path);
    }

    function local(unit, name) {
      need(identifier.test(name), '标识符超出受限绑定域');
      const matches = unit.names.get(name) ?? [];
      need(matches.length === 1, '声明绑定缺失或不唯一 ' + name);
      return matches[0];
    }

    function target(unit, name) {
      const binding = local(unit, name);
      if (binding.kind !== 'import') return { unit, name, binding };
      const other = moduleFor(relativeFile(binding.module, unit.file, sources));
      const imported = local(other, binding.name);
      need(imported.exported, '相对导入并非直接导出的声明');
      return { unit: other, name: binding.name, binding: imported };
    }

    const operator = new Map([
      [ts.SyntaxKind.AmpersandAmpersandToken, 'and'],
      [ts.SyntaxKind.BarBarToken, 'or'],
      [ts.SyntaxKind.EqualsEqualsEqualsToken, 'eq'],
    ]);

    function term(unit, node, params, depth = 0) {
      return localOrOpaque(() => {
        need(depth < 96, '表达式层数超出范围');
        const lowerChild = value => term(unit, value, params, depth + 1);
        if (ts.isParenthesizedExpression(node)) return lowerChild(node.expression);
        if (node.kind === ts.SyntaxKind.TrueKeyword || node.kind === ts.SyntaxKind.FalseKeyword) {
          return ['lit', node.kind === ts.SyntaxKind.TrueKeyword];
        }
        if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return ['lit', node.text];
        if (ts.isIdentifier(node)) {
          need(node.text !== 'arguments', '不支持隐式 arguments 对象');
          if (params.has(node.text)) return ['arg', params.get(node.text)];
          return ['const', declare(target(unit, node.text), 'const')];
        }
        if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.ExclamationToken) {
          return ['not', lowerChild(node.operand)];
        }
        if (ts.isBinaryExpression(node) && operator.has(node.operatorToken.kind)) {
          return [operator.get(node.operatorToken.kind), lowerChild(node.left), lowerChild(node.right)];
        }
        if (ts.isCallExpression(node)) {
          need(!node.questionDotToken && !(node.flags & ts.NodeFlags.OptionalChain)
            && !node.typeArguments?.length && !node.arguments.some(ts.isSpreadElement), '不支持可选调用、展开或泛型调用');
          const callee = node.expression;
          if (ts.isIdentifier(callee)) {
            need(!params.has(callee.text), '不能调用参数或其他动态值');
            const binding = target(unit, callee.text);
            need(binding.binding.kind === 'function' && node.arguments.length === binding.binding.node.parameters.length,
              '函数调用的静态目标或实参数量未获支持');
            return ['call', declare(binding, 'function'), node.arguments.map(lowerChild)];
          }
          if (ts.isPropertyAccessExpression(callee)) {
            need(!callee.questionDotToken && callee.name.text === 'startsWith',
              '未支持的字符串方法 ' + callee.name.text.slice(0, 80));
            need(node.arguments.length === 1, 'startsWith 只支持一个字符串常量参数');
            const prefix = lowerChild(node.arguments[0]);
            need(prefix[0] === 'const' || prefix[0] === 'lit' && typeof prefix[1] === 'string',
              'startsWith 参数须是已登记的字符串常量');
            return ['startsWith', lowerChild(callee.expression), prefix];
          }
        }
        throw new Refusal('未支持的表达式形状 ' + ts.SyntaxKind[node.kind]);
      });
    }

    function declare({ unit, name, binding }, kind) {
      need(binding.kind === kind, '声明类型超出受检片段 ' + name);
      const id = unit.file + '#' + name;
      if (declarations.has(id) || active.has(id)) return id;
      need(active.size + declarations.size < 256 && active.size < 64, '声明切片超出范围');
      const { node } = binding;
      const line = unit.tree.getLineAndCharacterOfPosition(node.getStart(unit.tree)).line + 1;
      const source = { id, file: unit.file, name, line, syntaxSha256: sha(node.getText(unit.tree)), kind };
      let declaration;
      if (kind === 'const') {
        need(ts.isStringLiteral(node.initializer) || ts.isNoSubstitutionTemplateLiteral(node.initializer), '只支持字符串常量');
        declaration = { ...source, value: node.initializer.text };
      } else {
        const params = functionParams(ts, node);
        active.add(id);
        try {
          const body = localOrOpaque(() => {
            const statements = node.body?.statements;
            need(statements?.length === 1 && ts.isReturnStatement(statements[0]) && statements[0].expression,
              '函数体须为单条带表达式的 return');
            return term(unit, statements[0].expression, new Map(params.map((param, index) => [param, index])));
          });
          declaration = { ...source, params, body };
        } finally {
          active.delete(id);
        }
      }
      declarations.set(id, { ...declaration, fingerprint: fingerprint(declaration) });
      return id;
    }

    const unit = moduleFor(file);
    const binding = local(unit, entry);
    need(binding.kind === 'function' && binding.node.parameters.length === 3, '入口须为三参数布尔函数');
    const root = declare({ unit, name: entry, binding }, 'function');
    return { format, kind: 'ok', entry: root, declarations: [...declarations.keys()].sort().map(id => declarations.get(id)) };
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    return { format, kind: 'unknown', reason: error.message };
  }
}
