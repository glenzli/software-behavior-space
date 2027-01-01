import assert from 'node:assert/strict';
import {
  anchor, ast, at as offsetOf, environment, files, kids, method, revision, sha, sourceRange, stage, textRange, type,
} from './host.mjs';

const wrappers = new Set(['ParenExpr', 'ImplicitCastExpr', 'ExprWithCleanups', 'CXXBindTemporaryExpr',
  'MaterializeTemporaryExpr']);
const binary = { '&&': 'and', '||': 'or', '==': 'eq', '!=': 'ne' };
const slotNames = ['EditPersistenceTaskCoordinator', 'start', 'complete', 'running', 'futureRunning', 'kind'];
const autoNames = ['retryAutosave', 'startAutosave', 'scheduleAutosave'];
const callKinds = new Set(['CallExpr', 'CXXMemberCallExpr', 'CXXOperatorCallExpr']);
const unwrap = (node) => wrappers.has(node?.kind) && kids(node).length === 1 ? unwrap(kids(node)[0]) : node;
const body = (node) => kids(node).find((child) => child.kind === 'CompoundStmt');

function normalizer(unit, file) {
  const position = (node) => anchor(unit, file, node);
  function reference(node) {
    const decl = node.referencedDecl;
    if (decl?.kind === 'EnumConstantDecl') return ['literal', decl.name];
    if (['VarDecl', 'ParmVarDecl'].includes(decl?.kind)) return ['ref', decl.name];
    if (decl?.kind === 'FunctionDecl' || decl?.kind === 'CXXMethodDecl') {
      const spelling = textRange(unit, file, node).replace(/\s+/g, '');
      if (/^(?:[A-Za-z_]\w*::)*[A-Za-z_]\w*$/.test(spelling) && spelling.split('::').at(-1) === decl.name) {
        return ['ref', spelling.replaceAll('::', '.')];
      }
      return ['ref', decl.name.replace(/\s+/g, '_')];
    }
    return ['opaque', 'unbound-declaration'];
  }
  function member(node) {
    const record = expr(kids(node)[0]);
    return record[0] === 'ref' ? ['ref', record[1] + '.' + node.name.replace(/\s+/g, '_')]
      : ['opaque', 'member-receiver:' + node.name];
  }
  function sequence(node) { return kids(node).map(statement); }
  function expr(raw) {
    const node = unwrap(raw);
    const [a, b] = kids(node);
    if (!node) return ['opaque', 'missing-expression'];
    if (node.kind === 'CXXThisExpr') return ['ref', 'this'];
    if (node.kind === 'DeclRefExpr') return reference(node);
    if (node.kind === 'MemberExpr') return member(node);
    if (node.kind === 'CXXBoolLiteralExpr') return ['literal', node.value];
    if (node.kind === 'IntegerLiteral' && Number.isSafeInteger(Number(node.value))) return ['literal', Number(node.value)];
    if (node.kind === 'UnaryOperator' && node.opcode === '!') return ['not', expr(a)];
    if (node.kind === 'UnaryOperator' && node.opcode === '&') return ['address', expr(a)];
    if (node.kind === 'BinaryOperator' && Object.hasOwn(binary, node.opcode)) return [binary[node.opcode], expr(a), expr(b)];
    if (node.kind === 'BinaryOperator' && node.opcode === '=') return ['assign', expr(a), expr(b)];
    if (callKinds.has(node.kind)) {
      const target = unwrap(a);
      if (node.kind === 'CXXOperatorCallExpr' && target?.referencedDecl?.name === 'operator=') {
        return ['assign', expr(b), expr(kids(node)[2])];
      }
      if (node.kind === 'CXXOperatorCallExpr' && target?.referencedDecl?.name === 'operator->'
        && /^(?:const )?(?:std::)?(?:unique_ptr|shared_ptr)</.test(type(b))) return expr(b);
      return ['call', expr(a), ...kids(node).slice(1).map(expr)];
    }
    if (node.kind === 'CXXConstructExpr' && kids(node).length === 1 && unwrap(a)?.kind === 'DeclRefExpr') {
      return ['construct-from-ref', type(node), expr(a)];
    }
    if (node.kind === 'CXXConstructExpr') return ['construct', type(node), ...kids(node).map(expr)];
    if (node.kind === 'LambdaExpr') return ['lambda', sequence(body(node))];
    if (node.kind === 'CXXDefaultArgExpr') {
      const value = a && expr(a);
      return value?.[0] === 'literal' ? value : ['opaque', 'default-argument'];
    }
    return ['opaque', node.kind];
  }
  function statement(raw) {
    const at = position(raw);
    const node = unwrap(raw);
    const [a, b, c] = kids(node);
    if (node.kind === 'ConditionalOperator' && b?.kind === 'CXXStaticCastExpr'
      && expr(c)[0] === 'call' && expr(c)[1]?.[1] === 'qt_assert') return { op: 'assert', test: expr(a), at };
    if (node.kind === 'IfStmt' && !node.hasInit && !node.hasVar && !node.isConstexpr) {
      const asBody = (part) => part.kind === 'CompoundStmt' ? sequence(part) : [statement(part)];
      return { op: 'if', test: expr(a), then: asBody(b), else: c ? asBody(c) : [], at };
    }
    if (node.kind === 'DeclStmt' && a?.kind === 'VarDecl' && !b) {
      return { op: 'local', target: a.name, type: type(a), expr: expr(kids(a)[0]), at };
    }
    if (node.kind === 'ReturnStmt') return { op: 'return', ...(a ? { value: expr(a) } : {}), at };
    if (node.kind === 'CXXTryStmt') {
      const catches = kids(node).slice(1).map((clause) => {
        const [decl, handler] = kids(clause);
        assert(clause.kind === 'CXXCatchStmt' && handler?.kind === 'CompoundStmt', '未知 catch 形状');
        return { type: type(decl), binding: decl.name, body: sequence(handler), at: position(clause) };
      });
      return { op: 'try', body: sequence(a), catches, at };
    }
    const expression = expr(node);
    const offset = offsetOf(raw).offset;
    const { bytes } = unit.records.get(file);
    const left = bytes.subarray(bytes.lastIndexOf(10, offset - 1) + 1, offset).toString('utf8');
    const emitted = expression[0] === 'call' && /(?:^|\s)(?:emit|Q_EMIT)\s+$/.test(left);
    return { op: 'effect', expr: expression, ...(emitted ? { emitted } : {}), at };
  }
  return (fn, statements = kids(body(fn))) => ({ name: fn.name, at: position(fn), body: statements.map(statement) });
}

export const extractionRoots = [files.slot, files.control, files.runner, files.state, files.test];

export async function inspectSources(options) {
  const unit = await stage(extractionRoots, options);
  const tools = await environment(unit.directory);
  const nodes = new Map();
  const records = [];
  async function add(file, filter, names) {
    const roots = await ast(unit, tools, file, filter);
    for (const name of names) nodes.set(name, { file, node: method(roots, name, unit, file) });
    if (file === files.slot) {
      const [slot, ...others] = roots.filter((node) => node.kind === 'CXXRecordDecl' && node.completeDefinition
        && node.name === 'EditPersistenceTaskCoordinator');
      assert(slot && !others.length, '未找到唯一任务槽存储声明');
      for (const field of kids(slot).filter((part) => part.kind === 'FieldDecl')) {
        const [value] = kids(field);
        const initial = value?.kind === 'CXXBoolLiteralExpr' ? value.value
          : value?.referencedDecl?.kind === 'EnumConstantDecl' ? value.referencedDecl.name : null;
        records.push({ name: field.name, type: type(field), initial, at: anchor(unit, files.slotHeader, field) });
      }
    }
  }
  await add(files.slot, 'EditPersistenceTaskCoordinator', slotNames);
  await add(files.control, 'Autosave', autoNames);
  await add(files.control, 'EditController::finishStateTask', ['finishStateTask']);
  await add(files.control, 'EditController::completeStateTask', ['completeStateTask']);
  await add(files.runner, 'EditTaskRunner::autosaveState', ['autosaveState']);
  const constant = (await ast(unit, tools, files.control, 'EDIT_AUTOSAVE_DEBOUNCE_MS'))
    .find((node) => node.kind === 'VarDecl' && node.name === 'EDIT_AUTOSAVE_DEBOUNCE_MS' && node.constexpr);
  const [value] = kids(constant);
  assert(value?.kind === 'IntegerLiteral' && Number.isSafeInteger(Number(value.value)), '防抖常量没有可解析的 AST 值');
  const syntax = Object.fromEntries([...nodes].map(([name, { file, node }]) => [name, normalizer(unit, file)(node)]));
  const finish = nodes.get('finishStateTask');
  const errorGate = syntax.finishStateTask.body.findIndex((stmt) => stmt.op === 'if' && stmt.test[0] === 'not'
    && JSON.stringify(stmt.test[1]) === JSON.stringify(['call', ['ref', 'result.error.isEmpty']]));
  assert(errorGate >= 0, '固定 AST 中没有找到控制器返回错误路径');
  const last = kids(body(finish.node))[errorGate];
  const slices = {};
  function slice(name, file, first, last, suffix = '') {
    const range = sourceRange(unit, file, first, last);
    const text = textRange(unit, file, first, last) + suffix;
    slices[name] = { file, ...range, suffix, sha256: sha(text) };
  }
  slice('finishStateTask', finish.file, finish.node, last, '\n}');
  for (const name of autoNames) {
    const { file, node } = nodes.get(name);
    slice(name, file, node, node);
  }
  slice('debounceConstant', files.control, constant, constant, ';');
  const sources = [...unit.records.values()].map(({ bytes, ...binding }) => binding).sort((a, b) => a.file.localeCompare(b.file));
  const boundaries = { finishErrorPrefix: syntax.finishStateTask.body.slice(0, errorGate + 1),
    next: syntax.finishStateTask.body[errorGate + 1]?.at, slices,
    debounce: { value: Number(value.value), at: anchor(unit, files.control, constant) } };
  return { revision, syntax, boundaries, storage: records, sources, includes: unit.edges, environment: tools.identity, unit, tools };
}
