"""Syntax-only adapter for the finite scalar grammar; never imports user source."""
import ast
import hashlib
import json
import re
import sys
from pathlib import Path

MAX_SOURCE = 8192
MAX_NODES = 512
SAFE = 9007199254740991
# Same reviewed parser configuration as the existing ordinary Python qualifier.
EXPECTED = {
    'implementation': 'cpython', 'version': '3.14.2', 'cacheTag': 'cpython-314',
    'fullVersion': '3.14.2 (v3.14.2:df793163d58, Dec  5 2025, 12:18:06) [Clang 16.0.0 (clang-1600.0.26.6)]',
    'astModuleSHA': '5ea9a796353544bea0d706153516f04ef3d92be305d15a73238403837d77e34c',
    'executableSHA': '4fce274f0e60574ada0b53f17bceb49bbd804125ddae972c7674b8eb13d9e49d',
    'optimize': 0, 'parseMode': 'exec', 'featureVersion': [3, 14], 'typeComments': False,
}


class OpenSyntax(ValueError):
    pass


def admit(ok, reason):
    if not ok:
        raise OpenSyntax(reason)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def parser_config():
    return {'implementation': sys.implementation.name,
            'version': '.'.join(str(x) for x in sys.version_info[:3]),
            'cacheTag': sys.implementation.cache_tag, 'fullVersion': sys.version,
            'astModuleSHA': sha(Path(ast.__file__).read_bytes()),
            'executableSHA': sha(Path(sys.executable).read_bytes()),
            'optimize': sys.flags.optimize, 'parseMode': 'exec',
            'featureVersion': [3, 14], 'typeComments': False}


def inspect(text, entry):
    config = parser_config()
    try:
        admit(config == EXPECTED, 'PY_SCALAR_PARSER_UNQUALIFIED')
        raw = text.encode('utf-8')
        admit(0 < len(raw) <= MAX_SOURCE and not raw.startswith(b'\xef\xbb\xbf')
              and b'\r' not in raw.replace(b'\r\n', b'') and b'\x00' not in raw,
              'PY_SCALAR_SOURCE_ENCODING')
        try:
            module = ast.parse(text, filename='declared_scalar.py', mode='exec',
                               type_comments=False, feature_version=(3, 14), optimize=0)
        except (SyntaxError, RecursionError, ValueError):
            raise OpenSyntax('PY_SCALAR_PARSE') from None
        admit(sum(1 for _ in ast.walk(module)) <= MAX_NODES, 'PY_SCALAR_AST_BUDGET')
        starts = [0] + [i + 1 for i, c in enumerate(raw) if c == 10]

        def span(n):
            s = starts[n.lineno - 1] + n.col_offset
            e = starts[n.end_lineno - 1] + n.end_col_offset
            admit(0 <= s < e <= len(raw), 'PY_SCALAR_SPAN')
            admit(ast.get_source_segment(text, n) == raw[s:e].decode('utf-8'), 'PY_SCALAR_SPAN')
            return {'start': s, 'end': e, 'sha256': sha(raw[s:e])}

        def hint(n):
            if n is None:
                return None
            admit(type(n) is ast.Name and n.id in ('int', 'bool'), 'PY_SCALAR_ANNOTATION')
            return n.id

        def literal(n, value):
            a = span(n)
            if type(value) is int:
                spelling = raw[a['start']:a['end']].decode('utf-8')
                admit(-SAFE <= value <= SAFE and re.fullmatch(r'0|-?[1-9][0-9]*', spelling) is not None,
                      'PY_SCALAR_INTEGER_LITERAL')
            else:
                admit(type(value) is bool, 'PY_SCALAR_LITERAL')
            return {'op': 'lit', 'value': value, 'anchor': a}

        def expr(n, depth=0):
            admit(depth <= 48, 'PY_SCALAR_EXPRESSION_BUDGET')
            k = type(n)
            if k is ast.Name and isinstance(n.ctx, ast.Load):
                return {'op': 'var', 'name': n.id, 'anchor': span(n)}
            if k is ast.Constant:
                return literal(n, n.value)
            if k is ast.UnaryOp and type(n.op) is ast.USub and type(n.operand) is ast.Constant and type(n.operand.value) is int:
                return literal(n, -n.operand.value)
            op = None
            kids = []
            if k is ast.BinOp:
                op = {ast.Add: 'add', ast.Sub: 'sub'}.get(type(n.op)); kids = [n.left, n.right]
            elif k is ast.Compare and len(n.ops) == len(n.comparators) == 1:
                op = {ast.Lt: 'lt', ast.LtE: 'le', ast.Gt: 'gt', ast.GtE: 'ge',
                      ast.Eq: 'eq', ast.NotEq: 'ne'}.get(type(n.ops[0])); kids = [n.left, n.comparators[0]]
            elif k is ast.UnaryOp and type(n.op) is ast.Not:
                op = 'not'; kids = [n.operand]
            elif k is ast.IfExp:
                op = 'if'; kids = [n.test, n.body, n.orelse]
            elif k is ast.BoolOp:
                op = {ast.And: 'and', ast.Or: 'or'}.get(type(n.op))
                admit(op is not None and 2 <= len(n.values) <= 32, 'PY_SCALAR_BOOL')
                vals = [expr(x, depth + 1) for x in n.values]
                out = vals[0]
                for item in vals[1:]:
                    out = {'op': op, 'args': [out, item], 'anchor': span(n)}
                return out
            admit(op is not None, 'PY_SCALAR_EXPRESSION_UNSUPPORTED')
            return {'op': op, 'args': [expr(x, depth + 1) for x in kids], 'anchor': span(n)}

        def terminal(stmts, depth=0):
            admit(stmts and depth <= 16, 'PY_SCALAR_TERMINAL_REQUIRED')
            n = stmts[0]
            if type(n) is ast.Return:
                admit(len(stmts) == 1 and n.value is not None, 'PY_SCALAR_TERMINAL_REQUIRED')
                return {'kind': 'return', 'expr': expr(n.value), 'anchor': span(n)}
            admit(type(n) is ast.If, 'PY_SCALAR_TERMINAL_REQUIRED')
            if n.orelse:
                admit(len(stmts) == 1, 'PY_SCALAR_TERMINAL_REQUIRED')
                false_body = n.orelse
            else:
                false_body = stmts[1:]
            return {'kind': 'branch', 'test': expr(n.test), 'yes': terminal(n.body, depth + 1),
                    'no': terminal(false_body, depth + 1), 'anchor': span(n)}

        admit(len(module.body) == 1 and type(module.body[0]) is ast.FunctionDef,
              'PY_SCALAR_SINGLE_DECLARATION')
        f = module.body[0]
        admit(f.name == entry and not f.decorator_list and not f.type_comment and not f.type_params,
              'PY_SCALAR_FUNCTION')
        a = f.args
        admit(not (a.posonlyargs or a.vararg or a.kwonlyargs or a.kw_defaults or a.kwarg or a.defaults),
              'PY_SCALAR_PARAMETERS')
        params = [{'name': p.arg, 'hint': hint(p.annotation), 'anchor': span(p)} for p in a.args]
        bindings = []
        body = list(f.body)
        while body and type(body[0]) is ast.Assign:
            b = body.pop(0)
            admit(len(bindings) < 4 and len(b.targets) == 1 and type(b.targets[0]) is ast.Name
                  and not b.type_comment, 'PY_SCALAR_BINDING')
            bindings.append({'name': b.targets[0].id, 'hint': None, 'expr': expr(b.value), 'anchor': span(b)})
        tree = {'entry': span(f), 'params': params, 'returnHint': hint(f.returns),
                'bindings': bindings, 'terminal': terminal(body)}
        return {'ok': True, 'reason': None, 'parser': config, 'tree': tree}
    except OpenSyntax as e:
        return {'ok': False, 'reason': str(e), 'parser': config, 'tree': None}


if __name__ == '__main__':
    raw = sys.stdin.buffer.read(65537)
    if len(raw) > 65536:
        raise ValueError('PY_SCALAR_INPUT_LIMIT')
    req = json.loads(raw)
    if type(req) is not dict or set(req) != {'source', 'entry', 'sha256'} or sha(req['source'].encode('utf-8')) != req['sha256']:
        raise ValueError('PY_SCALAR_REQUEST')
    print(json.dumps(inspect(req['source'], req['entry']), ensure_ascii=True, sort_keys=True, separators=(',', ':')))
