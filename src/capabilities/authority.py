"""Analyze hypothetical permission to withhold explicitly listed model actions."""

from itertools import combinations

from ..enforcement.domain import census
from ..environment import check, game
from ..feedback.runtime import digest


_STATUSES = ("UNSAT", "UNKNOWN", "SAT")


def _validate_slots(model, slots):
    check._arena(model)
    if type(slots) is not list or len(slots) > 8:
        raise ValueError("AUTHORITY_SLOT_LIMIT")
    seen = set()
    for slot in slots:
        if type(slot) is not list or len(slot) != 2 or any(type(value) is not str for value in slot):
            raise ValueError("INVALID_AUTHORITY_SLOT")
        sid, aid = slot
        if aid not in model["required"].get(sid, ()):
            raise ValueError("AUTHORITY_SLOT_NOT_MANDATORY")
        if (sid, aid) in seen:
            raise ValueError("DUPLICATE_AUTHORITY_SLOT")
        seen.add((sid, aid))


def _relax(model, slots):
    changes = {}
    for sid, aid in slots:
        changes.setdefault(sid, set()).add(aid)
    required = {
        sid: [aid for aid in actions if aid not in changes[sid]] if sid in changes else actions
        for sid, actions in model["required"].items()
    }
    return {**model, "required": required}


def _stationary(model, masks, horizon):
    counts = census(model, horizon, masks)
    if counts["bad"]:
        raise ValueError("AUTHORITY_CENSUS_ADMITS_BAD")
    root = model["initial"]
    reachable = {root}
    queue = [root]
    offers = unknown_offers = 0
    for sid in queue:
        for aid in masks[sid]:
            offers += 1
            edge = model["rows"][sid][aid]
            if edge["kind"] == "pass":
                target = edge["to"]
                if target not in reachable:
                    reachable.add(target)
                    queue.append(target)
            elif edge["kind"] == "unknown":
                unknown_offers += 1
    return counts["safe"], counts["unknown"], len(reachable), offers, unknown_offers


def _finite(model, layers, horizon):
    """Count prefixes of the full finite-horizon policy, using each remaining-step layer."""
    root = model["initial"]
    live = {root: 1}
    reached = {root}
    offers = set()
    unknown_offers = set()
    unknown_words = 0
    for depth in range(horizon):
        layer = layers[min(model["H"] - depth, len(layers)) - 1]
        successors = {}
        suffixes = len(model["actions"]) ** (horizon - depth - 1)
        for sid, mass in live.items():
            for aid in layer[sid]:
                offers.add((sid, aid))
                edge = model["rows"][sid][aid]
                if edge["kind"] == "pass":
                    target = edge["to"]
                    reached.add(target)
                    successors[target] = successors.get(target, 0) + mass
                elif edge["kind"] == "unknown":
                    unknown_offers.add((sid, aid))
                    unknown_words += mass * suffixes
                else:
                    raise ValueError("AUTHORITY_CENSUS_ADMITS_BAD")
        live = successors
    return sum(live.values()), unknown_words, len(reached), len(offers), len(unknown_offers)


def _measure(model, side, horizon):
    if model["initial"] not in side["layers"][-1]:
        return 0, 0, {"knownPrefixStates": 0, "stateActionOffers": 0, "unknownOffers": 0}
    if model["H"] == "all":
        safe, unknown, states, offers, gaps = _stationary(model, side["layers"][-1], horizon)
    else:
        safe, unknown, states, offers, gaps = _finite(model, side["layers"], horizon)
    return safe, unknown, {"knownPrefixStates": states, "stateActionOffers": offers, "unknownOffers": gaps}


def _opportunities(model, proof, horizon):
    known, lower_unknown, lower_support = _measure(model, proof["lower"], horizon)
    upper_known, upper_unknown, upper_support = _measure(model, proof["upper"], horizon)
    possible = upper_known + upper_unknown
    if lower_unknown or not known <= possible <= len(model["actions"]) ** horizon:
        raise ValueError("AUTHORITY_LANGUAGE_BOUNDS")
    return {"lower": known, "upper": possible, "upperUnknown": upper_unknown,
            "support": {"lower": lower_support, "upper": upper_support}}


def _loss(model, side, optimistic):
    """Retain the root rejection DAG, with one forcing blocker at a mandatory node."""
    losses = game.loss(model, side, optimistic)
    if losses is None:
        return None
    root = model["initial"]
    nodes = {}
    pending = [root]
    while pending:
        sid = pending.pop()
        if sid in nodes:
            continue
        loss = losses[sid]
        blocked = {aid: loss["blocked"][aid] for aid in model["actions"] if aid in loss["blocked"]}
        if loss["cause"] == "MANDATORY":
            aid = next(iter(blocked))
            blocked = {aid: blocked[aid]}
        nodes[sid] = {**loss, "blocked": blocked}
        pending.extend(detail["to"] for detail in reversed(list(blocked.values())) if "to" in detail)
    return {"root": root, "rank": losses[root]["rank"], "nodes": nodes}


def _summary(model, proof, horizon):
    return {
        "status": proof["status"],
        "proofRef": digest(proof),
        "opportunities": _opportunities(model, proof, horizon),
        "loss": {name: _loss(model, proof[name], name == "upper") for name in ("lower", "upper")},
    }


def _least(rows):
    if not rows:
        return None, []
    cost = rows[0][1]["cost"]
    return cost, [item for _, item in rows if item["cost"] == cost]


def analyze(model, slots, horizon=4):
    """Search at most 256 explicit mandatory-to-optional permissions.

    The arena's H is the winning objective. The measured word horizon is clipped
    to a finite objective. Lower wins require qualified pass outcomes. An
    optimistic unknown can preserve a possible win, with every suffix counted as
    a possible word after that unknown. Cost bounds are over declared slots.
    A null endpoint means the corresponding feasible family is empty.
    """
    _validate_slots(model, slots)
    if type(horizon) is not int or not 0 <= horizon <= 100:
        raise ValueError("INVALID_AUTHORITY_HORIZON")
    objective = model["H"]
    requested = horizon
    if objective != "all":
        horizon = min(horizon, objective)
    full = (1 << len(slots)) - 1
    decisions = [None] * (full + 1)
    counts = []
    minima = {"certified": [], "optimistic": []}
    baseline = all_granted = None

    for cost in range(len(slots) + 1):
        group = dict.fromkeys(_STATUSES, 0)
        for indices in combinations(range(len(slots)), cost):
            mask = sum(1 << index for index in indices)
            chosen = [list(slots[index]) for index in indices]
            candidate = _relax(model, chosen)
            proof = game.solve(candidate)
            check.verify(candidate, proof)
            status = proof["status"]
            decisions[mask] = status
            group[status] += 1
            if mask in (0, full):
                summary = _summary(candidate, proof, horizon)
                if mask == 0:
                    baseline = summary
                if mask == full:
                    all_granted = summary
            families = []
            for name, feasible in (("certified", status == "SAT"), ("optimistic", status != "UNSAT")):
                if feasible and not any(mask & smaller == smaller for smaller, _ in minima[name]):
                    families.append(name)
            if families:
                item = {"slots": chosen, "cost": cost, "status": status, "opportunities": _opportunities(candidate, proof, horizon)}
                for name in families:
                    minima[name].append((mask, item))
        counts.append({"cost": cost, **group})

    lower_cost, optimistic = _least(minima["optimistic"])
    upper_cost, certified = _least(minima["certified"])
    arena_ref = digest(model)
    return {
        "format": "sbs.capabilities.authority/1",
        "arenaRef": arena_ref,
        "slots": [list(slot) for slot in slots],
        "objective": objective,
        "horizon": horizon,
        "requestedHorizon": requested,
        "checked": len(decisions),
        "enumerationRef": digest({"arenaRef": arena_ref, "slots": slots, "statusByMask": decisions}),
        "countsByCost": counts,
        "baseline": baseline,
        "allGranted": all_granted,
        "minimumCost": {"lower": lower_cost, "upper": upper_cost},
        "minimum": {"certified": certified, "optimistic": optimistic},
        "inclusionMinimal": {name: [item for _, item in entries] for name, entries in minima.items()},
        "scope": {
            "authority": "hypothetical-mandatory-to-optional",
            "observation": "full-model-state",
            "language": "fixed-length action words from the initial state under the winning masks",
            "support": "stationary reachable offers for all, measured prefixes for finite objectives",
            "unknownUpper": "any suffix after the first optimistic unknown",
            "liveRuntime": "UNKNOWN",
        },
    }
