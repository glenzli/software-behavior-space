import ast
import json
import sys


def variable(name):
    return ['var', name]


def boolean(node, names):
    if isinstance(node, ast.Name) and node.id in names:
        return variable(node.id)
    if isinstance(node, ast.Constant) and type(node.value) is bool:
        return ['lit', node.value]
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.Not):
        return ['not', boolean(node.operand, names)]
    raise ValueError('unsupported Boolean expression')


def compile_fixture(source):
    module = ast.parse(source)
    assert len(module.body) == 1 and isinstance(module.body[0], ast.FunctionDef)
    fn = module.body[0]
    args = fn.args
    assert fn.name == 'flush' and not fn.decorator_list and not fn.returns
    assert not (args.defaults or args.kw_defaults or args.vararg or args.kwarg or args.posonlyargs or args.kwonlyargs)
    assert all(isinstance(arg.annotation, ast.Name) and arg.annotation.id == 'bool' for arg in args.args)
    names = [arg.arg for arg in args.args]
    assert len(names) == 3 and len(set(names)) == 3
    local, guard, *writes, outgoing = fn.body
    assert isinstance(local, ast.Assign) and len(local.targets) == 1 and isinstance(local.targets[0], ast.Name)
    assert isinstance(local.value, ast.List) and not local.value.elts
    journal = local.targets[0].id
    assert journal not in names
    assert isinstance(guard, ast.If) and not guard.orelse and len(guard.body) == 1
    predicate = boolean(guard.test, names)
    event = None
    if not isinstance(guard.body[0], ast.Pass):
        assert isinstance(guard.body[0], ast.Expr) and isinstance(guard.body[0].value, ast.Call)
        call = guard.body[0].value
        assert isinstance(call.func, ast.Attribute) and call.func.attr == 'append' and isinstance(call.func.value, ast.Name)
        assert call.func.value.id == journal and len(call.args) == 1 and not call.keywords
        event = {'kind': 'fresh-local-journal-append', 'when': predicate, 'value': boolean(call.args[0], names), 'line': call.lineno}
    updates = {}
    for assignment in writes:
        assert isinstance(assignment, ast.Assign) and len(assignment.targets) == 1
        target = assignment.targets[0]
        assert isinstance(target, ast.Name) and target.id in names and target.id not in updates
        expr = boolean(assignment.value, names)
        assert not any(isinstance(reference, ast.Name) and reference.id in updates for reference in ast.walk(assignment.value))
        updates[target.id] = expr
    assert isinstance(outgoing, ast.Return) and isinstance(outgoing.value, ast.Tuple) and len(outgoing.value.elts) == 3
    status, after, observed_log = outgoing.value.elts
    assert isinstance(status, ast.Constant) and status.value == 'OK'
    assert isinstance(after, ast.Tuple) and all(isinstance(field, ast.Name) for field in after.elts)
    assert [field.id for field in after.elts] == names
    assert isinstance(observed_log, ast.Name) and observed_log.id == journal
    result = ['lit', 'OK∅']
    if event:
        result = ['if', event['when'], ['if', event['value'], ['lit', 'OK1'], ['lit', 'OK0']], result]
    return module, {'event': event, 'ir': {'params': [], 'state': [{'name': name, 'type': 'bool'} for name in names],
                                          'result': 'string', 'expr': result, 'updates': updates, 'effects': []}}


request = json.load(sys.stdin)
module, artifact = compile_fixture(request['source'])
if request['inputs']:
    env = {'__builtins__': {'bool': bool}}
    exec(compile(module, 'source.py', 'exec', dont_inherit=True), env)
    names = [field['name'] for field in artifact['ir']['state']]
    rows = []
    for initial in request['inputs']:
        assert set(initial) == set(names) and all(type(value) is bool for value in initial.values())
        status, after, journal = env['flush'](*(initial[name] for name in names))
        assert status == 'OK' and len(journal) <= 1 and all(type(event) is bool for event in journal)
        rows.append({'initial': initial, 'result': status, 'state': dict(zip(names, after, strict=True)), 'journal': journal})
    artifact['rows'] = rows
print(json.dumps(artifact, ensure_ascii=False))
