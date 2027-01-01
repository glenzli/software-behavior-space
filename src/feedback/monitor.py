"""The same finite, three-valued predicate semantics for design and source checks."""
import json
from math import isfinite

_ROOTS = {"before", "params", "choices", "outcome", "afterPrefix"}


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def _need(condition, message):
    if not condition:
        raise ValueError(message)


def validate_json(value):
    if value is None or type(value) in (str, bool, int) or type(value) is float and isfinite(value):
        return
    if type(value) is list:
        for item in value:
            validate_json(item)
        return
    if type(value) is dict and all(type(key) is str for key in value):
        for item in value.values():
            validate_json(item)
        return
    raise ValueError("expected finite JSON values")


def _shape(expr):
    _need(type(expr) is list and expr and type(expr[0]) is str, "invalid monitor expression")
    op, *args = expr
    if op == "lit":
        _need(len(args) == 1, "lit takes one argument")
        validate_json(args[0])
        return "bool" if type(args[0]) is bool else "value"
    if op in ("eq", "ne", "contains"):
        _need(len(args) == 2, f"{op} takes two arguments")
        for arg in args:
            _shape(arg)
        return "bool"
    if op == "array":
        for arg in args:
            _shape(arg)
        return "value"
    if op == "read":
        _need(len(args) >= 2 and type(args[0]) is str and args[0] in _ROOTS, "invalid monitor read root or path")
        _need(all(type(part) is str or type(part) is int and part >= 0 for part in args[1:]),
              "monitor path requires string keys or nonnegative integer indices")
        return "dynamic"
    if op == "not":
        _need(len(args) == 1 and _shape(args[0]) != "value", "not requires one predicate")
        return "bool"
    if op == "and":
        _need(bool(args), "and requires at least one predicate")
        for arg in args:
            _need(_shape(arg) != "value", "and requires boolean predicates")
        return "bool"
    raise ValueError(f"unsupported monitor operation: {op}")


def validate(predicate):
    """Reject malformed DSL before classifying any transition."""
    try:
        _need(_shape(predicate) != "value", "monitor must be a boolean predicate")
    except RecursionError as error:
        raise ValueError("monitor nesting is not supported") from error


class _Unresolved(Exception):
    pass


def _boolean(value):
    if type(value) is not bool:
        raise _Unresolved("monitor result is not boolean")
    return value


def _evaluate(expr, env):
    op, *args = expr
    if op == "lit":
        return args[0]
    if op == "array":
        return [_evaluate(arg, env) for arg in args]
    if op == "read":
        value = env[args[0]]
        for part in args[1:]:
            if type(part) is str and type(value) is dict and part in value:
                value = value[part]
            elif type(part) is int and type(value) is list and part < len(value):
                value = value[part]
            else:
                raise _Unresolved("missing or unqualified monitor read")
        return value
    if op == "not":
        return not _boolean(_evaluate(args[0], env))
    if op == "and":
        for arg in args:
            if not _boolean(_evaluate(arg, env)):
                return False
        return True
    left, right = (_evaluate(arg, env) for arg in args)
    if op == "contains":
        if type(left) is not list:
            raise _Unresolved("membership requires an observed array")
        wanted = canonical(right)
        return any(canonical(value) == wanted for value in left)
    same = canonical(left) == canonical(right)
    return same if op == "eq" else not same


def evaluate(forbidden, env):
    """Return a boolean and no diagnostic, or None and an observation gap."""
    try:
        return _boolean(_evaluate(forbidden, env)), None
    except _Unresolved as error:
        return None, str(error)
    except RecursionError:
        return None, "monitor evaluation depth exceeded"
