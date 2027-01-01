"""Tight command bounds on one unexpired generation in a closed, untimed product."""
from collections import deque

from ..feedback.solve import _relation_tables
from .machine import need


def _graph(product):
    states, actions, rows = _relation_tables(product)
    live = {sid: {d["birth"] for d in s["values"]["live"]} for sid, s in states.items()}
    need(not live["state_0"] and all("age" not in d for s in states.values() for d in s["values"]["live"]),
         "BOUND_NEEDS_UNTIMED_ROOT")
    path = {"state_0": []}
    queue = deque(path)
    keep = {}
    while queue:
        sid = queue.popleft()
        for birth in sorted(live[sid]):
            keep[sid, birth] = {}
        for aid in actions:
            edge = rows[sid, aid]
            need(edge["sourceOutcome"] == "normal-live" and edge["outcome"]["breach"] is False,
                 "BOUND_NEEDS_CLOSED_SAFE_GRAPH")
            target = edge["afterStateId"]
            if target not in path:
                path[target] = path[sid] + [aid]
                queue.append(target)
            # Same slot at both ends is insufficient: release then re-create
            # inside a step starts a new lifetime, even at the same source site.
            ended = {x["birth"] for x in edge["journal"][1:] if x["op"] in ("fulfil", "cancel")}
            for birth in live[sid] - ended:
                need(birth in live[target], "UNEXPLAINED_LOSS")
                keep[sid, birth][aid] = (target, birth)
    return keep, path, rows


def _derive(keep, path):
    # Remove sinks backwards. A residue has at least one staying move at every vertex.
    rank = {}
    remaining = set(keep)
    while remaining:
        sinks = [v for v in remaining if all(w in rank for w in keep[v].values())]
        if not sinks:
            break
        for v in sinks:
            rank[v] = 1 + max((rank[w] for w in keep[v].values()), default=0)
            remaining.remove(v)
    if not remaining:
        return {"status": "TIGHT_BOUND", "due": max(rank.values(), default=0),
                "ranks": [[*v, rank[v]] for v in sorted(rank)]}
    start = min(remaining, key=lambda v: (len(path[v[0]]), v))
    current = start
    position, word = {}, []
    while current not in position:
        position[current] = len(word)
        aid, current = next((aid, w) for aid, w in keep[current].items() if w in remaining)
        word.append(aid)
    i = position[current]
    return {"status": "NO_FINITE_BOUND", "prefix": path[start[0]] + word[:i], "cycle": word[i:],
            "stateId": current[0], "birth": current[1]}


def verify(product, proof):
    """Check local longest-path equations or replay a preserving loop. No sink removal here."""
    keep, _, rows = _graph(product)
    if proof["status"] == "TIGHT_BOUND":
        rank = {(sid, birth): n for sid, birth, n in proof["ranks"]}
        need(set(rank) == set(keep) and len(rank) == len(proof["ranks"]), "BOUND_COVERAGE")
        for v, successors in keep.items():
            need(type(rank[v]) is int and rank[v] == 1 + max((rank[w] for w in successors.values()), default=0),
                 "BOUND_EQUATION")
        need(type(proof["due"]) is int and proof["due"] == max(rank.values(), default=0), "BOUND_MAXIMUM")
    else:
        need(proof["status"] == "NO_FINITE_BOUND" and proof["cycle"], "BOUND_WITNESS")
        sid = "state_0"
        for aid in proof["prefix"]:
            sid = rows[sid, aid]["afterStateId"]
        need(sid == proof["stateId"] and (sid, proof["birth"]) in keep, "BOUND_ORIGIN")
        start = current = (sid, proof["birth"])
        for aid in proof["cycle"]:
            need(aid in keep[current], "BOUND_DISCHARGED")
            current = keep[current][aid]
        need(current == start, "BOUND_LOOP")
    return {"checked": True, "vertices": len(keep), "preservingEdges": sum(map(len, keep.values()))}


def analyze(product):
    keep, path, _ = _graph(product)
    proof = _derive(keep, path)
    return {**proof, "check": verify(product, proof)}
