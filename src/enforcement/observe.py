"""Can exact pre-call decisions factor through available information?"""
from collections import deque

from ..obligation.machine import named, need


def compare(arena, rights, reached, view, notices):
    """Sample the current sensor with the proposal. Only notices persist."""
    def decisions(s):
        return {a: a in reached[s]["allow"] for a in arena["actions"] if rights[s][a] == "gate"}

    def witness(s, t, left, right):
        if view[s] == view[t]:
            one, two = local[s], local[t]
            for a in one:
                if a in two and one[a] != two[a]:
                    return {"proposal": a, "sensor": view[s], "left": left, "right": right,
                            "leftAllow": one[a], "rightAllow": two[a]}
        return None

    states = list(reached)
    need(set(view) == set(arena["rows"]) and all(named(v) for v in view.values()), "INCOMPLETE_SENSOR")
    local = {s: decisions(s) for s in states}
    outputs = {}
    events = {}
    conflict = None
    for i, s in enumerate(states):
        for t in states[:i]:
            conflict = conflict or witness(s, t, reached[s]["prefix"], reached[t]["prefix"])
        outputs.setdefault(view[s], {}).update(local[s])
        events[s] = []
        for a in reached[s]["allow"]:
            label = notices[s][a]
            need(label is None or named(label), "INVALID_NOTICE")
            events[s].append((label, a, arena["rows"][s][a]["to"]))

    if conflict is None:
        # Missing proposals default to deny. Only co-enabled proposals
        # have to agree across states of a sensor class.
        table = {o: [a for a in arena["actions"] if bits.get(a)] for o, bits in outputs.items()}
        return {"memoryless": {"status": "EXACT", "table": table},
                "withNotices": {"status": "EXACT", "by": "CURRENT_SENSOR"}}

    root = arena["initial"]
    paths = {(root, root): ([], [])}
    queue = deque(paths)

    def visit(x, y, left, right):
        if (x, y) not in paths:
            paths[x, y] = left, right
            queue.append((x, y))

    fixed = {"status": "CONFLICT", **conflict}
    while queue:
        s, t = queue.popleft()
        l, r = paths[s, t]
        clash = witness(s, t, l, r)
        if clash:
            return {"memoryless": fixed, "withNotices": {"status": "CONFLICT", **clash}}
        # Silent moves may have unequal lengths. Never synchronize on time.
        for x, a, u in events[s]:
            if x is None:
                visit(u, t, l + [a], r)
            else:
                for y, b, v in events[t]:
                    if x == y:
                        visit(u, v, l + [a], r + [b])
        for y, b, v in events[t]:
            if y is None:
                visit(s, v, l, r + [b])
    return {"memoryless": fixed, "withNotices": {"status": "EXACT", "pairs": len(paths)}}
