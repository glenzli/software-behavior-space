"""Structural cover of a finite inclusion lattice by checked monotone cones.

The caller must supply a separately admitted *optional* extension premise.
Only a split tree is checked here, never the full power set. Uncovered cubes
are ignorance, not infeasibility.
"""
from ..obligation.machine import need

LIMIT = 24
MAX_NODES = 65535


def _mask(value, full):
    need(type(value) is int and 0 <= value <= full, "FRONTIER_MASK")
    return value


def subset(x, y):
    return x & y == x


def fronts(names, positive, negative):
    need(type(names) is list and 0 < len(names) <= LIMIT
         and all(type(x) is str and x for x in names)
         and len(set(names)) == len(names), "CAPABILITY_NAMES")
    full = (1 << len(names)) - 1
    for group in (positive, negative):
        need(type(group) is list and len(group) <= 2048, "FRONTIER_LIST")
        for value in group:
            _mask(value, full)
        need(group == sorted(set(group)), "FRONTIER_ORDER")
        need(not any(subset(a, b) or subset(b, a) for i, a in enumerate(group)
                     for b in group[i + 1:]), "NOT_ANTICHAIN")
    need(not any(subset(a, b) for a in positive for b in negative), "NONMONOTONE_BOUNDARY")
    return full


def _available(full, t, f, positive, negative):
    up = full ^ f
    return [p for p in positive if subset(p, up)], [n for n in negative if subset(t, n)]


def build(names, positive, negative):
    full = fronts(names, positive, negative)
    nodes = 0

    def split(t, f):
        nonlocal nodes
        nodes += 1
        need(nodes <= MAX_NODES, "COVER_BUDGET")
        hi = full ^ f
        for p in positive:
            if subset(p, t):
                return {"kind": "SAT", "by": p}
        for n in negative:
            if subset(hi, n):
                return {"kind": "UNSAT", "by": n}
        pos, neg = _available(full, t, f, positive, negative)
        if not pos and not neg:
            return {"kind": "UNCOVERED"}
        # Split on the bit affecting most remaining cones; tie by domain order.
        choices = [(sum(bool(p & (1 << i)) for p in pos) +
                    sum(not (n & (1 << i)) for n in neg), -i, 1 << i)
                   for i in range(len(names)) if not (t | f) & (1 << i)]
        need(choices and max(choices)[0] > 0, "COVER_INVARIANT")
        _, _, bit = max(choices)
        return {"kind": "split", "bit": bit, "without": split(t, f | bit), "with": split(t | bit, f)}

    return split(0, 0)


def verify(names, positive, negative, tree, costs):
    """Independent local rule checker, not a second coverage generator.

    Every path denotes a subcube [true, full minus false]. Binary splits partition
    that subcube. Each classified leaf is contained in one certified cone.
    Uncovered leaves must have no intersection with either certified family.
    """
    full = fronts(names, positive, negative)
    need(type(costs) is dict and set(costs) == set(names)
         and all(type(c) is int and 0 <= c <= 10000 for c in costs.values()), "CAPABILITY_COSTS")
    price = lambda mask: sum(costs[n] for i, n in enumerate(names) if mask & (1 << i))
    stats = {"SAT": 0, "UNSAT": 0, "UNCOVERED": 0, "nodes": 0, "splits": 0, "leaves": 0,
             "leafChecks": 0}
    missing = []

    def visit(node, t, f):
        stats["nodes"] += 1
        need(stats["nodes"] <= MAX_NODES and type(node) is dict, "COVER_BUDGET_OR_NODE")
        kind = node.get("kind")
        if kind == "split":
            need(set(node) == {"kind", "bit", "without", "with"}, "COVER_SPLIT_FIELDS")
            bit = _mask(node["bit"], full)
            need(bit and bit & (bit - 1) == 0 and not (t | f) & bit, "COVER_SPLIT_BIT")
            stats["splits"] += 1
            visit(node["without"], t, f | bit)
            visit(node["with"], t | bit, f)
            return
        hi = full ^ f
        mass = 1 << (len(names) - (t | f).bit_count())
        if kind == "SAT" or kind == "UNSAT":
            need(set(node) == {"kind", "by"}, "COVER_LEAF_FIELDS")
            by = _mask(node["by"], full)
            stats["leafChecks"] += 1
            need((by in positive and subset(by, t)) if kind == "SAT" else
                 (by in negative and subset(hi, by)), "COVER_WRONG_CONE")
        else:
            need(kind == "UNCOVERED" and set(node) == {"kind"}, "COVER_LEAF_KIND")
            stats["leafChecks"] += len(positive) + len(negative)
            need(not any(subset(p, hi) for p in positive) and
                 not any(subset(t, n) for n in negative), "COVER_HIDES_CERTIFIED_REGION")
            missing.append({"mustInclude": t, "mayInclude": hi, "packages": mass, "minimumCost": price(t)})
        stats[kind] += mass
        stats["leaves"] += 1

    visit(tree, 0, 0)
    need(sum(stats[key] for key in ("SAT", "UNSAT", "UNCOVERED")) == 1 << len(names), "COVER_MASS")
    complete = stats["UNCOVERED"] == 0
    upper = min((price(m) for m in positive), default=None)
    possible = [m["minimumCost"] for m in missing] + ([] if upper is None else [upper])
    lower = min(possible, default=None)
    # Deliberately refuse exact optimality while any region is unqualified,
    # even if nonnegative costs suggest the incomplete region is expensive.
    return {"status": "COMPLETE" if complete else "INCOMPLETE", **stats,
            "uncovered": missing,
            "cost": {"lower": lower, "upper": upper, "exactOptimum": upper if complete else None,
                     "minimumInclusionGenerators": [m for m in positive if price(m) == upper],
                     "tiesComplete": complete and all(c > 0 for c in costs.values())},
            "infeasible": complete and upper is None}


def necessity(names, negative):
    """Each maximal infeasible N yields the positive clause S intersects C\\N."""
    full = fronts(names, [], negative)
    return [[n for i, n in enumerate(names) if (full ^ m) & (1 << i)] for m in negative]
