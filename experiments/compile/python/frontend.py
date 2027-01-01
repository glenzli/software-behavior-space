import ast
import json
import sys


SAFE = 2**53 - 1


class OutsideSubset(Exception):
    pass


def require(condition, reason):
    if not condition:
        raise OutsideSubset(reason)


def named(node, expected):
    return isinstance(node, ast.Name) and node.id == expected


def integer(node):
    if isinstance(node, ast.Constant) and type(node.value) is int:
        value = node.value
    elif isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
        value = -integer(node.operand)
    else:
        raise OutsideSubset('non-integer-table-entry')
    require(-SAFE <= value <= SAFE, 'table-entry-outside-safe-integer-domain')
    return value


def analysis(node):
    observed = {'reads': [], 'writes': [], 'calls': [], 'localContainers': []}
    for item in ast.walk(node):
        if isinstance(item, ast.Attribute) and isinstance(item.value, ast.Name):
            access = 'writes' if isinstance(item.ctx, (ast.Store, ast.Del)) else 'reads'
            observed[access].append({'line': item.lineno, 'object': item.value.id, 'field': item.attr})
        elif isinstance(item, ast.Call):
            callee = item.func.id if isinstance(item.func, ast.Name) else '<indirect>'
            observed['calls'].append({'line': item.lineno, 'callee': callee})
        elif isinstance(item, (ast.Dict, ast.List, ast.Set)):
            observed['localContainers'].append({'line': item.lineno, 'kind': type(item).__name__})
    for rows in observed.values():
        rows.sort(key=lambda row: row['line'])
    return observed


def template(node, module):
    args = node.args
    require(not node.decorator_list and not node.type_params and not args.posonlyargs and not args.kwonlyargs
            and not args.defaults and not args.kw_defaults and not args.vararg and not args.kwarg
            and len(args.args) == 1 and named(args.args[0].annotation, 'int') and named(node.returns, 'int'),
            'ordinary-annotated-integer-function-required')
    argument = args.args[0].arg
    require(argument not in {'int', 'ValueError', 'bool', '__proto__', 'prototype', 'constructor'},
            'sensitive-parameter-name')
    require(len(node.body) == 3, 'guarded-integer-table-required')
    assign, check, returned = node.body
    require(isinstance(assign, ast.Assign) and len(assign.targets) == 1 and isinstance(assign.targets[0], ast.Name)
            and isinstance(assign.value, ast.Dict), 'local-literal-table-required')
    table = assign.targets[0].id
    require(table not in {argument, 'ValueError', 'int'}, 'table-hides-parameter-or-builtin')
    values = [(integer(key), integer(value)) for key, value in zip(assign.value.keys, assign.value.values, strict=True)]
    require(0 < len(values) <= 32 and len(dict(values)) == len(values), 'nonempty-unique-table-required')
    require(isinstance(check, ast.If) and not check.orelse and len(check.body) == 1
            and isinstance(check.test, ast.Compare) and named(check.test.left, argument)
            and len(check.test.ops) == 1 and isinstance(check.test.ops[0], ast.NotIn)
            and len(check.test.comparators) == 1 and named(check.test.comparators[0], table), 'nonmembership-guard-required')
    raised = check.body[0]
    require(isinstance(raised, ast.Raise) and raised.cause is None and isinstance(raised.exc, ast.Call)
            and named(raised.exc.func, 'ValueError') and not raised.exc.keywords and len(raised.exc.args) == 1,
            'known-value-error-guard-required')
    message = raised.exc.args[0]
    require(isinstance(message, ast.JoinedStr) and len(message.values) == 2
            and isinstance(message.values[0], ast.Constant) and isinstance(message.values[0].value, str)
            and isinstance(message.values[1], ast.FormattedValue) and named(message.values[1].value, argument)
            and message.values[1].conversion == -1 and message.values[1].format_spec is None,
            'known-error-message-shape-required')
    require(isinstance(returned, ast.Return) and isinstance(returned.value, ast.Subscript)
            and named(returned.value.value, table) and named(returned.value.slice, argument), 'lookup-must-follow-guard')
    # Other module code is never loaded. In particular, the two builtins used by the
    # isolated definition must retain their meaning in the source module.
    for stmt in module.body:
        if stmt is node:
            continue
        for term in ast.walk(stmt):
            if isinstance(term, ast.Name) and isinstance(term.ctx, (ast.Store, ast.Del)):
                require(term.id not in {'int', 'ValueError'}, 'source-builtin-shadowed')
            elif isinstance(term, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                require(term.name not in {'int', 'ValueError'}, 'source-builtin-shadowed')
            elif isinstance(term, ast.alias):
                require((term.asname or term.name.split('.')[0]) not in {'int', 'ValueError', '*'}, 'source-builtin-shadowed')
    expr = ['lit', values[-1][1]]
    for key, value in reversed(values[:-1]):
        expr = ['if', ['eq', ['var', argument], ['lit', key]], ['lit', value], expr]
    return {
        'argument': argument,
        'table': [{'input': key, 'output': value} for key, value in values],
        'rejection': {'kind': 'ValueError', 'line': raised.lineno, 'messagePrefix': message.values[0].value},
        'ir': {'params': [{'name': argument, 'type': 'int', 'values': [key for key, _ in values]}],
               'result': 'int', 'expr': expr, 'effects': []},
    }


def main(request):
    source, entry = request['source'], request['entry']
    module = ast.parse(source, 'source.py')
    candidates = [node for node in module.body if isinstance(node, ast.FunctionDef) and node.name == entry]
    require(len(candidates) == 1, 'unbound-or-ambiguous-function')
    node = candidates[0]
    details = analysis(node)
    try:
        certificate = template(node, module)
    except OutsideSubset as error:
        return {'ok': False, 'reason': str(error), 'line': node.lineno, 'analysis': details}
    if request['operation'] == 'compile':
        return {'ok': True, 'line': node.lineno, 'analysis': {**details, 'table': certificate['table'],
                'rejection': certificate['rejection']}, 'ir': certificate['ir'],
                'compiler': '.'.join(str(part) for part in sys.version_info[:3])}

    # Execute the actual isolated function from the Python AST, without evaluating
    # its module imports/initializers. No expression in the SBS IR runs here.
    isolated = ast.Module(body=[node], type_ignores=[])
    module_env = {'__builtins__': {'int': int, 'ValueError': ValueError}}
    exec(compile(isolated, 'source.py', 'exec', dont_inherit=True), module_env)
    function = module_env[entry]
    argument = certificate['argument']
    accepted = {row['input'] for row in certificate['table']}
    rows = request['inputs']
    require(isinstance(rows, list) and len(rows) <= 1000, 'bounded-input-batch-required')
    observed = []
    for row in rows:
        require(type(row) is dict and set(row) == {argument} and type(row[argument]) is int
                and -SAFE <= row[argument] <= SAFE, 'original-input-must-be-a-safe-integer')
        value = row[argument]
        boundary = request['operation'] == 'boundary'
        require(boundary or value in accepted, 'original-input-outside-declared-domain')
        try:
            answer = function(value)
            require(type(answer) is int and value in accepted, 'unexpected-original-result')
            observed.append({'kind': 'returned', 'value': answer} if boundary else answer)
        except ValueError as error:
            require(boundary and value not in accepted, 'unexpected-original-exception')
            observed.append({'kind': 'raised', 'type': type(error).__name__, 'message': str(error)})
    return {'ok': True, 'observations': observed, 'slice': ast.get_source_segment(source, node)}


if __name__ == '__main__':
    try:
        request = json.load(sys.stdin)
        require(request.get('operation') in {'compile', 'run', 'boundary'}, 'unknown-python-operation')
        payload = main(request)
    except (OutsideSubset, SyntaxError) as error:
        payload = {'ok': False, 'reason': str(error) if isinstance(error, OutsideSubset) else 'python-source-parse-error'}
    print(json.dumps(payload, ensure_ascii=False, allow_nan=False))
