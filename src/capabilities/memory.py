"""Size a register for an already fixed policy. No synthesis of safety strategies."""
from itertools import combinations
from math import comb

from ..enforcement.observe import compare
from ..environment.check import _arena
from ..obligation.machine import need
from .history import _closed_edges


def _interface(model, rights, reached, sensor, notices):
    # The decision reads (register, sensor, proposed gate action).
    # The register update reads (register, delivered notice) ONLY.
    decisions, updates = {}, {}
    for s, row in reached.items():
        decisions[s] = {(sensor[s], a): a in row["allow"] for a in model["actions"] if rights[s][a] == "gate"}
        updates[s] = {}
        for a in row["allow"]:
            label = notices[s][a]
            target = model["rows"][s][a]["to"]
            need(target in reached, "UNQUALIFIED_TARGET")
            if label is not None:
                updates[s].setdefault(label, set()).add(target)
    return decisions, updates


def _conflicts(states, decisions, updates):
    """Paired prefixes differing on one query after a common notification suffix."""
    pairs = list(combinations(sorted(states), 2))
    clash = {}
    for s, t in pairs:
        for q in sorted(decisions[s].keys() & decisions[t].keys()):
            if decisions[s][q] != decisions[t][q]:
                clash[s, t] = {"suffix": [], "query": list(q)}
                break
    while True:
        prior = len(clash)
        for s, t in pairs:
            if (s, t) in clash:
                continue
            for label in sorted(updates[s].keys() & updates[t].keys()):
                children = {tuple(sorted((x, y))) for x in updates[s][label] for y in updates[t][label]}
                matching = sorted(children & clash.keys())
                if matching:
                    w = clash[matching[0]]
                    clash[s, t] = {"suffix": [label, *w["suffix"]], "query": w["query"]}
                    break
        if len(clash) == prior:
            return clash


def _blocks(states, clash):
    clique, valid, maximal = None, [], []
    for n in range(len(states), 0, -1):
        for group in combinations(sorted(states), n):
            if not clique and all(pair in clash for pair in combinations(group, 2)):
                clique = group
            if all(pair not in clash for pair in combinations(group, 2)):
                block = frozenset(group)
                valid.append(block)
                if not any(block <= other for other in maximal):
                    maximal.append(block)
    return clique, valid, maximal


def _machine(blocks, root, decisions, updates):
    if set().union(*blocks) != decisions.keys():
        return None
    rows = []
    for block in blocks:
        targets, outputs = {}, {}
        for s in sorted(block):
            outputs.update(decisions[s])
            for label, after in updates[s].items():
                targets.setdefault(label, set()).update(after)
        change = {}
        for label, image in sorted(targets.items()):
            into = next((i for i, possible in enumerate(blocks) if image <= possible), None)
            if into is None:
                return None
            change[label] = into
        rows.append({"states": sorted(block), "updates": change,
                     "allow": [list(q) for q in sorted(outputs) if outputs[q]]})
    return {"initial": next(i for i, group in enumerate(blocks) if root in group), "register": rows}


def replay(model, rights, reached, sensor, notices, machine):
    """Forward validation from real prefixes, independent of cover construction."""
    queue = [(model["initial"], machine["initial"])]
    for s, i in queue:
        need(type(i) is int and 0 <= i < len(machine["register"]), "REGISTER_RANGE")
        row = machine["register"][i]
        need(s in row["states"], "REGISTER_INVARIANT")
        offered = [a for a in model["actions"] if rights[s][a] == "external" or
                   rights[s][a] == "gate" and [sensor[s], a] in row["allow"]]
        need(offered and offered == reached[s]["allow"]
             and set(model["required"][s]) <= set(offered), "REGISTER_OFFER")
        for a in offered:
            need(model["rows"][s][a]["kind"] == "pass", "REGISTER_UNSAFE_EDGE")
            key = notices[s][a]
            need(key is None or key in row["updates"], "REGISTER_MISSING_INPUT")
            pair = (model["rows"][s][a]["to"], i if key is None else row["updates"][key])
            if pair not in queue:
                queue.append(pair)
    need({s for s, i in queue} == reached.keys(), "REGISTER_COVERAGE")
    return len(queue)


def analyze(model, rights, reached, sensor, notices, budget=10000):
    """Only a closed cover gives an upper bound. Maximal blocks suffice for neither minimality nor refusal."""
    need(type(budget) is int and 0 <= budget <= 10000, "REGISTER_BUDGET")
    initial, horizon, actions, rows, required = _arena(model)
    need(horizon == "all", "STATIONARY_REGISTER_ONLY")
    _closed_edges(initial, actions, rows, rights, reached)
    need(all(r["allow"] and set(required[s]) <= set(r["allow"]) for s, r in reached.items()), "BLOCKING_TARGET")
    if len(reached) > 10:
        return {"status": "UNKNOWN", "reason": "REGISTER_STATE_LIMIT"}
    comparison = compare(model, rights, reached, sensor, notices)
    check = comparison["withNotices"]
    if check["status"] == "CONFLICT":
        return {"status": "IMPOSSIBLE", "conflict": check}
    if (comparison["memoryless"]["status"] != "EXACT"
            and any(notices[s][a] is None for s in reached for a in reached[s]["allow"])):
        return {"status": "UNKNOWN", "reason": "REQUIRES_DELIVERED_NOTICES"}
    decisions, updates = _interface(model, rights, reached, sensor, notices)
    clashes = _conflicts(reached, decisions, updates)
    clique, valid, maximal = _blocks(reached, clashes)
    lower = len(clique)
    result = {"clique": list(clique), "separators": [{"states": list(pair), **w} for pair, w in clashes.items()],
              "compatibleBlocks": len(valid), "maximalBlocks": len(maximal), "excludedSizes": []}
    tried, machine = 0, None

    def find(pool, size, limit):
        nonlocal tried
        for blocks in combinations(pool, size):
            if tried >= limit:
                break
            tried += 1
            found = _machine(blocks, model["initial"], decisions, updates)
            if found is not None:
                return found
        return None

    # First try a cheap constructive witness, reserving some budget for gaps.
    for size in range(lower, len(maximal) + 1):
        if tried >= budget // 2:
            break
        machine = find(maximal, size, budget // 2)
        if machine:
            break
    upper = len(machine["register"]) if machine else None
    # To rule out a size one must check ALL compatible groups. Covers may overlap.
    while lower <= len(valid) and lower != upper and tried + comb(len(valid), lower) <= budget:
        better = find(valid, lower, budget)
        if better is not None:
            machine, upper = better, lower
            break
        result["excludedSizes"].append({"size": lower, "checked": comb(len(valid), lower)})
        lower += 1
    if machine:
        result["reachablePairs"] = replay(model, rights, reached, sensor, notices, machine)
    return {**result, "tested": tried, "lower": lower, "upper": upper, "machine": machine,
            "status": "MINIMUM" if lower == upper else "BOUNDS"}
