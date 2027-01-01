"""Pointwise checking of bounded compatibility certificates."""

from dataclasses import dataclass
import json
from math import isfinite


_READ_ROOTS = {"before", "params", "choices", "outcome", "afterPrefix"}
_ARITY = {"eq": 2, "ne": 2, "contains": 2, "not": 1}


def _require(condition, reason):
    if not condition:
        raise ValueError(reason)


def _keys(value, names, reason):
    _require(type(value) is dict and all(type(key) is str for key in value) and value.keys() == set(names), reason)


def _literal(value):
    if type(value) is list:
        for item in value:
            _literal(item)
    elif type(value) is dict:
        for key, item in value.items():
            _require(type(key) is str, "invalid monitor literal key")
            _literal(item)
    else:
        _require(value is None or type(value) in (bool, int, str)
                 or type(value) is float and isfinite(value), "invalid monitor literal")


def _encode(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


class _Unresolved(Exception):
    pass


def _read(env, root, path):
    value = env[root]
    for key in path:
        if type(key) is str and type(value) is dict and key in value:
            value = value[key]
        elif type(key) is int and type(value) is list and key < len(value):
            value = value[key]
        else:
            raise _Unresolved
    return value


def _boolean(value):
    if type(value) is not bool:
        raise _Unresolved
    return value


def _compile(expr):
    _require(type(expr) is list and expr and type(expr[0]) is str, "invalid monitor expression")
    op, *args = expr
    if op == "lit":
        _require(len(args) == 1, "invalid literal arity")
        [value] = args
        _literal(value)
        return type(value) is bool, lambda _: value
    if op == "read":
        _require(len(args) >= 2 and type(args[0]) is str and args[0] in _READ_ROOTS, "invalid monitor read")
        root, *path = args
        _require(all(type(key) is str or type(key) is int and key >= 0 for key in path), "invalid monitor path")
        return True, lambda env: _read(env, root, path)

    if op == "and":
        _require(bool(args), "empty conjunction")
    elif op != "array":
        _require(op in _ARITY and len(args) == _ARITY[op], "invalid monitor operator or arity")
    children = [_compile(arg) for arg in args]
    evaluators = [evaluate for _, evaluate in children]
    if op == "array":
        return False, lambda env: [evaluate(env) for evaluate in evaluators]
    if op in ("and", "not"):
        _require(all(predicate for predicate, _ in children), "nonboolean monitor operand")
        if op == "not":
            return True, lambda env: not _boolean(evaluators[0](env))

        def conjunction(env):
            for evaluate in evaluators:
                if not _boolean(evaluate(env)):
                    return False
            return True

        return True, conjunction

    def compare(env):
        left, right = (evaluate(env) for evaluate in evaluators)
        if op == "contains":
            if type(left) is not list:
                raise _Unresolved
            wanted = _encode(right)
            return any(_encode(item) == wanted for item in left)
        equal = _encode(left) == _encode(right)
        return equal if op == "eq" else not equal

    return True, compare


def _monitors(requirements):
    monitors = []
    try:
        for req in requirements:
            predicate, evaluate = _compile(req["forbidden"])
            _require(predicate, "monitor must be boolean")
            monitors.append(evaluate)
    except RecursionError as error:
        raise ValueError("unsupported monitor nesting") from error
    return monitors


@dataclass(frozen=True)
class _Branch:
    to: str
    violations: tuple
    unresolved: tuple


def _classify(design, requirements):
    monitors = _monitors(requirements)
    states = {state["id"]: state["values"] for state in design["states"]}
    actions = {action["id"]: action for action in design["actions"]}
    result = {}
    for row in design["rows"]:
        sid, aid = row["stateId"], row["actionId"]
        env = {"before": states[sid], "params": actions[aid]["params"], "choices": actions[aid]["choices"]}
        options = {}
        for option in row["options"]:
            branches = []
            for branch in option["branches"]:
                target = branch["to"]
                env.update(outcome=branch["outcome"], afterPrefix=states[target])
                violations, unresolved = [], []
                for index, evaluate in enumerate(monitors):
                    try:
                        if _boolean(evaluate(env)):
                            violations.append(index)
                    except (_Unresolved, RecursionError):
                        unresolved.append(index)
                branches.append(_Branch(target, tuple(violations), tuple(unresolved)))
            options[option["id"]] = branches
        result[sid, aid] = (row["open"], options)
    return result


def gaps(design, requirements):
    """List all declared open response cells and monitor gaps in source order."""
    remaining = []
    for (sid, aid), (opened, options) in _classify(design, requirements).items():
        at = {"stateId": sid, "actionId": aid}
        if opened:
            remaining.append({**at, "kind": "OPEN_RESPONSES"})
        for option, branches in options.items():
            for index, branch in enumerate(branches):
                if branch.unresolved:
                    remaining.append({**at, "kind": "MONITOR_GAP", "option": option,
                                      "branch": index, "unresolved": list(branch.unresolved)})
    return remaining


def _cost(branch, rank, horizon, lower):
    if branch.violations or (lower and branch.unresolved):
        return 0
    return min(horizon, 1 + rank[branch.to])


def _option(branches, rank, horizon, lower):
    return min(_cost(branch, rank, horizon, lower) for branch in branches)


def _action(point, rank, horizon, lower):
    opened, options = point
    floor = horizon if opened and not lower else 0
    return max(floor, max((_option(branches, rank, horizon, lower) for branches in options.values()), default=0))


def _address(item, fields):
    _keys(item, fields, "invalid witness fields")
    sid, aid = item["stateId"], item["actionId"]
    _require(type(sid) is str and type(aid) is str, "invalid witness location")
    return sid, aid


def _policies(entries, enabled, points, lower, horizon):
    expected = {(sid, aid) for sid, actions in enabled.items() if lower[sid] > 0 for aid in actions}
    _require(type(entries) is list, "invalid policy list")
    seen = set()
    for item in entries:
        at = _address(item, ("stateId", "actionId", "option"))
        _require(at in expected and at not in seen, "unexpected or repeated policy cell")
        option = item["option"]
        known = points[at][1]
        _require(type(option) is str and option in known, "policy option is not declared at this cell")
        _require(_option(known[option], lower, horizon, True) >= lower[at[0]], "policy option does not support the lower rank")
        seen.add(at)
    _require(seen == expected, "policy is missing a required cell")


def _indices(value, expected):
    return type(value) is list and all(type(index) is int for index in value) and tuple(value) == expected


def _obstructions(entries, enabled, points, upper, horizon):
    expected = {sid for sid in enabled if upper[sid] < horizon}
    _require(type(entries) is list, "invalid obstruction list")
    seen = set()
    for item in entries:
        sid, aid = _address(item, ("stateId", "actionId", "replies"))
        _require(sid in expected and sid not in seen and aid in enabled[sid], "unexpected or repeated obstruction")
        opened, options = points[sid, aid]
        _require(not opened and type(item["replies"]) is list, "obstruction must select a closed action and list its replies")
        answered = set()
        for reply in item["replies"]:
            _keys(reply, ("option", "branch", "violations", "unresolved"), "invalid obstruction reply fields")
            option, index = reply["option"], reply["branch"]
            _require(type(option) is str and option in options and option not in answered, "unexpected or repeated obstruction option")
            _require(type(index) is int and 0 <= index < len(options[option]), "invalid obstruction branch index")
            branch = options[option][index]
            _require(_indices(reply["violations"], branch.violations) and _indices(reply["unresolved"], branch.unresolved),
                     "obstruction rule indices differ")
            _require(_cost(branch, upper, horizon, False) <= upper[sid], "obstruction branch exceeds the upper rank")
            answered.add(option)
        _require(answered == options.keys(), "obstruction omits a declared option")
        seen.add(sid)
    _require(seen == expected, "obstruction is missing a required state")


def verify(design, requirements, proof, *, horizon=None):
    """Verify a certificate against a structurally qualified design and request list."""
    limit = requirements[0]["H"] if requirements else horizon
    _require(type(limit) is int and 0 <= limit <= 100, "missing or invalid horizon")
    _require(horizon is None or type(horizon) is int and horizon == limit, "horizon differs")
    _keys(proof, ("status", "guaranteed", "possible", "lower", "upper", "policy", "obstruction"), "invalid proof fields")
    enabled = {state["id"]: state["enabled"] for state in design["states"]}
    lower, upper = proof["lower"], proof["upper"]
    for rank in (lower, upper):
        _keys(rank, enabled, "rank domain differs")
        _require(all(type(value) is int and 0 <= value <= limit for value in rank.values()), "invalid rank value")
    _require(all(lower[sid] <= upper[sid] for sid in enabled), "lower rank exceeds upper rank")
    points = _classify(design, requirements)
    for rank, pessimistic in ((lower, True), (upper, False)):
        for sid, actions in enabled.items():
            local = min((_action(points[sid, aid], rank, limit, pessimistic) for aid in actions), default=limit)
            _require(rank[sid] == local, "rank does not satisfy the local equality")
    guaranteed = min(lower[sid] for sid in design["initial"])
    possible = min(upper[sid] for sid in design["initial"])
    status = "SAT" if guaranteed == limit else "UNSAT" if possible < limit else "UNKNOWN"
    _require(type(proof["guaranteed"]) is int and proof["guaranteed"] == guaranteed
             and type(proof["possible"]) is int and proof["possible"] == possible
             and type(proof["status"]) is str and proof["status"] == status,
             "initial ranks or status differ")
    _policies(proof["policy"], enabled, points, lower, limit)
    _obstructions(proof["obstruction"], enabled, points, upper, limit)
    return True
