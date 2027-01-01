import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
export const paths = {
  recovery: 'src/editor/recovery.ts', project: 'src/editor/project.ts', stream: 'src/editor/file-stream.ts',
  document: 'src/editor/document.ts', layers: 'src/editor/layers.ts', paths: 'src/editor/path.ts',
  color: 'src/editor/wide-color.ts', store: 'src-tauri/src/recovery_store.rs', bridge: 'src-tauri/src/recovery.rs',
};
export const revisions = [
  { id: 'buffer', revision: '5e8371efb8578fd25fe5046e98595584be7698a8' },
  { id: 'stream', revision: '06ae83d1283433fae8de13225d15435922063dde' },
  { id: 'incremental', revision: 'f86ac000e416ca26ff2d3c266ad241173ad2a9f0' },
  { id: 'native-assets', revision: '6a4ffab63d853b3ba2aaebca32dd211c2b344641' },
  { id: 'expanded-project', revision: '6f740969ae0c6188e6845a9d62995f7890981669' },
];
export const controls = [
  { id: 'drop-snapshot', basedOn: 'buffer' },
  { id: 'drop-plan', basedOn: 'stream' },
  { id: 'opaque-guard', basedOn: 'buffer' },
];

export function digest(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function write(root, relative, value) {
  const file = path.join(root, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, value);
  return file;
}

export function git(repo, ...args) {
  return execFileSync('git', ['-C', repo, ...args]);
}

export function toolchain(repo) {
  return require(require.resolve('typescript', { paths: [repo] }));
}

export function snapshot(repo, revision, work) {
  const tree = git(repo, 'ls-tree', '--full-tree', revision, '--', ...Object.values(paths)).toString().trim();
  const source = {};
  const blobs = {};
  for (const line of tree.split('\n')) {
    const [entry, file] = line.split('\t');
    const [, kind, oid] = entry.split(' ');
    assert.equal(kind, 'blob');
    const bytes = git(repo, 'show', revision + ':' + file);
    assert.equal(createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex'), oid);
    write(work, file, bytes);
    source[file] = bytes.toString();
    blobs[file] = oid;
  }
  for (const file of [paths.recovery, paths.project, paths.bridge, paths.document]) assert(Object.hasOwn(source, file), file);
  return { source, blobs };
}

function parse(ts, file, raw) {
  const ast = ts.createSourceFile(file, raw, ts.ScriptTarget.Latest, true);
  assert.equal(ast.parseDiagnostics.length, 0, file);
  return ast;
}

function namedDeclaration(ts, ast, name) {
  for (const node of ast.statements) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) return node;
    if (ts.isVariableStatement(node) && node.declarationList.declarations.some(item => item.name.getText() === name)) return node;
  }
}

function classUnit(ts, ast, name) {
  const cls = ast.statements.find(node => ts.isClassDeclaration(node) && node.name?.text === 'ProjectRecovery');
  const node = cls?.members.find(member => member.name?.getText() === name);
  assert(node, name);
  return node;
}

function visit(ts, start, accept) {
  function walk(node) {
    accept(node);
    ts.forEachChild(node, walk);
  }
  walk(start);
}

function postEncodeGuard(ts, ast) {
  let guard;
  visit(ts, classUnit(ts, ast, 'persist'), node => {
    if (!ts.isBlock(node)) return;
    const index = node.statements.findIndex(statement =>
      ts.isVariableStatement(statement) && statement.declarationList.declarations.some(item =>
        item.initializer && ts.isAwaitExpression(item.initializer) && ts.isCallExpression(item.initializer.expression)
          && ['encodeRecovery', 'encodeProjectParts'].includes(item.initializer.expression.expression.getText())));
    if (index < 0) return;
    assert(!guard);
    guard = node.statements[index + 1];
  });
  assert(guard && ts.isIfStatement(guard) && ts.isReturnStatement(guard.thenStatement)
    && guard.thenStatement.expression.kind === ts.SyntaxKind.FalseKeyword);
  return guard;
}

function textEdit(source, node, replacement) {
  return source.slice(0, node.getStart()) + replacement + source.slice(node.getEnd());
}

function disjuncts(ts, expression) {
  if (ts.isBinaryExpression(expression) && expression.operatorToken.kind === ts.SyntaxKind.BarBarToken) {
    return [...disjuncts(ts, expression.left), ...disjuncts(ts, expression.right)];
  }
  return [expression.getText()];
}

function revisionTuple(ts, ast) {
  let tuple;
  visit(ts, namedDeclaration(ts, ast, 'revision'), node => {
    if (ts.isCallExpression(node) && node.expression.getText() === 'JSON.stringify' && ts.isArrayLiteralExpression(node.arguments[0])) {
      assert(!tuple);
      tuple = node.arguments[0];
    }
  });
  assert(tuple);
  return tuple;
}

export function mutated(ts, source, id) {
  const raw = source[paths.recovery];
  const ast = parse(ts, paths.recovery, raw);
  let changed;
  if (id === 'drop-plan') {
    const tuple = revisionTuple(ts, ast);
    const values = tuple.elements.filter(item => item.getText() !== 'snapshot.planVersion');
    assert.equal(values.length + 1, tuple.elements.length);
    changed = textEdit(raw, tuple, '[' + values.map(item => item.getText()).join(', ') + ']');
  } else if (id === 'drop-snapshot') {
    const condition = postEncodeGuard(ts, ast).expression;
    const terms = disjuncts(ts, condition);
    const kept = terms.filter(term => term !== 'snapshot !== this.editor.getSnapshot()');
    assert.equal(kept.length + 1, terms.length);
    changed = textEdit(raw, condition, kept.join(' || '));
  } else {
    assert.equal(id, 'opaque-guard');
    changed = textEdit(raw, postEncodeGuard(ts, ast).expression, 'opaqueAfterEncode(snapshot)');
  }
  return { ...source, [paths.recovery]: changed };
}

function location(node, file) {
  return { file, line: node.getSourceFile().getLineAndCharacterOfPosition(node.getStart()).line + 1 };
}

function names(ts, node) {
  const file = node.getSourceFile().fileName;
  const reads = new Set();
  const writes = new Set();
  const calls = new Set();
  const conditions = [];
  const awaits = [];
  visit(ts, node, value => {
    if (ts.isPropertyAccessExpression(value) && value.expression.kind === ts.SyntaxKind.ThisKeyword) {
      const parent = value.parent;
      const assigned = ts.isBinaryExpression(parent) && parent.left === value
        && parent.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && parent.operatorToken.kind <= ts.SyntaxKind.LastAssignment;
      if (assigned) writes.add(value.name.text);
      if (!assigned || parent.operatorToken.kind !== ts.SyntaxKind.EqualsToken) reads.add(value.name.text);
    }
    if (ts.isIfStatement(value) || ts.isWhileStatement(value)) {
      conditions.push({ text: value.expression.getText(), line: location(value, file).line });
    }
    if (ts.isCallExpression(value)) {
      const name = value.expression.getText();
      const first = value.arguments[0];
      calls.add(first && ts.isStringLiteral(first) && name === 'invoke' ? 'invoke:' + first.text : name);
    }
    if (ts.isAwaitExpression(value)) {
      const call = value.expression;
      const first = ts.isCallExpression(call) ? call.arguments[0] : undefined;
      const callee = ts.isCallExpression(call) ? call.expression.getText() : call.getText();
      const target = callee === 'invoke' && first && ts.isStringLiteral(first) ? 'invoke:' + first.text : callee;
      awaits.push({ target, line: location(value, file).line });
    }
  });
  return { reads: [...reads].sort(), writes: [...writes].sort(), calls: [...calls].sort(), conditions, awaits };
}

function effects(ts, loaded) {
  const result = {};
  const groups = {
    recovery: ['revision', 'encodeRecovery', 'writeRecovery', 'readIncrementalRecovery'],
    project: ['encodeProject', 'encodeProjectParts', 'encodeSnapshot', 'encodeTile'],
    stream: ['writeFileStream', 'appendFileChunks', 'filePacket', 'assetOrigin', 'readFileAsset', 'readFileRangeBlob'],
  };
  for (const [key, members] of Object.entries(groups)) {
    const file = paths[key];
    const ast = loaded[file];
    if (!ast) continue;
    for (const name of members) {
      const node = namedDeclaration(ts, ast, name);
      if (node) result[key + '.' + name] = { ...location(node, file), syntax: digest(node.getText()), ...names(ts, node) };
    }
    if (key === 'recovery') {
      for (const name of ['start', 'stop', 'gesture', 'needsWrite', 'schedule', 'flush', 'persist', 'replaceDocument']) {
        const node = classUnit(ts, ast, name);
        result['ProjectRecovery.' + name] = { ...location(node, file), syntax: digest(node.getText()), ...names(ts, node) };
      }
    }
  }
  return result;
}

function expressionLine(raw, marker) {
  const at = raw.indexOf(marker);
  assert(at >= 0 && raw.indexOf(marker, at + marker.length) < 0, marker);
  return raw.slice(0, at).split('\n').length;
}

export function publicationFacts(raw) {
  if (!raw) return {};
  function body(declaration) {
    const start = raw.indexOf(declaration);
    assert(start >= 0 && raw.indexOf(declaration, start + declaration.length) < 0, declaration);
    const end = raw.indexOf('\n    }', start);
    assert(end > start, declaration);
    return { code: raw.slice(start, end), startLine: expressionLine(raw, declaration) };
  }
  const publishing = body('fn publish(&self, root: &Path, directory: &Path)');
  const committing = body('pub fn commit(self, legacy: &Path)');
  const persisted = expressionLine(publishing.code, 'file.persist(root.join(HEAD))?;');
  const sync = expressionLine(publishing.code, 'sync_directory(root)?;');
  const publish = expressionLine(committing.code, 'let index_bytes = self.index.publish(&self.root, &self.directory)?;');
  const cleanup = expressionLine(committing.code, 'if remove_file(legacy)? {');
  return {
    publishBeforeLegacyCleanup: { expr: publish < cleanup, file: paths.store, line: publish + committing.startLine - 1 },
    headBeforeLegacyCleanup: { expr: persisted < sync && publish < cleanup, file: paths.store, line: cleanup + committing.startLine - 1 },
  };
}

export function sourceEvidence(ts, source, blobs) {
  const loaded = Object.fromEntries(Object.entries(source).filter(([file]) => file.endsWith('.ts'))
    .map(([file, raw]) => [file, parse(ts, file, raw)]));
  const file = paths.recovery;
  const ast = loaded[file];
  const guard = postEncodeGuard(ts, ast);
  const known = {
    requiresActive: '!this.active',
    blocksReplacing: 'this.replacing',
    checksGesture: 'gestureVersion !== this.gestureVersion',
    checksSnapshot: 'snapshot !== this.editor.getSnapshot()',
  };
  const terms = disjuncts(ts, guard.expression);
  const recognized = terms.every(term => Object.values(known).includes(term));
  const facts = {};
  function fact(name, expr, at) {
    facts[name] = { expr, ...location(at, file) };
  }
  for (const [name, term] of Object.entries(known)) fact(name, recognized ? terms.includes(term) : null, guard);
  fact('mayEnterWrite', recognized ? ['and',
    ['or', ['not', '@requiresActive'], '$active'],
    ['or', ['not', '@blocksReplacing'], ['not', '$replacing']],
    ['or', ['not', '@checksGesture'], '$sameGesture'],
    ['or', ['not', '@checksSnapshot'], '$sameSnapshot'],
  ] : null, guard);
  const tuple = revisionTuple(ts, ast);
  const fields = tuple.elements.map(element => element.getText());
  const required = ['snapshot.doc.id', 'snapshot.version', 'snapshot.selectedId'];
  assert(required.every(field => fields.filter(item => item === field).length === 1));
  assert(fields.every(field => [...required, 'snapshot.planVersion'].includes(field)));
  fact('revisionIncludesPlan', fields.includes('snapshot.planVersion'), tuple);
  fact('revisionKeysEqual', ['and', '$sameDocument', '$sameVersion', '$sameSelected',
    ['or', ['not', '@revisionIncludesPlan'], '$samePlan']], tuple);
  const replacement = classUnit(ts, ast, 'replaceDocument');
  const flush = classUnit(ts, ast, 'flush');
  const cuts = effects(ts, loaded);
  const replaceAwaits = cuts['ProjectRecovery.replaceDocument'].awaits;
  fact('replaceAwaitsInflightBeforeClear', replaceAwaits[0]?.target === 'this.writing'
    && replaceAwaits[1]?.target === 'invoke:clear_recovery',
  replacement);
  fact('flushJoinsInflight', cuts['ProjectRecovery.flush'].awaits.some(({ target }) => target === 'this.writing'), flush);
  const stop = classUnit(ts, ast, 'stop');
  fact('stopOwnsNoBackendCancel', !cuts['ProjectRecovery.stop'].calls.some(callee => callee.includes('cancel')), stop);
  const persist = classUnit(ts, ast, 'persist');
  let persistTry;
  visit(ts, persist, node => { if (ts.isTryStatement(node)) persistTry = node; });
  assert(persistTry?.catchClause);
  const catchWrites = names(ts, persistTry.catchClause).writes;
  const successWrites = names(ts, persistTry.tryBlock).writes;
  fact('errorDoesNotAdvanceHasDraft', !catchWrites.includes('hasDraft') && successWrites.includes('hasDraft'), persistTry.catchClause);
  const writer = namedDeclaration(ts, ast, 'writeRecovery');
  const stream = cuts['stream.writeFileStream'];
  if (writer || (stream && cuts['ProjectRecovery.persist'].calls.includes('writeFileStream'))) {
    fact('ticketFailureRequestsCancel', writer
      ? cuts['recovery.writeRecovery'].calls.includes('invoke:cancel_recovery_update')
      : stream.calls.includes('cancelFileStream'), writer ?? persist);
  }
  if (writer) {
    const calls = cuts['recovery.writeRecovery'].calls;
    fact('forwardsNativeSources', calls.includes('assetOrigin') && calls.includes('sources.push')
      && calls.includes('invoke:start_recovery_update'), writer);
  }
  Object.assign(facts, publicationFacts(source[paths.store]));
  return {
    files: Object.fromEntries(Object.entries(source).map(([name, text]) => [name, digest(text)])),
    blobs, effects: cuts, facts,
  };
}

export function compile(ts, source) {
  const contents = {};
  for (const key of ['recovery', 'project', 'stream']) {
    if (source[paths[key]]) contents[key] = emit(ts, paths[key], source[paths[key]]);
  }
  const selections = {
    document: ['retainDocument'],
    layers: ['MAX_LAYER_DEPTH', 'MAX_LAYERS', 'checkLayerTree'],
    paths: ['maxPaths', 'maxProjectNodes', 'maxPathContours', 'maxPathNodes', 'pathNodeCount', 'checkPaths'],
    color: ['P3_16'],
  };
  for (const [key, wanted] of Object.entries(selections)) {
    const file = paths[key];
    if (!source[file]) continue;
    const ast = parse(ts, file, source[file]);
    const declarations = [...new Set(wanted.map(name => namedDeclaration(ts, ast, name)).filter(Boolean))];
    if (declarations.length) contents[key] = emit(ts, file, declarations.map(node => node.getText()).join('\n'));
  }
  return contents;
}

function emit(ts, file, source) {
  const result = ts.transpileModule(source, { fileName: file, reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } });
  assert.deepEqual(result.diagnostics, []);
  return result.outputText;
}
