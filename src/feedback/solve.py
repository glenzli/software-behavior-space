"""Compile a declared monitor over an isolated action table and check its proof."""

from collections import deque
from math import inf, isfinite

from .runtime import Registry, canonical, digest


_ROOTS = {"before", "params", "choices", "outcome", "afterPrefix"}
_TERMINALS = ("bad", "unknown")
_MAX_H = 100
_REQUIREMENT = {"format", "unit", "initial", "H", "role", "forbidden", "actions", "environment"}
_SOURCE_KINDS = {
    "normal-live": {"return"},
    "caught-exception-live": {"source-throw", "external-throw"},
    "unknown": {"unknown"},
}


def _need(condition, message):
    if not condition:
        raise ValueError(message)


def _string(value):
    return type(value) is str and bool(value.strip())


def _json(value):
    if value is None or type(value) in (str, bool, int) or type(value) is float and isfinite(value):
        return
    if type(value) is list:
        for item in value:
            _json(item)
        return
    if type(value) is dict and all(type(key) is str for key in value):
        for item in value.values():
            _json(item)
        return
    raise ValueError("expected finite JSON values")


def _shape(expr):
    _need(type(expr) is list and expr and type(expr[0]) is str, "invalid monitor expression")
    op, *args = expr
    if op == "lit":
        _need(len(args) == 1, "lit takes one argument")
        _json(args[0])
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


def _ordered_ids(value, label):
    _need(type(value) is list and value and all(_string(item) for item in value), f"invalid {label} IDs")
    _need(len(set(value)) == len(value), f"duplicate {label} IDs")
    return list(value)


def _catalog(items, fields, label):
    _need(type(items) is list, f"invalid {label} table")
    _need(all(type(row) is dict and _string(row.get("id"))
              and all(type(row.get(field)) is dict for field in fields) for row in items), f"invalid {label} row")
    _ordered_ids([row["id"] for row in items], label)
    return {row["id"]: row for row in items}


def _relation_tables(relation):
    _need(type(relation) is dict and relation.get("kind") == "STEP_RELATION", "expected STEP_RELATION")
    try:
        _json(relation)
    except RecursionError as error:
        raise ValueError("relation nesting is not supported") from error
    _need(_string(relation.get("sourceReceiptDigest")), "missing source receipt binding")
    states = _catalog(relation.get("states"), ("values",), "state")
    actions = _catalog(relation.get("actions"), ("params", "choices"), "action")
    environments = {key: digest(action["choices"]) for key, action in actions.items()}
    expected_states = {key: canonical(state["values"]) for key, state in states.items()}
    items = relation.get("rows")
    _need(type(items) is list and len(items) == len(states) * len(actions), "incomplete state/action table")
    rows = {}
    for row in items:
        _need(type(row) is dict and _string(row.get("stateId")) and _string(row.get("actionId")), "invalid row location")
        state, action = row["stateId"], row["actionId"]
        key = (state, action)
        _need(state in states and action in actions and key not in rows, "foreign or duplicate state/action row")
        _need(row.get("environmentId") == environments[action], "row choices binding differs")
        _need("afterStateId" in row and "afterPrefix" in row and type(row.get("journal")) is list,
              "row is missing the source result shape")
        source = row.get("sourceOutcome")
        outcome = row.get("outcome")
        _need(type(source) is str and source in _SOURCE_KINDS and type(outcome) is dict
              and type(outcome.get("kind")) is str and outcome["kind"] in _SOURCE_KINDS[source],
              "unsupported or inconsistent source outcome")
        target = row["afterStateId"]
        if source == "unknown":
            _need(target is None, "unknown source row cannot continue")
        else:
            _need(_string(target) and target in states and canonical(row["afterPrefix"]) == expected_states[target],
                  "source successor does not match its qualified state")
        rows[key] = row
    return states, actions, rows


def validate_request(requirement):
    _need(type(requirement) is dict and set(requirement) == _REQUIREMENT, "unexpected or missing requirement fields")
    _need(requirement["format"] == "sbs.evaluate/1" and requirement["unit"] == "action"
          and _string(requirement["environment"]) and _string(requirement["role"]) and len(requirement["role"]) <= 256,
          "unsupported requirement scope or role")
    horizon = requirement["H"]
    _need(type(horizon) is int and 0 <= horizon <= _MAX_H, "H must be an integer between 0 and 100")
    validate(requirement["forbidden"])
    return _ordered_ids(requirement["initial"], "initial state"), _ordered_ids(requirement["actions"], "selected action")


def _edge(state, action, row, forbidden, role):
    edge = {"action": action["id"]}
    if row["sourceOutcome"] == "unknown":
        reason = row["outcome"].get("reason")
        return {**edge, "kind": "unknown", "reason": reason if _string(reason) else "unqualified source outcome"}
    env = {"before": state, "params": action["params"], "choices": action["choices"],
           "outcome": row["outcome"], "afterPrefix": row["afterPrefix"]}
    try:
        blocked = _boolean(_evaluate(forbidden, env))
    except _Unresolved as error:
        return {**edge, "kind": "unknown", "reason": str(error)}
    except RecursionError:
        return {**edge, "kind": "unknown", "reason": "monitor evaluation depth exceeded"}
    return {**edge, "kind": "bad", "reason": role} if blocked else {**edge, "kind": "pass", "to": row["afterStateId"]}


def _rank(edges, terminal):
    # Forward Bellman relaxation is independent of the Registry's reverse search.
    def cost(edge, ranks):
        if edge["kind"] == terminal:
            return 1
        return ranks[edge["to"]] + 1 if edge["kind"] == "pass" else inf

    ranks = dict.fromkeys(edges, inf)
    for _ in edges:
        next_ranks = {sid: min(cost(edge, ranks) for edge in outs.values()) for sid, outs in edges.items()}
        if next_ranks == ranks:
            break
        ranks = next_ranks
    descents = 0
    for sid, outs in edges.items():
        costs = [cost(edge, ranks) for edge in outs.values()]
        _need(all(ranks[sid] <= value for value in costs), "rank lower bound violated")
        if ranks[sid] != inf:
            _need(ranks[sid] in costs, "finite rank has no descending edge")
            descents += 1
    return ranks, descents


def _witness(edges, ranks, initial, terminal, detail):
    distance = min(ranks[sid] for sid in initial)
    expected = None if distance == inf else distance
    word = detail["word"]
    actual = detail["distance"]
    _need(type(actual) is type(expected) and actual == expected and type(word) is list
          and len(word) == (expected or 0) and all(_string(action) for action in word), "theory distance or word length differs")
    if expected is None:
        return None
    for state in initial:
        if ranks[state] != distance:
            continue
        sid = state
        for index, action in enumerate(word):
            edge = edges[sid].get(action)
            if edge is None:
                break
            if index + 1 == expected:
                if edge["kind"] == terminal:
                    return {"initial": state, "stateId": sid, "actionId": action, "reason": edge["reason"]}
                break
            if edge["kind"] != "pass":
                break
            sid = edge["to"]
    raise ValueError("theory word cannot replay from a declared initial state")


def _frontier(edges, rows, initial, horizon):
    """One shortest passing prefix for each distinct unresolved point in scope."""
    paths = {sid: [] for sid in initial}
    pending = deque(initial)
    gaps = []
    while pending:
        sid = pending.popleft()
        if len(paths[sid]) >= horizon:
            continue
        for aid, edge in edges[sid].items():
            word = paths[sid] + [aid]
            if edge["kind"] == "unknown":
                source = rows[sid, aid]["sourceOutcome"] == "unknown"
                gaps.append({"stateId": sid, "actionId": aid, "word": word,
                             "kind": "SOURCE" if source else "MONITOR"})
            elif edge["kind"] == "pass" and edge["to"] not in paths:
                paths[edge["to"]] = word
                pending.append(edge["to"])
    return gaps


def solve(relation: dict, requirement: dict) -> dict:
    initial, selected = validate_request(requirement)
    states, actions, rows = _relation_tables(relation)
    _need(relation.get("environment") == requirement["environment"], "unqualified environment")
    _need(set(initial) <= states.keys() and set(selected) <= actions.keys(), "requirement selects an unadmitted state or action")
    semantic = digest(relation)
    obligation = digest({key: value for key, value in requirement.items() if key != "H"})
    source = relation["sourceReceiptDigest"]
    role, forbidden, horizon = (requirement[key] for key in ("role", "forbidden", "H"))
    state_nodes = [
        {"id": sid, "fields": {key: canonical(value) for key, value in states[sid]["values"].items()},
         "edges": [_edge(states[sid]["values"], actions[aid], rows[sid, aid], forbidden, role) for aid in selected]}
        for sid in sorted(states)
    ]
    graph = {"identity": digest({"source": source, "semantic": semantic, "obligation": obligation}),
             "actions": selected, "states": state_nodes}
    graph_digest = digest(graph)
    refs = {"source": source, "semantic": semantic, "obligation": obligation, "graph": graph_digest}
    scope = {"id": digest({**refs, "limit": _MAX_H}), "unit": "action", "role": role,
             "environment": requirement["environment"], "authority": "SOURCE_CONDITIONAL",
             "source_receipt": refs, "limit": _MAX_H}
    query = {"scope": scope["id"], "property": "BOUNDED_SAFETY", "unit": "action",
             "role": role, "initial": initial, "H": horizon}
    proof = Registry([{"scope": scope, "graph": graph}]).prove(query)
    _need(proof["obligation"] == query and proof["proof"]["scope"] == scope
          and proof["proof"]["dependencies"] == refs and proof["proof"]["rule"] == "graph.dual-distance",
          "theory proof binding differs")

    edges = {node["id"]: {edge["action"]: edge for edge in node["edges"]} for node in state_nodes}
    details = {terminal: proof["proof"]["detail"][terminal] for terminal in _TERMINALS}
    witnesses, ranks, descents = {}, {}, 0
    for terminal in _TERMINALS:
        rank, count = _rank(edges, terminal)
        witnesses[terminal] = _witness(edges, rank, initial, terminal, details[terminal])
        ranks[terminal] = {sid: None if distance == inf else distance for sid, distance in rank.items()}
        descents += count
    bad, unknown = (details[sign]["distance"] if details[sign]["distance"] is not None else inf for sign in _TERMINALS)
    frontier = _frontier(edges, rows, initial, horizon)
    first_gap = min((len(g["word"]) for g in frontier), default=inf)
    _need(first_gap == (unknown if unknown <= horizon else inf), "frontier disagrees with shortest unknown")
    theory_status = "MODEL_COUNTEREXAMPLE" if bad <= horizon else "UNKNOWN" if unknown <= horizon else "PROVED_ON_DECLARED_SCOPE"
    _need(proof["proof"]["status"] == theory_status, "theory status differs from checked distances")
    status = "PROVED_CONDITIONAL" if theory_status == "PROVED_ON_DECLARED_SCOPE" else theory_status
    return {"status": status, **details, "safeThrough": min(horizon, bad - 1, unknown - 1),
            "graphDigest": graph_digest, "proof": proof, "frontier": frontier,
            "rankCheck": {"checked": True, "ranks": ranks, "lowerChecks": 2 * len(states) * len(selected),
                          "descents": descents, "witnesses": witnesses}}
