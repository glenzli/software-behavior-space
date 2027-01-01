"""Maximal safety depths in a finite game with partially described responses."""
from ..feedback.monitor import evaluate, validate as predicate
from .schema import need


def lower_monitors(design, requests):
    states = {s["id"]: s["values"] for s in design["states"]}
    actions = {a["id"]: a for a in design["actions"]}
    for req in requests:
        predicate(req["forbidden"])
    cells, gaps = {}, []
    for row in design["rows"]:
        point = {k: row[k] for k in ("stateId", "actionId")}
        sid, aid = row["stateId"], row["actionId"]
        action = actions[aid]
        if row["open"]:
            gaps.append({**point, "kind": "OPEN_RESPONSES"})
        offers = {}
        for opt in row["options"]:
            outcomes = []
            for index, branch in enumerate(opt["branches"]):
                env = {"before": states[sid], "params": action["params"], "choices": action["choices"],
                       "outcome": branch["outcome"], "afterPrefix": states[branch["to"]]}
                bad, unknown = [], []
                for i, req in enumerate(requests):
                    blocked, gap = evaluate(req["forbidden"], env)
                    if blocked:
                        bad.append(i)
                    elif gap is not None:
                        unknown.append(i)
                if unknown:
                    gaps.append({**point, "kind": "MONITOR_GAP", "option": opt["id"],
                                 "branch": index, "unresolved": unknown})
                outcomes.append((branch["to"], bad, unknown))
            offers[opt["id"]] = outcomes
        cells[sid, aid] = row["open"], offers
    return cells, gaps


def costs(row, ranks, horizon, optimistic):
    opened, offers = row
    options = {}
    for oid, outcomes in offers.items():
        values = []
        for target, bad, unknown in outcomes:
            blocked = bool(bad) or (not optimistic and bool(unknown))
            values.append(0 if blocked else min(horizon, 1 + ranks[target]))
        options[oid] = min(values), values
    best = max((pair[0] for pair in options.values()), default=0)
    return (horizon if opened and optimistic else best), options


def depths(states, cells, horizon, optimistic):
    ranks = dict.fromkeys(states, 0)
    for depth in range(1, horizon + 1):
        ranks = {sid: min((costs(cells[sid, a], ranks, depth, optimistic)[0] for a in enabled),
                          default=depth) for sid, enabled in states.items()}
    return ranks


def certify(design, cells, horizon):
    states = {s["id"]: s["enabled"] for s in design["states"]}
    lower = depths(states, cells, horizon, False)
    upper = depths(states, cells, horizon, True)
    policy, obstruction = [], []
    for sid, enabled in states.items():
        if lower[sid] > 0:
            for aid in enabled:
                _, options = costs(cells[sid, aid], lower, horizon, False)
                chosen = next(oid for oid, (depth, _) in options.items() if depth >= lower[sid])
                policy.append({"stateId": sid, "actionId": aid, "option": chosen})
        if upper[sid] == horizon:
            continue
        # One adversarial command suffices, but every proposed response must be covered.
        for aid in enabled:
            row = cells[sid, aid]
            depth, options = costs(row, upper, horizon, True)
            if depth != upper[sid]:
                continue
            replies = []
            for oid, (score, values) in options.items():
                i = values.index(score)
                _, bad, missing = row[1][oid][i]
                replies.append({"option": oid, "branch": i, "violations": bad, "unresolved": missing})
            obstruction.append({"stateId": sid, "actionId": aid, "replies": replies})
            break
    lo = min(lower[s] for s in design["initial"])
    hi = min(upper[s] for s in design["initial"])
    status = "SAT" if lo == horizon else "UNSAT" if hi < horizon else "UNKNOWN"
    return {"status": status, "guaranteed": lo, "possible": hi, "lower": lower, "upper": upper,
            "policy": policy, "obstruction": obstruction}


def solve(design, requirements):
    """Internal interface for a structurally validated instance."""
    cells, _ = lower_monitors(design, requirements)
    return certify(design, cells, requirements[0]["H"])


def analyze(design, requirements):
    """Cache the predicates once. The core search only changes their selection."""
    cells, gaps = lower_monitors(design, requirements)
    horizon = requirements[0]["H"]
    proof = certify(design, cells, horizon)
    if proof["status"] != "UNSAT":
        return proof, gaps, None
    indices = list(range(len(requirements)))
    cache = {tuple(indices): proof}

    def subset(selection):
        key = tuple(selection)
        if key not in cache:
            local = {global_id: i for i, global_id in enumerate(selection)}

            def remap(ids):
                return [local[r] for r in ids if r in local]

            reduced = {cell: (opened, {opt: [(to, remap(bad), remap(missing)) for to, bad, missing in outs]
                                       for opt, outs in options.items()})
                       for cell, (opened, options) in cells.items()}
            cache[key] = certify(design, reduced, horizon)
        return cache[key]

    for index in reversed(range(len(requirements))):
        smaller = [i for i in indices if i != index]
        if subset(smaller)["status"] == "UNSAT":
            indices = smaller
    need(indices, "EMPTY_CONFLICT")
    relaxations = [{"drop": i, "proof": subset([k for k in indices if k != i])} for i in indices]
    minimal = all(row["proof"]["status"] == "SAT" for row in relaxations)
    core = {"indices": indices, "proof": subset(indices), "relaxations": relaxations,
            "minimality": "INCLUSION_MINIMAL" if minimal else "UNRESOLVED"}
    return proof, gaps, core
