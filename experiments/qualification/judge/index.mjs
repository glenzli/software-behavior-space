import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import vm from 'node:vm';

const page = 'app/src/project/pageSettings.ts';
const story = 'app/src/project/storyboard.ts';
const sha256 = text => createHash('sha256').update(text).digest('hex');

function ownRecord(value, expected, label) {
  assert(value && [Object.prototype, null].includes(Object.getPrototypeOf(value)), `${label}须为普通对象`);
  const own = Reflect.ownKeys(value);
  assert(own.length === expected.length && expected.every(name => Object.hasOwn(value, name)
    && Object.hasOwn(Object.getOwnPropertyDescriptor(value, name), 'value')), `${label}字段与声明不同`);
}

function parse(ts, file, text) {
  assert.equal(typeof text, 'string', '裁判只接收源码字符串');
  const ast = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
  assert.equal(ast.parseDiagnostics.length, 0, '原件 TypeScript 有语法错误');
  for (const statement of ast.statements) {
    if (ts.isImportDeclaration(statement) || ts.isFunctionDeclaration(statement)
      || ts.isTypeAliasDeclaration(statement) || ts.isInterfaceDeclaration(statement)) continue;
    assert(ts.isVariableStatement(statement) && (statement.declarationList.flags & ts.NodeFlags.Const),
      '模块有裁判切片之外的顶层运行语句');
    for (const declaration of statement.declarationList.declarations) {
      const value = declaration.initializer;
      assert(ts.isIdentifier(declaration.name) && value && (ts.isStringLiteral(value) || ts.isNumericLiteral(value)
        || [ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword].includes(value.kind)),
      '模块有裁判切片之外的顶层初始化作用');
    }
  }
  return ast;
}

function exactLink(ts, ast, path, name, required) {
  const imports = ast.statements.filter(node => ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly);
  assert(required ? imports.length === 1 : imports.length <= 1, '运行期模块依赖形状不同');
  const node = imports[0];
  if (!node) return null;
  const clause = node.importClause;
  const bindings = clause?.namedBindings;
  const specifier = bindings && ts.isNamedImports(bindings) && bindings.elements.length === 1 && bindings.elements[0];
  assert(ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text === path && !node.attributes
    && !clause?.name && specifier && !specifier.isTypeOnly && !specifier.propertyName && specifier.name.text === name,
  '运行期导入不在批准的依赖闭包内');
  return node;
}

function binding(ts, ast, name, needed = true) {
  const matches = ast.statements.filter(node => ts.isFunctionDeclaration(node) && node.name?.text === name
    || ts.isVariableStatement(node) && node.declarationList.declarations.some(item => item.name.getText(ast) === name));
  assert(matches.length === 1 || !needed && matches.length === 0, '缺少或重复声明 ' + name);
  return matches[0];
}

function literal(ts, ast, name, needed) {
  const node = binding(ts, ast, name, needed);
  if (!node) return null;
  assert(ts.isVariableStatement(node) && node.declarationList.declarations.length === 1
    && ts.isStringLiteral(node.declarationList.declarations[0].initializer), '前缀须保留独立的原件字符串常量 ' + name);
  return node;
}

function exportedFunction(ts, ast, name, arity, captures) {
  const node = binding(ts, ast, name);
  assert(ts.isFunctionDeclaration(node) && node.body && !node.asteriskToken && node.parameters.length === arity
    && node.modifiers?.length === 1 && node.modifiers[0].kind === ts.SyntaxKind.ExportKeyword,
  '原件函数的调用边界不同 ' + name);
  const allowed = new Set(captures);
  for (const parameter of node.parameters) {
    assert(ts.isIdentifier(parameter.name) && !parameter.initializer && !parameter.dotDotDotToken
      && !allowed.has(parameter.name.text), '原件参数绑定不同 ' + name);
    allowed.add(parameter.name.text);
  }
  // Check lexical isolation only. The body remains original TS and is evaluated by Node.
  function check(child) {
    if (ts.isTypeNode(child)) return;
    if (ts.isPropertyAccessExpression(child)) { check(child.expression); return; }
    if (ts.isPropertyAssignment(child)) {
      if (ts.isComputedPropertyName(child.name)) check(child.name.expression);
      check(child.initializer);
      return;
    }
    if (ts.isIdentifier(child)) assert(allowed.has(child.text), '片段引用了闭包之外的名称 ' + child.text);
    ts.forEachChild(child, check);
  }
  check(node.body);
  return node;
}

function slice(ast, declarations) {
  const ordered = declarations.filter(({ node }) => node).sort((a, b) => a.node.pos - b.node.pos);
  const text = ordered.map(({ node }) => node.getText(ast)).join('\n');
  const bindings = ordered.map(({ name, node }) => ({ name, line: ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1 }));
  return { text, provenance: { file: ast.fileName, sourceSha256: sha256(ast.text), sliceSha256: sha256(text), bindings } };
}

function slices(ts, modules) {
  const storyboard = parse(ts, story, modules[story]);
  const settings = parse(ts, page, modules[page]);
  exactLink(ts, storyboard, './history', 'isProjectRecord', false);
  const importNode = exactLink(ts, settings, './storyboard', 'isStoryPlaceholder', true);
  const blank = literal(ts, settings, 'BLANK_PAGE_PREFIX', false);
  const storySlice = slice(storyboard, [
    { name: 'PLACEHOLDER_PREFIX', node: literal(ts, storyboard, 'PLACEHOLDER_PREFIX', true) },
    { name: 'isStoryPlaceholder', node: exportedFunction(ts, storyboard, 'isStoryPlaceholder', 1, ['PLACEHOLDER_PREFIX']) },
  ]);
  const pageSlice = slice(settings, [
    { name: './storyboard:isStoryPlaceholder', node: importNode },
    { name: 'BLANK_PAGE_PREFIX', node: blank },
    { name: 'isStoryDraftPlaceholder', node: exportedFunction(ts, settings, 'isStoryDraftPlaceholder', 2,
      blank ? ['isStoryPlaceholder', 'BLANK_PAGE_PREFIX'] : ['isStoryPlaceholder']) },
    { name: 'canRepaginatePlaceholder', node: exportedFunction(ts, settings, 'canRepaginatePlaceholder', 3, ['isStoryDraftPlaceholder']) },
  ]);
  return { storySlice, pageSlice };
}

function transpile(ts, selected) {
  const { outputText, diagnostics } = ts.transpileModule(selected.text, { fileName: selected.provenance.file, reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } });
  assert.equal(diagnostics.length, 0, '裁判原件片段无法转译');
  return outputText;
}

export function runNative(ts, modules, rows) {
  const start = performance.now();
  ownRecord(modules, [page, story], '裁判源码');
  assert(Array.isArray(rows), '裁判输入须为数组');
  const inputs = Array.from(rows, row => {
    ownRecord(row, ['id', 'args'], '裁判输入');
    assert(typeof row.id === 'string' && Array.isArray(row.args) && row.args.length === 3
      && typeof row.args[0] === 'string' && typeof row.args[1] === 'string' && typeof row.args[2] === 'boolean',
    '裁判参数须为具名的 [string, string, boolean]');
    return { id: row.id, args: [row.args[0], row.args[1], row.args[2]] };
  });
  const { storySlice, pageSlice } = slices(ts, modules);
  const storyJs = transpile(ts, storySlice);
  const pageJs = transpile(ts, pageSlice);
  // Only the two transpiled slices and a local module link are in this realm.
  const context = vm.createContext(Object.create(null), { codeGeneration: { strings: false, wasm: false } });
  const link = new vm.Script(`"use strict";
    const invokeQualification = (() => {
      const storyboard = (() => {
        const exports = Object.create(null);
        ${storyJs}
        return exports;
      })();
      const settings = (require => {
        const exports = Object.create(null);
        ${pageJs}
        return exports;
      })(name => {
        if (name !== './storyboard') throw Error('裁判不加载外部模块');
        return storyboard;
      });
      if (typeof settings.canRepaginatePlaceholder !== 'function') throw Error('没有原件入口');
      return settings.canRepaginatePlaceholder;
    })();`, { filename: 'qualification.link.cjs' });
  const script = new vm.Script(`"use strict";
    (() => {
      const observations = [];
      let calls = 0;
      for (const {id,args} of ${JSON.stringify(inputs)}) {
        calls++;
        const value = invokeQualification(...args);
        if (typeof value !== 'boolean') throw Error('原件入口未返回布尔值');
        observations.push({id,value});
      }
      return JSON.stringify({observations,calls});
    })();`, { filename: 'qualification.calls.cjs' });
  link.runInContext(context, { timeout: 3000 });
  const setupMs = performance.now() - start;
  const callStart = performance.now();
  const output = script.runInContext(context, { timeout: 3000 });
  const callMs = performance.now() - callStart;
  const native = JSON.parse(output);
  assert.equal(native.calls, inputs.length, '原件调用数与输入不同');
  return { ...native, setupMs, callMs, slices: [pageSlice.provenance, storySlice.provenance] };
}
