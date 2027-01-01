"""All inclusion-maximal languages for a fixed memoryless observation map."""
from ..obligation.machine import need
from .policy import _reachable


def _domain(model, observations):
    need(model["H"] == "all" and set(observations) == set(model["rows"])
         and all(type(x) is str and x for x in observations.values()), "OBSERVATION_SCOPE")
    required = {}
    for sid, obs in observations.items():
        choices = model["required"][sid]
        need(required.setdefault(obs, choices) == choices, "NONUNIFORM_AUTHORITY")
    identifiers = [[o, a] for o in sorted(required) for a in model["actions"] if a not in required[o]]
    return {tuple(x): i for i, x in enumerate(identifiers)}


def _masks(model, observations, ids, removed):
    return {s: [a for a in model["actions"] if ids.get((x, a)) not in removed]
            for s, x in observations.items()}


def _cuts(model, observations, ids, word, removed, kind):
    """Every narrower safe assignment must remove at least one move on this witness."""
    sid = model["initial"]
    candidates = set()
    for i, aid in enumerate(word):
        slot = ids.get((observations[sid], aid))
        if slot is not None:
            need(slot not in removed, "DISABLED_WITNESS")
            candidates.add(slot)
        step = model["rows"][sid][aid]
        if kind == "bad" and i + 1 == len(word):
            need(step["kind"] == "bad", "MISSING_BAD_EDGE")
            return sorted(candidates)
        need(step["kind"] == "pass", "INVALID_WITNESS_PREFIX")
        sid = step["to"]
    need(kind == "deadlock" and all(ids.get((observations[sid], a)) in removed for a in model["actions"]),
         "NOT_A_DEADLOCK")
    return sorted(candidates)


def _frontier(entries, actions):
    # For deterministic dynamics, language inclusion is exactly containment
    # of the reachable (observation,action) support of a stationary controller.
    maximal = []
    for support in sorted(set(entries), key=lambda s: (-len(s), sorted(s))):
        if any(support <= larger for larger in maximal):
            continue
        maximal.append(support)
    return [{"enabled": {o: [a for a in actions if (o, a) in support] for o in sorted({x for x, _ in support})}}
            for support in maximal]


def _support(paths, observations, masks):
    return frozenset((observations[s], a) for s in paths for a in masks[s])


def enumerate_masks(model, observations, *, budget=2048):
    if any(edge["kind"] == "unknown" for row in model["rows"].values() for edge in row.values()):
        return {"status": "UNKNOWN", "reason": "OPEN_RELATION"}
    ids = _domain(model, observations)
    pending = [frozenset()]
    tree, accepted = {}, []
    while pending:
        removed = pending.pop()
        if removed in tree:
            continue
        if len(tree) >= budget:
            return {"status": "UNKNOWN", "reason": "SEARCH_BUDGET", "examined": len(tree)}
        masks = _masks(model, observations, ids, removed)
        paths, failure = _reachable(model, masks)
        node = {"disabled": sorted(removed)}
        if not failure:
            node["kind"] = "safe"
            accepted.append(_support(paths, observations, masks))
        else:
            kind = "bad" if failure["status"] == "COUNTEREXAMPLE" else "deadlock"
            word = failure["word"] if kind == "bad" else failure["prefix"]
            node.update(kind=kind, word=word)
            for slot in _cuts(model, observations, ids, word, removed, kind):
                pending.append(removed | {slot})
        tree[removed] = node
    maximal = _frontier(accepted, model["actions"])
    return {"status": "SAT" if maximal else "UNSAT", "maximal": maximal, "optional": [list(pair) for pair in ids],
            "tree": list(tree.values())}


def verify(model, observations, result):
    """Elimination witnesses cover all continuations. No choice of a particular BFS is trusted."""
    ids = _domain(model, observations)
    need(result["optional"] == [list(pair) for pair in ids], "OBSERVATION_BINDING")
    nodes = {frozenset(n["disabled"]): n for n in result["tree"]}
    need(len(nodes) == len(result["tree"]), "REPEATED_SEARCH_NODE")
    expected, accepted = {frozenset()}, []
    for removed, node in nodes.items():
        need(removed <= set(ids.values()) and sorted(removed) == node["disabled"], "NOT_A_GUARD")
        if node["kind"] == "safe":
            masks = _masks(model, observations, ids, removed)
            paths, failure = _reachable(model, masks)
            need(failure is None, "UNSAFE_COARSE_POLICY")
            accepted.append(_support(paths, observations, masks))
        else:
            for slot in _cuts(model, observations, ids, node["word"], removed, node["kind"]):
                expected.add(removed | {slot})
    need(nodes.keys() == expected, "UNCOVERED_SEARCH_BRANCH")
    maximal = [{"enabled": item["enabled"]} for item in result["maximal"]]
    need(maximal == _frontier(accepted, model["actions"])
         and result["status"] == ("SAT" if accepted else "UNSAT"), "NONMAXIMAL_LANGUAGES")
    return True
