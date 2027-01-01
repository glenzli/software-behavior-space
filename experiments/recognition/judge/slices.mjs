import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function one(items, name) {
  assert.equal(items.length, 1, `原件定位应唯一 ${name}`);
  return items[0];
}

function find(ts, root, predicate) {
  const found = [];
  function visit(node) {
    if (predicate(node)) found.push(node);
    ts.forEachChild(node, visit);
  }
  visit(root);
  return found;
}

function topFunction(ts, source, name) {
  return one(source.statements.filter(node => ts.isFunctionDeclaration(node) && node.name?.text === name && node.body), name);
}

function callback(ts, source, name) {
  const declaration = one(find(ts, source, node => ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)
    && node.name.text === name), name);
  const call = declaration.initializer;
  assert(call && ts.isCallExpression(call) && ts.isIdentifier(call.expression) && call.expression.text === 'useCallback', name);
  const arrow = call.arguments[0];
  assert(arrow && ts.isArrowFunction(arrow) && ts.isBlock(arrow.body), name);
  return arrow;
}

function declaration(ts, block, name) {
  const definitions = block.statements.filter(ts.isVariableStatement).flatMap(statement => [...statement.declarationList.declarations]);
  return one(definitions.filter(node => ts.isIdentifier(node.name) && node.name.text === name), name);
}

function memberCall(ts, node, object, property) {
  return node && ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
    && ts.isIdentifier(node.expression.expression) && node.expression.expression.text === object && node.expression.name.text === property;
}

function bookSlices(ts, source, id) {
  const enqueue = callback(ts, source, 'enqueue');
  const active = declaration(ts, enqueue.body, 'activePages');
  const next = declaration(ts, enqueue.body, 'next');
  assert(active.getStart(source) < next.getStart(source) && memberCall(ts, next.initializer, 'additions', 'filter'));
  const arrow = next.initializer.arguments[0];
  assert(arrow && ts.isArrowFunction(arrow) && ts.isBlock(arrow.body));
  const promote = callback(ts, source, 'promote');
  assert(promote.modifiers?.some(item => item.kind === ts.SyntaxKind.AsyncKeyword));
  return { enqueue: arrow, promote,
    ...(id === 'book0' ? {} : { targetKey: topFunction(ts, source, 'targetKey') }),
    ...(id === 'book2' ? { illustrationMutationKey: topFunction(ts, source, 'illustrationMutationKey') } : {}) };
}

function midiSlices(ts, source) {
  const track = topFunction(ts, source, 'readTrack');
  const splitGuard = one(find(ts, track.body, node => ts.isIfStatement(node) && ts.isPrefixUnaryExpression(node.expression)
    && node.expression.operator === ts.SyntaxKind.ExclamationToken && memberCall(ts, node.expression.operand, 'heard', 'has')), 'heard.has');
  assert(ts.isBlock(splitGuard.parent));
  const siblings = splitGuard.parent.statements;
  const index = siblings.indexOf(splitGuard);
  assert(index >= 3);
  const setup = siblings.slice(index - 3, index);
  assert.deepEqual(setup.map(node => {
    assert(ts.isVariableStatement(node));
    return one(node.declarationList.declarations, 'mix 设置').name.getText(source);
  }), ['mix', 'key', 'setting']);
  return { groupChords: topFunction(ts, source, 'groupChords'), simplifyOverlaps: topFunction(ts, source, 'simplifyOverlaps'),
    splitGuard, splitStore: { getStart: () => setup[0].getStart(source), getEnd: () => splitGuard.getEnd() } };
}

export function locate(ts, pin, bytes) {
  const source = ts.createSourceFile(pin.file, bytes.toString('utf8'), ts.ScriptTarget.ESNext, true, ts.ScriptKind.TS);
  assert.equal(source.parseDiagnostics.length, 0, '固定文件语法解析失败');
  const nodes = pin.id === 'midi' ? midiSlices(ts, source) : bookSlices(ts, source, pin.id);
  const code = {};
  const slices = {};
  for (const [name, node] of Object.entries(nodes)) {
    const start = node.getStart(source), end = node.getEnd();
    const first = source.getLineAndCharacterOfPosition(start), after = source.getLineAndCharacterOfPosition(end);
    code[name] = source.text.slice(start, end);
    slices[name] = { line: first.line + 1, column: first.character + 1, endLine: after.line + 1,
      endColumn: after.character + 1, sha256: sha256(code[name]) };
  }
  return { source: { ...pin, slices }, code };
}
