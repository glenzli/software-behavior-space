"""Check a proposed state quotient, before or after fixing a design policy."""
from collections import deque
from itertools import combinations
import json

from ..feedback.monitor import evaluate, validate as validate_predicate
from .certificate import check
from .schema import canonical, ids, need, validate


def one_step_bound(quotient):
    """Sufficient minimality check for a deterministic transducer with observable enabledness."""
    responses = []
    for state in quotient:
        immediate = {}
        for action, groups in state["actions"].items():
            if len(groups) != 1 or len(groups[0]) != 1:
                return {"status": "UNKNOWN", "reason": "NONDETERMINISTIC"}
            immediate[action] = canonical(groups[0][0]["outcome"])
        responses.append(immediate)
    witnesses = []
    for i, j in combinations(range(len(responses)), 2):
        left, right = responses[i], responses[j]
        for action in sorted(left.keys() | right.keys()):
            if left.get(action) != right.get(action):
                witnesses.append({"classes": [i, j], "actionId": action})
                break
        else:
            return {"status": "UNKNOWN", "reason": "LONGER_SUFFIX_NEEDED", "classes": [i, j]}
    return {"status": "MINIMAL_DETERMINISTIC", "states": len(responses), "witnesses": witnesses}


def inspect(design, requirements, fields, *, receipt=None):
    """Compare all reachable rows, preserving response groups and adversarial branches.

    With a certificate, only the selected policy runs. Its finite horizon is not
    silently extended. We traverse to closure and need a choice at *every*
    reachable cell before asserting an invariant.
    """
    validate(design, requirements)
    ids(fields, allow_empty=True)
    for requirement in requirements:
        validate_predicate(requirement["forbidden"])
    policy = None
    if receipt is not None:
        check(design, requirements, receipt)
        policy = {(p["stateId"], p["actionId"]): p["option"] for p in receipt["proof"]["policy"]}
    states = {s["id"]: s for s in design["states"]}
    actions = {a["id"]: a for a in design["actions"]}
    rows = {(r["stateId"], r["actionId"]): r for r in design["rows"]}
    need(all(set(fields) <= s["values"].keys() for s in states.values()), "MISSING_PROJECTION_FIELD")

    def view(sid):
        return {k: states[sid]["values"][k] for k in fields}

    def unknown(sid, aid, reason):
        return {"status": "UNKNOWN", "stateId": sid, "actionId": aid, "reason": reason,
                "invariant": "UNKNOWN"}

    paths = {sid: [] for sid in design["initial"]}
    pending = deque(paths)
    groups, signatures = {}, {}
    count = 0
    while pending:
        sid = pending.popleft()
        state = states[sid]
        groups.setdefault(canonical(view(sid)), []).append(sid)
        signatures[sid] = signature = {}
        for aid in state["enabled"]:
            cell = sid, aid
            row, action = rows[cell], actions[aid]
            if policy is None and row["open"]:
                return unknown(sid, aid, "OPEN_RESPONSES")
            if policy is not None and cell not in policy:
                return unknown(sid, aid, "NO_CERTIFIED_CHOICE")
            offers = set()
            for option in row["options"]:
                if policy is not None and policy[cell] != option["id"]:
                    continue
                branches = set()
                for index, branch in enumerate(option["branches"]):
                    target = branch["to"]
                    step = {"from": sid, "action": aid, "option": option["id"], "branch": index}
                    path = paths[sid] + [step]
                    env = {"before": state["values"], "params": action["params"], "choices": action["choices"],
                           "outcome": branch["outcome"], "afterPrefix": states[target]["values"]}
                    bad = []
                    for i, rule in enumerate(requirements):
                        forbidden, gap = evaluate(rule["forbidden"], env)
                        if gap is not None:
                            return unknown(sid, aid, "MONITOR_GAP")
                        if forbidden:
                            bad.append(i)
                    if policy is not None:
                        need(not bad, "UNSAFE_CERTIFIED_CHOICE")
                    if target not in paths:
                        paths[target] = path
                        pending.append(target)
                    branches.add(canonical({"outcome": branch["outcome"], "to": view(target), "bad": bad}))
                    count += 1
                # Option names are local. Do not flatten design choices into environment choices.
                offers.add(tuple(sorted(branches)))
            need(offers, "MISSING_PROJECTION_CHOICE")
            signature[aid] = [[json.loads(item) for item in option] for option in sorted(offers)]
    result = {"status": "EXACT", "reachable": len(paths), "branches": count,
              "classes": list(groups.values()), "invariant": "NOT_CHECKED"}
    if policy is not None:
        result["invariant"] = "ALL_FINITE_PREFIXES"
    for members in groups.values():
        first = members[0]
        for other in members[1:]:
            left, right = signatures[first], signatures[other]
            for aid in sorted(left.keys() | right.keys()):
                if canonical(left.get(aid)) != canonical(right.get(aid)):
                    result.update(status="DISTINGUISHED", actionId=aid,
                                  witness=[{"stateId": s, "prefix": paths[s], "offers": signatures[s].get(aid)}
                                           for s in (first, other)])
                    return result
    result["quotient"] = [{"values": view(s), "actions": signatures[s]} for s, *_ in groups.values()]
    if policy is not None and len(design["initial"]) == 1:
        result["oneStepBound"] = one_step_bound(result["quotient"])
    return result
