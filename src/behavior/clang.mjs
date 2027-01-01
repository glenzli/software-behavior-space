import { analyze } from './ir.mjs';

// Clang emits one JSON document per matching declaration. Do not persist
// process-local pointer IDs. Use IDs within a dump to resolve local names.
export function declarations(dump) {
  return dump
    .trim()
    .split(/\n(?=\{)/)
    .map((doc) => JSON.parse(doc));
}
const children = (n) => n.inner ?? [];
const type = (n) => n.type?.qualType ?? '';
const literal = (v) => ({ v });
const u64 = (t) => /^(?:const )?(?:std::uint64_t|quint64)$/.test(t);
const optional = (t) => /^(?:const )?std::optional</.test(t);
const vector = (t) => /^(?:const )?std::vector</.test(t);
const fields = (n) => children(n).filter((c) => c.kind === 'FieldDecl');
const at = (n) => n.range?.begin?.expansionLoc ?? n.range?.begin ?? n.loc;
function fail(n, why = n.kind) {
  throw Error(why + ' at byte ' + at(n)?.offset);
}
function constant(n) {
  if (
    n.kind === 'ImplicitCastExpr' &&
    n.castKind === 'IntegralCast' &&
    n.inner[0].kind === 'IntegerLiteral'
  )
    return u64(type(n)) ? n.inner[0].value : constant(n.inner[0]);
  if (n.kind === 'CXXBoolLiteralExpr') return n.value;
  if (n.kind === 'IntegerLiteral' && Number.isSafeInteger(Number(n.value))) return Number(n.value);
  if (n.kind === 'FloatingLiteral' && ['0', '1'].includes(n.value)) return Number(n.value);
  fail(n, 'unsupported literal');
}

export function lower(dump, cpp, owner) {
  const roots = declarations(dump);
  const klass = roots.find((n) => n.kind === 'CXXRecordDecl' && n.completeDefinition && n.name === owner);
  if (!klass) throw Error('missing record ' + owner);
  const layouts = new Map(
    [...roots, ...children(klass)]
      .filter((n) => n.kind === 'CXXRecordDecl' && n.completeDefinition)
      .map((n) => [n.name, fields(n).map((f) => f.name)]),
  );
  const slots = new Map(),
    initial = {},
    opaque = {},
    constants = new Map();
  for (const f of fields(klass)) {
    const id = '@' + f.name;
    slots.set(f.id, id);
    if (f.hasInClassInitializer && u64(type(f)) && f.inner[0].kind === 'IntegerLiteral')
      initial[id] = f.inner[0].value;
    else if (f.hasInClassInitializer) initial[id] = constant(f.inner[0]);
    else if (optional(type(f))) initial[id] = null;
    else if (vector(type(f))) initial[id] = [];
    else opaque[id] = type(f);
  }
  for (const n of children(klass))
    if (n.kind === 'VarDecl' && n.constexpr) constants.set(n.id, literal(constant(n.inner[0])));
  const methods = {};
  const source = Buffer.from(cpp);
  const slice = (n) => source.subarray(at(n).offset, n.range.end.offset + n.range.end.tokLen).toString();
  const line = (n) => source.subarray(0, at(n).offset).toString().split('\n').length;
  const defined = roots.filter(
    (n) =>
      n.kind === 'CXXMethodDecl' &&
      n.parentDeclContextId === klass.id &&
      children(n).some((x) => x.kind === 'CompoundStmt'),
  );
  if (!defined.length) throw Error('no out-of-line methods');
  const internal = new Map(
    defined.flatMap((n) => [
      [n.id, n.name],
      [n.previousDecl, n.name],
    ]),
  );
  for (const fn of defined) {
    if (Object.hasOwn(methods, fn.name)) throw Error('overload needs signature dispatch');
    const params = children(fn).filter((n) => n.kind === 'ParmVarDecl');
    const code = [],
      locals = new Map(params.map((n) => [n.id, '%' + n.name]));
    const m = (methods[fn.name] = { line: fn.loc.line, signature: type(fn), params: [...locals.values()] });
    const emit = (n, op, info = {}) => {
      const i = { line: line(n), op, ...info };
      code.push(i);
      return i;
    };
    function calc(n, op, args, extra = {}, dst = '$' + code.length) {
      emit(n, op, { args, dst, ...extra });
      return dst;
    }
    function conditional(n, c, yes, no) {
      const branch = emit(n, 'branch', { args: [expr(c)] });
      const dst = '$' + code.length + 'j';
      calc(n, 'copy', [yes()], {}, dst);
      const jump = emit(n, 'jump');
      branch.no = code.length;
      calc(n, 'copy', [no()], {}, dst);
      jump.to = code.length;
      return dst;
    }
    function field(n) {
      const id = slots.get(n.referencedMemberDecl);
      if (!id || n.inner[0].kind !== 'CXXThisExpr') fail(n, 'not a direct field');
      if (opaque[id]) fail(n, 'external field ' + id + ' (' + opaque[id] + ')');
      return id;
    }
    function expr(n) {
      const [a, b, c] = children(n);
      switch (n.kind) {
        case 'ImplicitCastExpr':
          if (n.castKind === 'IntegralCast') return literal(constant(n));
          if (
            ![
              'LValueToRValue',
              'NoOp',
              'FunctionToPointerDecay',
              'ConstructorConversion',
              'UserDefinedConversion',
              'UncheckedDerivedToBase',
              'BuiltinFnToFnPtr',
            ].includes(n.castKind)
          )
            fail(n, n.castKind);
          return expr(a);
        case 'CXXFunctionalCastExpr':
          if (n.castKind !== 'NoOp') fail(n);
          return expr(a);
        case 'CXXConstructExpr':
          if (b || !a || !(optional(type(n)) || vector(type(n)) || type(n) === 'nullopt_t')) fail(n);
          return expr(a);
        case 'MaterializeTemporaryExpr':
        case 'ExprWithCleanups':
        case 'ParenExpr':
          return expr(a);
        case 'CXXBoolLiteralExpr':
        case 'IntegerLiteral':
        case 'FloatingLiteral':
          return literal(constant(n));
        case 'DeclRefExpr': {
          const d = n.referencedDecl;
          if (d.kind === 'EnumConstantDecl') return literal(d.name);
          if (d.name === 'nullopt' && type(n) === 'const nullopt_t') return literal(null);
          if (constants.has(d.id)) return constants.get(d.id);
          if (locals.has(d.id)) return locals.get(d.id);
          fail(n, 'unbound ' + d.name);
          break;
        }
        case 'MemberExpr':
          if (a.kind === 'CXXThisExpr') return field(n);
          return calc(n, 'get', [expr(a)], { key: n.name });
        case 'InitListExpr': {
          const keys = layouts.get(type(n));
          if (!keys || keys.length !== n.inner.length) fail(n, 'missing record layout');
          return calc(n, 'record', n.inner.map(expr), { keys });
        }
        case 'CXXOperatorCallExpr': {
          const op = a.inner?.[0]?.referencedDecl?.name;
          if (op === 'operator->' && optional(type(b))) return expr(b);
          if (op === 'operator=' && optional(type(b)) && n.inner.length === 3)
            return calc(n, 'copy', [expr(c)], {}, field(b));
          fail(n, op);
          break;
        }
        case 'BinaryOperator': {
          if (n.opcode === '||')
            return conditional(
              n,
              a,
              () => literal(true),
              () => expr(b),
            );
          if (n.opcode === '&&')
            return conditional(
              n,
              a,
              () => expr(b),
              () => literal(false),
            );
          if (n.opcode === '=') return calc(n, 'copy', [expr(b)], {}, field(a));
          const op = { '==': 'eq', '!=': 'ne', '<': 'lt', '>': 'gt', '>=': 'ge' }[n.opcode];
          if (!op) fail(n, n.opcode);
          return calc(n, op, [expr(a), expr(b)]);
        }
        case 'UnaryOperator':
          if (n.opcode === '!') return calc(n, 'not', [expr(a)]);
          if (n.opcode === '++' && !n.isPostfix && u64(type(a)))
            return calc(n, 'inc64', [field(a)], {}, field(a));
          fail(n, n.opcode);
          break;
        case 'ConditionalOperator':
          return conditional(
            n,
            a,
            () => expr(b),
            () => expr(c),
          );
        case 'CXXStaticCastExpr':
          if (n.castKind === 'ToVoid' && a.kind === 'IntegerLiteral') return literal(null);
          fail(n);
          break;
        case 'CallExpr': {
          const name = a.inner?.[0]?.referencedDecl?.name;
          if (name === 'qt_assert' && n.range.begin.expansionLoc) {
            emit(n, 'reject', { reason: 'Q_ASSERT' });
            return literal(null);
          }
          const callee = slice(a);
          if (callee === 'std::numeric_limits<std::uint64_t>::max' && !b)
            return literal('18446744073709551615');
          if (callee === 'std::isfinite' && b && !c && type(b) === 'double')
            return calc(n, 'finite', [expr(b)]);
          if (callee === 'std::move' && b && !c) return calc(n, 'move', [expr(b)]);
          fail(n, 'external call ' + name);
          break;
        }
        case 'CXXMemberCallExpr': {
          let receiver = a.inner[0];
          while (receiver.kind === 'ImplicitCastExpr' && receiver.castKind === 'NoOp')
            receiver = receiver.inner[0];
          if (receiver.kind === 'CXXThisExpr' && internal.has(a.referencedMemberDecl))
            return calc(n, 'call', n.inner.slice(1).map(expr), {
              name: internal.get(a.referencedMemberDecl),
            });
          const base = receiver.castKind === 'UncheckedDerivedToBase' ? receiver.inner[0] : receiver;
          if (base.kind !== 'MemberExpr') fail(n, 'external method ' + a.name);
          const target = field(base);
          if (optional(type(base)) && !b) {
            if (['has_value', 'operator bool'].includes(a.name)) return calc(n, 'present', [target]);
            if (a.name === 'reset') return calc(n, 'copy', [literal(null)], {}, target);
          }
          if (vector(type(base))) {
            if (a.name === 'size' && !b) return calc(n, 'length', [target]);
            if (a.name === 'empty' && !b) return calc(n, 'empty', [target]);
            if (a.name === 'clear' && !b) return calc(n, 'copy', [literal([])], {}, target);
            if (a.name === 'push_back' && b && !c) return calc(n, 'append', [target, expr(b)], {}, target);
            if (a.name === 'pop_back' && !b) return calc(n, 'pop', [target], {}, target);
          }
          fail(n, 'external method ' + a.name);
          break;
        }
        default:
          fail(n);
      }
    }
    function stmt(n) {
      const [a, b, c] = children(n);
      if (n.kind === 'CompoundStmt') children(n).forEach(stmt);
      else if (n.kind === 'ReturnStmt') emit(n, 'return', { args: a ? [expr(a)] : [] });
      else if (n.kind === 'IfStmt' && !c && !n.hasInit && !n.hasVar) {
        const branch = emit(n, 'branch', { args: [expr(a)] });
        stmt(b);
        branch.no = code.length;
      } else if (n.kind === 'DeclStmt' && !b && a.kind === 'VarDecl' && a.inner?.length === 1) {
        const reg = '%' + a.name + '@' + code.length;
        calc(a, 'copy', [expr(a.inner[0])], {}, reg);
        locals.set(a.id, reg);
      } else expr(n);
    }
    try {
      stmt(fn.inner.find((n) => n.kind === 'CompoundStmt'));
      if (type(fn).startsWith('void ')) emit(fn, 'return');
      // Admit only the two checked idioms: a consumed value argument or
      // a transfer into a local immediately followed by optional.reset().
      for (const [j, i] of code.entries())
        if (i.op === 'move') {
          const x = i.args[0],
            use = code[j + 1],
            reset = code[j + 2];
          if (typeof x !== 'string' || use?.op !== 'copy' || use.args[0] !== i.dst)
            throw Error('unresolved move at line ' + i.line);
          if (x.startsWith('@')) {
            if (
              !use.dst.startsWith('%') ||
              reset?.op !== 'copy' ||
              reset.dst !== x ||
              reset.args[0]?.v !== null
            )
              throw Error('moved field without reset at line ' + i.line);
          } else if (
            !m.params.includes(x) ||
            type(params[m.params.indexOf(x)]).includes('&') ||
            code.slice(j + 1).some((inst) => inst.args?.includes(x))
          )
            throw Error('use after move at line ' + i.line);
        }
      m.code = code;
    } catch (e) {
      m.unknown = e.message;
    }
  }
  return analyze({ format: 'sbs.behavior/1', owner, initial, opaque, methods });
}
