import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isAbsolute, join } from 'node:path';

export const revision = '9e3353d39418f1577248dfe74d986099ebd4e16f';
export const historyFile = 'app/src/project/history.ts';
export const contextFile = 'app/src/ProjectContext.tsx';
export const testFile = 'app/src/project/history.test.ts';
export const controlFile = 'fixture/history.move-after.ts';
export const compilerSha256 = '569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39';
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

const require = createRequire(import.meta.url);
const gitEnv = { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1',
  GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };

export class Unsupported extends Error {}
export function need(value, reason) {
  if (!value) throw new Unsupported(reason);
}

export function compiler(repo) {
  const override = process.env.SBS_RETRY_TYPESCRIPT ?? process.env.SBS_COMPILE_TYPESCRIPT ?? process.env.SBS_PROSPECTIVE_TYPESCRIPT;
  const candidates = override ? [override] : [join(repo, 'app'), repo].flatMap(directory => {
    try { return [require.resolve('typescript', { paths: [directory] })]; } catch { return []; }
  });
  const file = candidates.find(candidate => isAbsolute(candidate) && sha256(readFileSync(candidate)) === compilerSha256);
  need(file, '已固定的 TypeScript 编译器缺失');
  const ts = require(file);
  need(ts.version === '6.0.3', '已固定的 TypeScript 版本不符');
  return ts;
}

function git(repo, ...args) {
  need(typeof repo === 'string' && isAbsolute(repo), '原仓库须为绝对路径');
  return execFileSync('git', ['--no-replace-objects', '-C', repo, ...args],
    { env: gitEnv, maxBuffer: 1_000_000, timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] });
}

export function readGit(repo, file) {
  need([historyFile, contextFile, testFile].includes(file), '源码不在已登记范围');
  const bound = git(repo, 'ls-tree', '-z', '--full-tree', revision, '--', file).toString('utf8');
  const [metadata, path] = bound.slice(0, -1).split('\t');
  const [mode, kind, blob] = metadata.split(' ');
  need(bound.endsWith('\0') && path === file && /^100(?:644|755)$/.test(mode) && kind === 'blob'
    && /^[a-f0-9]{40}$/.test(blob), 'Git 源码绑定不唯一或并非普通文件');
  const bytes = git(repo, 'cat-file', 'blob', blob);
  const text = bytes.toString('utf8');
  need(Buffer.from(text).equals(bytes), 'Git 源码须为 UTF-8');
  return { file, blob, sha256: sha256(bytes), text };
}

export function parse(ts, source) {
  const kind = source.file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const ast = ts.createSourceFile(source.file, source.text, ts.ScriptTarget.ES2022, true, kind);
  need(ast.parseDiagnostics.length === 0, 'TypeScript AST 存在语法错误');
  return { ts, ast, source };
}

export function at(unit, node) {
  const { line } = unit.ast.getLineAndCharacterOfPosition(node.getStart(unit.ast));
  return { file: unit.source.file, line: line + 1 };
}

export function here(unit, node) {
  return { ...at(unit, node), sha256: unit.source.sha256 };
}

export function identifier(ts, node, expected) {
  return node && ts.isIdentifier(node) && node.text === expected;
}

export function property(ts, node, key) {
  return node && ts.isPropertyAccessExpression(node) && !node.questionDotToken && node.name.text === key;
}

export function receiver(ts, node, key) {
  return property(ts, node, key) && node.expression.kind === ts.SyntaxKind.ThisKeyword;
}

function only(items, reason) {
  need(items.length === 1, reason);
  return items[0];
}

export function inspectClass(unit) {
  const { ts, ast } = unit;
  const definition = only(ast.statements.filter(node => ts.isClassDeclaration(node)
    && identifier(ts, node.name, 'ProjectHistory')), '类定义缺失或歧义');
  need(!definition.heritageClauses?.length && definition.typeParameters?.length === 1
    && definition.members.every(member => (!member.name || ts.isIdentifier(member.name))
      && !member.modifiers?.some(modifier => [ts.SyntaxKind.StaticKeyword, ts.SyntaxKind.Decorator].includes(modifier.kind))),
  '未支持继承、动态字段或静态初始化');
  const member = (name, isMember) => only(definition.members.filter(item => isMember(item) && identifier(ts, item.name, name)),
    '成员不唯一 ' + name);
  const entries = member('entries', ts.isPropertyDeclaration), index = member('index', ts.isPropertyDeclaration);
  for (const item of [entries, index]) {
    need(item.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.PrivateKeyword), '历史字段须为该类直接私有数据');
  }
  need(entries.initializer && ts.isArrayLiteralExpression(entries.initializer) && entries.initializer.elements.length === 0,
    '历史数组初始化不在受检形状');
  need(index.initializer && ts.isPrefixUnaryExpression(index.initializer)
    && index.initializer.operator === ts.SyntaxKind.MinusToken && index.initializer.operand.getText(ast) === '1',
  '空游标初始化不在受检形状');
  const ctor = only(definition.members.filter(ts.isConstructorDeclaration), '构造函数不唯一');
  need(ctor.body?.statements.length === 0 && ctor.parameters.length === 3, '构造函数包含未支持语义');
  const [clone] = ctor.parameters;
  need(identifier(ts, clone.name, 'clone') && clone.type && ts.isFunctionTypeNode(clone.type)
    && clone.type.parameters.length === 1 && !clone.initializer
    && clone.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.PrivateKeyword)
    && clone.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ReadonlyKeyword), '克隆能力不是直接的只读构造参数');
  const methods = Object.fromEntries(['undo', 'redo'].map(name => [name, member(name, ts.isMethodDeclaration)]));
  const getters = Object.fromEntries(['canUndo', 'canRedo'].map(name => [name, member(name, ts.isGetAccessorDeclaration)]));
  const known = new Set(['entries', 'index', 'reset', 'push', 'undo', 'redo', 'canUndo', 'canRedo']);
  need(definition.members.every(item => ts.isConstructorDeclaration(item) || known.has(item.name?.text))
    && new Set(definition.members.filter(item => item.name).map(item => item.name.text)).size === definition.members.length - 1,
  '存在无证据的接收者成员或别名');
  return { definition, fields: { entries, index }, clone, ctor, methods, getters };
}

export function afterCloneControl(unit, definition) {
  const { ts, ast } = unit;
  const changes = [];
  for (const name of ['undo', 'redo']) {
    const method = definition.methods[name];
    const [guard, write, last] = method.body?.statements ?? [];
    need(method.body?.statements.length === 3 && ts.isIfStatement(guard) && ts.isExpressionStatement(write)
      && ts.isBinaryExpression(write.expression) && receiver(ts, write.expression.left, 'index')
      && [ts.SyntaxKind.MinusEqualsToken, ts.SyntaxKind.PlusEqualsToken].includes(write.expression.operatorToken.kind)
      && ts.isReturnStatement(last) && last.expression && ts.isCallExpression(last.expression)
      && receiver(ts, last.expression.expression, 'clone') && last.expression.arguments.length === 1,
    '位置负对照需要原始的 guard / write / clone-return 形状');
    const [argument] = last.expression.arguments;
    need(ts.isElementAccessExpression(argument) && receiver(ts, argument.expression, 'entries')
      && receiver(ts, argument.argumentExpression, 'index'), '负对照需要克隆当前游标的数组项');
    const operator = write.expression.operatorToken.kind === ts.SyntaxKind.MinusEqualsToken ? '-' : '+';
    const delta = write.expression.right.getText(ast);
    const text = `const targetIndex = this.index ${operator} ${delta};\n    const nextSnapshot = this.clone(this.entries[targetIndex]);`
      + '\n    this.index = targetIndex;\n    return nextSnapshot;';
    changes.push({ start: write.getStart(ast), end: last.getEnd(), text });
  }
  let text = unit.source.text;
  for (const edit of changes.toSorted((a, b) => b.start - a.start)) text = text.slice(0, edit.start) + edit.text + text.slice(edit.end);
  return { file: controlFile, sha256: sha256(text), text };
}
