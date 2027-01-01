"""Count fixed-length requested words, stopping at the first terminal event."""

from ..environment.check import _arena
from ..obligation.machine import need


_TERMINALS = ("bad", "unknown", "blocked")


def _allowed(table, states, actions, name):
    if table is None:
        return None
    need(type(table) is dict and table.keys() <= states.keys(), f"INVALID_CENSUS_{name}_STATES")
    alphabet = set(actions)
    offers = {}
    for sid, names in table.items():
        need(type(names) is list and len(names) <= len(actions)
             and all(type(aid) is str and aid in alphabet for aid in names), f"INVALID_CENSUS_{name}_ACTIONS")
        offers[sid] = frozenset(names)
        need(len(offers[sid]) == len(names), f"DUPLICATE_CENSUS_{name}_ACTION")
    return offers


def census(model, H, masks=None, *, support=None):
    """Partition all H-letter words over the arena's action alphabet.

    Optional support says which actions can occur. An unavailable letter stops
    before checking the guard mask. Explicit support must cover each visited
    state with a remaining letter, and the mask each such state with at least
    one supported action. A terminal prefix counts all its syntactic suffixes.
    Depth arrays start at step one and count full words. Witness ties use the
    arena's action order. This measures the given mask as an intervention.
    """
    need(type(H) is int and 0 <= H <= 100, "INVALID_CENSUS_HORIZON")
    initial, _, actions, rows, _ = _arena(model)
    offers = _allowed(masks, rows, actions, "MASK")
    physical = _allowed(support, rows, actions, "SUPPORT")
    alphabet = frozenset(actions)
    width = len(actions)
    terminals = _TERMINALS if physical is None else (*_TERMINALS, "unavailable")
    by_depth = {kind: [0] * H for kind in terminals}
    first = dict.fromkeys(terminals)

    # Insertion order tracks each state's least live prefix in action order.
    # Only that prefix is needed as a representative, but every word counts.
    live = {initial: (1, ())}
    for depth in range(1, H + 1):
        if not live:
            break
        successors = {}
        suffix_count = width ** (H - depth)
        for sid, (mass, prefix) in live.items():
            if physical is None:
                possible = alphabet
            else:
                need(sid in physical, "UNQUALIFIED_REACHABLE_SUPPORT")
                possible = physical[sid]
            if offers is None or not possible:
                allowed = alphabet
            else:
                need(sid in offers, "UNQUALIFIED_REACHABLE_MASK")
                allowed = offers[sid]
            for aid in actions:
                if aid not in possible:
                    kind, reason = "unavailable", "OUTSIDE_PHYSICAL_SUPPORT"
                elif aid not in allowed:
                    kind, reason = "blocked", "MASK_REJECTED"
                else:
                    edge = rows[sid][aid]
                    if edge["kind"] == "pass":
                        target = edge["to"]
                        if target in successors:
                            count, representative = successors[target]
                            successors[target] = count + mass, representative
                        else:
                            successors[target] = mass, (*prefix, aid)
                        continue
                    kind, reason = edge["kind"], edge["reason"]
                by_depth[kind][depth - 1] += mass * suffix_count
                if first[kind] is None:
                    witness = [*prefix, aid]
                    first[kind] = {"depth": depth, "prefix": witness, "word": witness + [actions[0]] * (H - depth),
                                   "stateId": sid, "actionId": aid, "reason": reason}
        live = successors

    counts = {"safe": sum(mass for mass, _ in live.values()), **{kind: sum(by_depth[kind]) for kind in terminals}}
    total = width ** H
    need(sum(counts.values()) == total, "CENSUS_PARTITION")
    return {"H": H, "total": total, **counts, "firstAtDepth": by_depth, "first": first}
