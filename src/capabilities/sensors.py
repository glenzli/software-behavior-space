"""Separate exact language preservation from the existence of a weaker safe rule."""
from itertools import combinations

from ..enforcement.domain import census
from ..enforcement.observe import compare
from ..environment import coarse, policy
from ..feedback.runtime import canonical, digest
from ..obligation.machine import need


def choices(costs):
    names = sorted(k for k, cost in costs.items() if cost is not None)
    need(len(names) <= 8, "SENSOR_BUDGET")
    return sorted((sum(costs[k] for k in choice), choice)
                  for n in range(len(names) + 1) for choice in combinations(names, n))


def read(values, names):
    return {sid: canonical([row[k] for k in names]) for sid, row in values.items()}


def exact(model, rights, reached, values, base, costs):
    """Every conflicting co-enabled decision induces one separation clause."""
    clauses = []
    for x, y in combinations(sorted(reached), 2):
        if any(values[x][k] != values[y][k] for k in base):
            continue
        for a in model["actions"]:
            if (rights[x][a] == rights[y][a] == "gate"
                    and (a in reached[x]["allow"]) != (a in reached[y]["allow"])):
                clauses.append({"states": [x, y], "proposal": a,
                                "choose": sorted(k for k in costs if values[x][k] != values[y][k])})
                break
    empty = {s: {a: None for a in row["allow"]} for s, row in reached.items()}
    minimal, checks = [], []
    for cost, picked in choices(costs):
        failed = next((i for i, c in enumerate(clauses) if not set(picked).intersection(c["choose"])), None)
        sensor = read(values, (*base, *picked))
        current = compare(model, rights, reached, sensor, empty)["memoryless"]
        need((current["status"] == "EXACT") == (failed is None), "SENSOR_CHECK")
        entry = {"features": list(picked), "cost": cost, "failedClause": failed}
        if failed is None:
            table = current["table"]
            for s, row in reached.items():
                actual = [a for a in model["actions"] if rights[s][a] == "external" or
                          rights[s][a] == "gate" and a in table[sensor[s]]]
                need(actual == row["allow"], "LOST_BEHAVIOR")
            if not any(set(x["features"]) <= set(picked) for x in minimal):
                minimal.append({**entry, "table": table})
        checks.append(entry)
    price = minimal[0]["cost"] if minimal else None
    return {"base": list(base), "clauses": clauses, "tested": len(checks), "subsets": checks,
            "inclusionMinimal": minimal, "minimumCost": price,
            "minimum": [x["features"] for x in minimal if x["cost"] == price],
            "status": "SAT" if minimal else "UNSAT_IN_VOCABULARY"}


def stationary(model, values, names):
    """Existence and maximal languages on a closed, uniform-authority interface."""
    labels = read(values, names)
    proof = coarse.enumerate_masks(model, labels, budget=4096)
    if proof["status"] == "UNKNOWN":
        return proof
    need(coarse.verify(model, labels, proof), "UNVERIFIED_SENSOR_SEARCH")
    policies = []
    for item in proof["maximal"]:
        masks = {s: item["enabled"].get(label, []) for s, label in labels.items()}
        paths, failure = policy._reachable(model, masks)
        need(failure is None, "INVALID_SENSOR_SCHEDULE")
        policies.append({"wordsH4": census(model, 4, masks)["safe"], "enabled": item["enabled"],
                         "reachableOffers": sum(len(masks[s]) for s in paths)})
    return {"status": proof["status"], "certificate": digest(proof), "examined": len(proof["tree"]),
            "classes": len(set(labels.values())), "maximal": policies}


def minimum(checks, ceiling, target):
    """The threshold is on one fixed, nonblocking policy. Never union its rivals."""
    wins = [item for item in checks if item["status"] == "SAT" and item["maxWordsH4"] >= target]
    best = wins[0]["cost"] if wins else None
    pending = [item for item in checks if item["status"] == "UNKNOWN" and target <= ceiling
               and (best is None or item["cost"] <= best)]
    lower = pending[0]["cost"] if pending else best
    status = ("EXCEEDS_FULL_INFORMATION" if target > ceiling else "SAT" if wins else "UNKNOWN" if pending
              else "UNSAT_IN_VOCABULARY")
    return {"minimumWordsH4": target, "cost": {"lower": lower, "upper": best}, "status": status,
            "cheapestProven": [x["features"] for x in wins if x["cost"] == best],
            "tiesComplete": not pending, "pending": [x["features"] for x in pending]}


def capacity(model, reached, values, exact_readings, target):
    """Use the certified greatest policy to bound the fixed four-letter objective."""
    need(model["H"] == "all", "DRIVER_ONLY")
    # Validate the coarsest offered reading; every candidate adds fields to it.
    # The native coarse kernel permits mandatory actions when their lists agree
    # within each observation class, and keeps them out of the suppressible slots.
    coarse._domain(model, read(values, exact_readings["base"]))
    masks = {s: row["allow"] for s, row in reached.items()}
    paths, failure = policy._reachable(model, masks)
    need(failure is None and paths.keys() == reached.keys(), "UNQUALIFIED_DRIVER_POLICY")
    full = census(model, 4, masks)
    ceiling = full["safe"]
    need(full["bad"] == full["unknown"] == 0, "DRIVER_ONLY")
    cap, checks, steps = None, [], []
    for subset in exact_readings["subsets"]:
        cost = subset["cost"]
        if cap is not None and cost > cap:
            break
        features = subset["features"]
        if subset["failedClause"] is None:
            answer = {"status": "SAT", "maxWordsH4": ceiling, "witness": "exactSnapshots"}
        else:
            answer = stationary(model, values, exact_readings["base"] + features)
            if answer["status"] == "SAT":
                n = max(p["wordsH4"] for p in answer["maximal"])
                need(n <= ceiling, "OUTSIDE_GREATEST_POLICY")
                answer.update(maxWordsH4=n, witness="maximal")
        checks.append({"features": features, "cost": cost, **answer})
        if answer.get("maxWordsH4") == ceiling:
            cap = cost
    # Ascending price order. Unknown competitors can only improve a lower
    # bound up to the full-information ceiling, never establish a new optimum.
    lower, open_budget = None, False
    for price in sorted({x["cost"] for x in checks}):
        group = [x for x in checks if x["cost"] == price]
        open_budget |= any(x["status"] == "UNKNOWN" for x in group)
        sizes = [x["maxWordsH4"] for x in group if x["status"] == "SAT"]
        if sizes and (lower is None or max(sizes) > lower):
            lower = max(sizes)
        upper = ceiling if open_budget else lower
        if not steps or (lower, upper) != (steps[-1]["lower"], steps[-1]["upper"]):
            steps.append({"budget": price, "lower": lower, "upper": upper})
    return {"base": exact_readings["base"], "totalH4": full["total"], "ceiling": ceiling,
            "frontier": steps, "checked": checks, "goal": minimum(checks, ceiling, target)}
