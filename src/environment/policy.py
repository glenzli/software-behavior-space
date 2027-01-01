"""Forward replay of a proposed schedule. Offer counts are not traffic probabilities."""
from collections import Counter, deque
from itertools import combinations

from ..obligation.machine import need


def _partition(product, model, paths, masks, timed):
    # A policy can forget state only if both the offer and its updates factor.
    def view(state):
        fields = ("holder", "age") if timed else ("holder",)
        return sorted([[token.get(k) for k in fields] for token in state["values"]["live"]])
    values = {s["id"]: view(s) for s in product["states"]}
    groups = {}
    for sid, path in paths.items():
        key = tuple(map(tuple, values[sid]))
        if key in groups:
            other = groups[key]
            for aid in model["actions"]:
                reason = None
                if (aid in masks[sid]) != (aid in masks[other]):
                    reason = "OFFER"
                elif aid in masks[sid]:
                    a, b = (model["rows"][s][aid]["to"] for s in (sid, other))
                    if values[a] != values[b]:
                        reason = "SUCCESSOR"
                if reason:
                    return {"status": "DISTINGUISHED", "by": reason, "action": aid,
                            "left": {"word": paths[other], "allowed": masks[other]},
                            "right": {"word": path, "allowed": masks[sid]}}
        else:
            groups[key] = sid
    return {"status": "EXACT", "classes": len(groups)}


def _reachable(model, masks):
    root = model["initial"]
    paths, queue = {root: []}, deque([root])
    while queue:
        sid = queue.popleft()
        selected = masks[sid]
        missing = [a for a in model["required"][sid] if a not in selected]
        if not selected or missing:
            return paths, {"status": "INCOMPATIBLE", "reason": "MANDATORY" if missing else "DEADLOCK",
                           "prefix": paths[sid], "missing": missing}
        for aid in selected:
            edge = model["rows"][sid][aid]
            if edge["kind"] != "pass":
                return paths, {"status": "UNKNOWN" if edge["kind"] == "unknown" else "COUNTEREXAMPLE",
                               "reason": edge["reason"], "word": paths[sid] + [aid]}
            target = edge["to"]
            if target not in paths:
                paths[target] = paths[sid] + [aid]
                queue.append(target)
    return paths, None


def _counts(model, layers):
    h = 100 if model["H"] == "all" else model["H"]
    totals = {}
    live = {model["initial"]: 1}
    for i in range(h):
        allowed = layers[min(h - i, len(layers)) - 1]
        later = Counter()
        for sid, count in live.items():
            actions = allowed[sid]
            need(actions and set(model["required"][sid]) <= set(actions), "BLOCKING_POLICY")
            for aid in actions:
                edge = model["rows"][sid][aid]
                need(edge["kind"] == "pass", "UNSAFE_SCHEDULE")
                later[edge["to"]] += count
        live = later
        if i + 1 in (3, 10, h):
            totals[str(i + 1)] = str(sum(live.values()))
    return totals


def _residuals(model, paths, masks):
    """Minimize the prefix-closed command language. Denied words have no continuation."""
    def pair(x, y):
        return tuple(sorted((x, y)))

    pairs = list(combinations(sorted(paths), 2))
    words = {}
    while True:
        more = {}
        for x, y in pairs:
            if (x, y) in words:
                continue
            for a in model["actions"]:
                if (a in masks[x]) != (a in masks[y]):
                    more[x, y] = [a]
                    break
                if a in masks[x]:
                    target = pair(model["rows"][x][a]["to"], model["rows"][y][a]["to"])
                    if target in words:
                        more[x, y] = [a] + words[target]
                        break
        if not more:
            break
        words.update(more)
    classes = []
    for sid in paths:
        for group in classes:
            if pair(sid, group[0]) not in words:
                group.append(sid)
                break
        else:
            classes.append([sid])
    labels = {sid: i for i, group in enumerate(classes) for sid in group}

    def signature(sid):
        return {a: labels[model["rows"][sid][a]["to"]] for a in masks[sid]}

    def accepts(sid, word):
        for a in word:
            if a not in masks[sid]:
                return False
            sid = model["rows"][sid][a]["to"]
        return True

    for group in classes:
        need(all(signature(s) == signature(group[0]) for s in group), "NONCONGRUENT_MASK")
    witnesses = []
    for left, right in combinations(classes, 2):
        x, y = left[0], right[0]
        word = words[pair(x, y)]
        need(accepts(x, word) != accepts(y, word), "FALSE_DISTINCTION")
        witnesses.append({"from": [x, y], "suffix": word})
    return {"classes": classes, "witnesses": witnesses}


def summarize(product, model, layers):
    """A finite plan uses its remaining horizon. An unbounded plan is stationary."""
    masks = layers[-1]
    if model["H"] != "all":
        return {"status": "BOUNDED", "H": model["H"], "wordCounts": _counts(model, layers)}
    paths, failure = _reachable(model, masks)
    if failure:
        return failure
    return {"status": "CLOSED", "states": len(paths), "allowed": sum(len(masks[s]) for s in paths),
            "offeredFrom": {s: {"prefix": prefix, "allow": masks[s]} for s, prefix in paths.items()},
            "wordCounts": _counts(model, [masks]),
            "minimal": _residuals(model, paths, masks),
            "holders": _partition(product, model, paths, masks, False),
            "holdersAndAge": _partition(product, model, paths, masks, True)}


def window(product, model, width):
    """Charge every command to each surviving generation. Never hide an external choice."""
    # Windows are only compared on a closed product for the all-prefix question.
    # A time violation retains the real terminal prefix, not its syntactic self loop.
    masks = {s: [] for s in model["rows"]}
    for row in product["rows"]:
        state, aid = row["stateId"], row["actionId"]
        edge = model["rows"][state][aid]
        if edge["kind"] == "unknown" or edge["kind"] == "bad" and edge["reason"] != "DEADLINE_EXCEEDED":
            return {"status": "UNKNOWN", "reason": "NEEDS_COMPLETE_TIMED_EDGES"}
        after = row["journal"][-1]["prefix"] if edge["kind"] == "bad" else row["afterPrefix"]
        if width is None or all(d["age"] < width for d in after["live"]):
            masks[state].append(aid)
    return summarize(product, model, [masks])
