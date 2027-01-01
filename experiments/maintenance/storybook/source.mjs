import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { promisify } from 'node:util';

export const exec = promisify(execFile);
export const sourceFile = 'app/src/components/studio/useIllustrationQueue.ts';
export const testFile = 'app/src/components/studio/useIllustrationQueueRecovery.test.ts';
export const revisions = [
  '2573feed405ddf2a64268d3e763d83d8ebccff4b',
  'a4fc6adcb320452d37883a39f4bc307095432613',
  '90b1343e167b96ff1c4eb91e334d61fb61659d9e',
  '9e3353d39418f1577248dfe74d986099ebd4e16f',
];
export const hash = text => createHash('sha256').update(text).digest('hex');

export async function git(repo, args) {
  const { stdout } = await exec('git', ['--no-optional-locks', '--no-replace-objects', '-C', repo, ...args],
    { env: { ...process.env, GIT_NO_LAZY_FETCH: '1' }, maxBuffer: 2 ** 21 });
  return stdout;
}
export const readObject = (repo, revision, path) =>
  git(repo, ['show', '--no-ext-diff', '--no-textconv', revision + ':' + path]);

export function typescript(repo) {
  const require = createRequire(join(repo, 'app', 'package.json'));
  return require('typescript');
}

export function declarations(ts, filename, source) {
  const ast = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true);
  assert.deepEqual(ast.parseDiagnostics, [], 'valid TypeScript AST expected');
  return ast;
}

const declaration = (ts, ast, name) => {
  const matches = ast.statements.filter(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.equal(matches.length, 1, name);
  return matches[0];
};

const compact = (node, ast) => node.getText(ast).replace(/\s+/g, '');

export function extract(ts, source, { control = false } = {}) {
  const ast = declarations(ts, sourceFile, source);
  const method = declaration(ts, ast, 'withPreparedArtwork');
  const target = declaration(ts, ast, 'illustrationTargetMatches');
  assert.ok(method.modifiers.some(modifier => modifier.kind === ts.SyntaxKind.AsyncKeyword));
  assert.deepEqual(method.parameters.map(parameter => parameter.name.getText(ast)), ['getProps', 'readTarget', 'run', 'revision']);
  const statements = method.body.statements;
  assert.ok(statements.length === 1 || statements.length === 2);
  const loop = statements.at(-1);
  assert.ok(ts.isForStatement(loop) && ts.isBlock(loop.statement) && loop.condition === undefined);
  assert.ok(loop.statement.statements.length >= 3);
  const attempt = loop.statement.statements.at(-1);
  assert.ok(ts.isTryStatement(attempt) && attempt.catchClause && !attempt.finallyBlock);
  const clauses = attempt.catchClause.block.statements;
  assert.ok(clauses.every(node => ts.isIfStatement(node) || ts.isExpressionStatement(node)));
  const fixedLimit = loop.initializer !== undefined;
  if (fixedLimit) {
    assert.equal(compact(loop.initializer, ast), 'letattempt=0');
    assert.equal(compact(loop.incrementor, ast), 'attempt++');
    assert.equal(clauses.length, 1);
    assert.equal(compact(clauses[0], ast),
      "if(attempt>=2||(errorinstanceofError?error.message:error)!=='STALE_PROJECT_STATE')throwerror;");
  } else {
    assert.equal(clauses.length, 3);
    assert.equal(compact(statements[0], ast), 'letrejectedRevision:string|undefined;');
    assert.equal(compact(clauses[0], ast),
      "if((errorinstanceofError?error.message:error)!=='STALE_PROJECT_STATE')throwerror;");
    assert.equal(compact(clauses[1], ast), control ? 'if(rejectedRevision===attemptedRevision)throwerror;'
      : 'if(rejectedRevision===attemptedRevision&&readTarget(getProps()).context.lastModified===attemptedRevision)throwerror;');
    assert.equal(compact(clauses[2], ast), 'rejectedRevision=attemptedRevision;');
  }
  const calls = [];
  const contextUses = [];
  function visit(node) {
    if (ts.isCallExpression(node)) calls.push(node.expression.getText(ast));
    if (ts.isPropertyAccessExpression(node) && node.name.text === 'lastModified') contextUses.push(node);
    ts.forEachChild(node, visit);
  }
  visit(method);
  assert.deepEqual(calls, [
    'getProps', 'readTarget', 'live.prepareGeneration', 'getProps', 'readTarget', 'run',
    ...(!fixedLimit && !control ? ['readTarget', 'getProps'] : []),
  ]);
  const trySteps = Array.from(attempt.tryBlock.statements);
  const expected = trySteps.find(node => ts.isVariableStatement(node)
    && compact(node, ast).startsWith("constexpected=revision==='exact'?"));
  assert.equal(compact(expected, ast), fixedLimit
    ? "constexpected=revision==='exact'?before.context.lastModified:undefined;"
    : "constexpected=revision==='exact'?attemptedRevision:undefined;");
  const mismatch = trySteps.find(node => ts.isIfStatement(node));
  assert.equal(compact(mismatch, ast),
    "if(expected!==undefined&&expected!==fresh.context.lastModified)thrownewError('STALE_PROJECT_STATE');");
  assert.equal(compact(trySteps.at(-1), ast), 'returnawaitrun(current,fresh);');
  const prepare = trySteps.find(node => ts.isExpressionStatement(node)
    && compact(node, ast).startsWith('awaitlive.prepareGeneration'));
  assert.equal(compact(prepare, ast), 'awaitlive.prepareGeneration?.(before.context.workspaceId,expected);');
  const freshAssigned = trySteps.find(node => compact(node, ast) === 'attemptedRevision=fresh.context.lastModified;');
  assert.equal(Boolean(freshAssigned), !fixedLimit);
  assert.equal(trySteps.length, fixedLimit ? 6 : 7);
  assert.equal(compact(loop.statement.statements[0], ast), 'constlive=getProps();');
  assert.equal(compact(loop.statement.statements[1], ast), 'constbefore=readTarget(live);');
  if (!fixedLimit) assert.equal(compact(loop.statement.statements[2], ast), 'letattemptedRevision=before.context.lastModified;');
  assert.equal(compact(trySteps[2], ast), 'constcurrent=getProps();');
  assert.equal(compact(trySteps[3], ast), 'constfresh=readTarget(current);');
  assert.ok(contextUses.length >= 2);

  const clientGuard = target.body.statements.find(node => ts.isIfStatement(node)
    && compact(node.expression, ast).startsWith('job.transferInvalidated||'));
  if (clientGuard) assert.equal(compact(clientGuard.thenStatement, ast), 'returnfalse;');
  const line = node => ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1;
  const facts = {};
  const fact = (name, value, node, scope = 'helper') => {
    facts[name] = { value, line: line(node), file: sourceFile, scope };
  };
  fact('hasAttemptCap', fixedLimit, loop);
  fact('requiresSameRejected', !fixedLimit, clauses[1] ?? clauses[0]);
  fact('requiresSameReread', !fixedLimit && !control, clauses[1] ?? clauses[0]);
  fact('rejectsNonStale', true, clauses[0]);
  fact('hasExactFreshGuard', true, mismatch);
  fact('recordsFreshAttempt', Boolean(freshAssigned), freshAssigned ?? trySteps.at(-1));
  fact('clientTransferAdmissionGuard', Boolean(clientGuard), clientGuard ?? target, 'outer');
  return {
    facts,
    code: method.getText(ast),
    mutation: !fixedLimit && !control ? {
      start: clauses[1].expression.getStart(ast),
      end: clauses[1].expression.getEnd(),
    } : null,
  };
}

export function compile(ts, method) {
  const result = ts.transpileModule(method + '\nexport { withPreparedArtwork };\n', {
    reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  });
  assert.deepEqual(result.diagnostics, []);
  return result.outputText;
}
