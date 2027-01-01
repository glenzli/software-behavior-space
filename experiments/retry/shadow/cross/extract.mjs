import assert from 'node:assert/strict';
import { anchor, ast, at, files, kids, method, sha, sourceRange, type } from '../host.mjs';

const strip = (node) => ['ImplicitCastExpr', 'ParenExpr', 'ConstantExpr', 'ExprWithCleanups'].includes(node?.kind) && kids(node).length === 1
  ? strip(kids(node)[0]) : node;
const body = (fn) => kids(fn).find((node) => node.kind === 'CompoundStmt');
const references = (node) => {
  const own = [node?.name, node?.referencedDecl?.name].filter(Boolean);
  return own.concat(kids(node).flatMap(references));
};
const strings = (node) => (node.kind === 'StringLiteral' ? [node.value] : []).concat(kids(node).flatMap(strings));
const has = (node, name) => references(node).includes(name);
const onLine = (unit, root, line) => {
  const matches = kids(root).filter((node) => anchor(unit, files.control, node).line === line);
  assert.equal(matches.length, 1, 'AST 缺少指定源码片段');
  return matches[0];
};

// This check is used only to remove the four known unreachable statements.
// It rejects any guard with a call or another potentially effectful expression.
function guardInAutosave(raw) {
  const node = strip(raw);
  const [a, b] = kids(node).map(strip);
  if (node.kind === 'MemberExpr' && type(node) === 'bool' && strip(kids(node)[0])?.kind === 'CXXThisExpr') return null;
  assert.equal(node.kind, 'BinaryOperator');
  if (node.opcode === '==') {
    assert(a.kind === 'MemberExpr' && a.name === 'kind' && strip(kids(a)[0])?.referencedDecl?.name === 'result');
    assert.equal(b.referencedDecl?.kind, 'EnumConstantDecl');
    return b.referencedDecl.name === 'Autosave';
  }
  assert(['&&', '||'].includes(node.opcode));
  const l = guardInAutosave(a);
  const r = guardInAutosave(b);
  if (node.opcode === '&&') return l === false || r === false ? false : l === true && r === true ? true : null;
  return l === true || r === true ? true : l === false && r === false ? false : null;
}

export async function extractCross(unit, env, workerBinding) {
  const source = files.control;
  const find = async (name) => method(await ast(unit, env, source, 'EditController::' + name), name, unit, source);
  const finish = await find('finishStateTask');
  const apply = await find('applyAutosavedState');
  const outline = body(finish);
  const applyBody = body(apply);
  const validate = onLine(unit, applyBody, 922);
  const [condition, mismatch] = kids(validate);
  const guard = strip(condition);
  assert.equal(guard.opcode, '||');
  const fields = kids(guard).map((raw) => {
    const compare = strip(raw);
    const [rewritten] = kids(compare);
    assert(compare.kind === 'CXXOperatorCallExpr' && has(compare, 'operator!=')
      || compare.kind === 'CXXRewrittenBinaryOperator' && rewritten?.opcode === '!' && has(rewritten, 'operator=='));
    const refs = references(compare);
    return ['photo_id', 'source_path'].find((field) => refs.includes(field) && refs.includes(field + '_'));
  });
  assert.deepEqual(fields, ['photo_id', 'source_path']);
  const mismatchReturn = kids(mismatch).at(-1);
  assert(mismatchReturn.kind === 'ReturnStmt' && strip(kids(mismatchReturn)[0]).value === false);
  assert(strings(mismatch).some((s) => s.includes('Catalog returned autosave state for a different photo')));
  const revisionRead = onLine(unit, applyBody, 929);
  const response = kids(applyBody).at(-1);
  assert(has(revisionRead, 'working_revision_') && has(revisionRead, 'autosaveSnapshotRevision'));
  assert(response.kind === 'ReturnStmt' && has(response, 'changed_after_snapshot'));
  assert(has(apply, 'setPhotoVariants') && has(apply, 'clearAutosaveRequest') && has(apply, 'setDirty'));

  const errorGate = onLine(unit, outline, 586);
  const continuation = onLine(unit, outline, 680);
  const [whenAuto, applyBranch] = kids(continuation);
  assert.equal(guardInAutosave(whenAuto), true);
  const [copy, followUp] = kids(applyBranch).map(strip);
  assert(copy.opcode === '=' && has(copy, 'autosave_needs_follow_up') && has(copy, 'applyAutosavedState'));
  assert(followUp.kind === 'IfStmt' && has(kids(followUp)[0], 'autosave_needs_follow_up'));
  assert(has(errorGate, 'isEmpty') && has(errorGate, 'setAutosaveFailure'));
  const omitted = [696, 702, 706, 715].map((line) => {
    const node = onLine(unit, outline, line);
    assert(node.kind === 'IfStmt' && guardInAutosave(kids(node)[0]) === false);
    return anchor(unit, source, node);
  });
  const pending = onLine(unit, outline, 726);
  const open = onLine(unit, outline, 737);
  assert(has(pending, 'takePendingVersionSave') && has(pending, 'takePendingVersionLoad'));
  assert(has(open, 'openPendingPhoto') && has(open, 'closePhotoAfterAutosave'));
  const dispatch = onLine(unit, outline, 740);
  const [key, cases] = kids(dispatch);
  assert(has(key, 'result') && has(key, 'kind') && cases.kind === 'CompoundStmt');
  const branches = kids(cases);
  const armIndex = branches.findIndex((node) => node.kind === 'CaseStmt' && has(kids(node)[0], 'Autosave'));
  assert(armIndex >= 0 && branches[armIndex + 1]?.kind === 'BreakStmt');
  const saveMessage = branches[armIndex];
  assert(has(saveMessage, 'setStatusMessage') && strings(saveMessage).some((s) => s.includes('Current adjustments saved locally')));

  function part(first, last = first) { return { file: source, ...sourceRange(unit, source, first, last) }; }
  const slices = {
    worker: { file: files.runner, start: workerBinding.start, end: workerBinding.end },
    apply: part(apply),
    finishPrefix: part(finish, continuation),
    pending: part(pending, open),
    switchHead: { file: source, start: at(dispatch).offset, end: at(cases).offset + at(cases).tokLen },
    autosaveCase: part(saveMessage, branches[armIndex + 1]),
  };
  // BreakStmt's Clang range ends at the keyword, before the original semicolon.
  assert.equal(unit.records.get(source).bytes[slices.autosaveCase.end], 59);
  slices.autosaveCase.end += 1;
  for (const binding of Object.values(slices)) {
    binding.sha256 = sha(unit.records.get(binding.file).bytes.subarray(binding.start, binding.end));
  }
  assert.equal(slices.worker.sha256, workerBinding.sha256);
  return { slices, omitted, anchors: {
    error: anchor(unit, source, errorGate), mismatch: anchor(unit, source, validate), copy: anchor(unit, source, copy),
    followUp: anchor(unit, source, followUp), acceptedTail: anchor(unit, source, revisionRead),
    saved: anchor(unit, source, saveMessage),
  }, guards: { identityFields: fields, identityOperator: '||', mismatchReturn: false, acceptedReturns: 'changed_after_snapshot' } };
}
