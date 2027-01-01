"""Check a fixed supervisor or tighten authority on the existing finite arena."""
from ..environment import check, game, policy
from ..obligation import symmetry
from ..obligation.machine import need
from .observe import compare


def bind(model, rights):
    """One caller boundary. Absence is a domain assertion, never inferred from silence."""
    check._arena(model)
    need(model["H"] == "all", "STATIONARY_ONLY")
    need(type(rights) is dict and rights.keys() == model["rows"].keys(), "AUTHORITY_STATES")
    rows, required = {}, {}
    for sid, edges in model["rows"].items():
        local = rights[sid]
        need(type(local) is dict and local.keys() == edges.keys() and
             all(v in ("absent", "gate", "external") for v in local.values()), "OPEN_AUTHORITY")
        # Missing physical opportunities are unavailable, not counterexamples.
        # Encode as losing optional moves only inside the old total-table kernel.
        rows[sid] = {a: edge if local[a] != "absent" else {"kind": "bad", "reason": "NO_OPPORTUNITY"}
                     for a, edge in edges.items()}
        required[sid] = [a for a in model["actions"] if local[a] == "external"
                         or (local[a] == "gate" and a in model["required"][sid])]
    return {**model, "rows": rows, "required": required}


def synthesize(product, arena):
    result = game.solve(arena)
    need(check.verify(arena, result), "AUTHORITY_SOLUTION")
    summary = {"solution": result, "depth": {b: game.depth(arena, result[b]) for b in ("lower", "upper")}}
    if result["status"] == "SAT":
        replay = policy.summarize(product, arena, result["lower"]["layers"])
        need(replay["status"] == "CLOSED", "AUTHORITY_REPLAY")
        summary["reachable"] = replay["offeredFrom"]
    else:
        side = "upper" if result["status"] == "UNSAT" else "lower"
        summary["loss"] = game.loss(arena, result[side], side == "upper")
    return summary


def audit(product, model, rights, offers, views, notices):
    """Compare on enabled opportunities, retaining any loss of the original language."""
    arena = bind(model, rights)
    need(type(offers) is dict and offers.keys() <= model["rows"].keys(), "POLICY_STATES")
    masks = {}
    for sid in model["rows"]:
        allowed = offers.get(sid, [])
        need(type(allowed) is list and len(set(allowed)) == len(allowed)
             and set(allowed) <= set(model["actions"]), "POLICY_ACTIONS")
        masks[sid] = [a for a in model["actions"] if a in allowed and rights[sid][a] != "absent"]
    replay = policy.summarize(product, arena, [masks])
    if replay["status"] != "CLOSED":
        if replay.get("reason") == "MANDATORY":
            sid = model["initial"]
            for a in replay["prefix"]:
                sid = model["rows"][sid][a]["to"]
            replay["outsideGate"] = {a: model["rows"][sid][a] for a in replay["missing"]
                                     if rights[sid][a] == "external"}
        return replay

    reached = replay["offeredFrom"]
    removed = {sid: [a for a in offers[sid] if a not in masks[sid]] for sid in reached}
    views_checked = {k: compare(arena, rights, reached, labels, notices) for k, labels in views.items()}
    return {"status": "CLOSED", "offeredFrom": reached, "allowed": replay["allowed"],
            "originalLanguage": "PROJECTED_ONLY" if any(removed.values()) else "EXACT",
            "absentOffers": {s: a for s, a in removed.items() if a}, "views": views_checked}


def forced_gaps(arena):
    """No policy can avoid these prefixes. This need not find every useful probe."""
    queue = [arena["initial"]]
    paths = {queue[0]: []}
    gaps = []
    for sid in queue:
        for a in arena["required"][sid]:
            word = paths[sid] + [a]
            edge = arena["rows"][sid][a]
            if edge["kind"] == "unknown":
                gaps.append({"stateId": sid, "actionId": a, "word": word})
            elif edge["kind"] == "pass" and edge["to"] not in paths:
                paths[edge["to"]] = word
                queue.append(edge["to"])
    return gaps


def check_gate(arena, rights, solution, sensor, table):
    """Replay actual gate decisions independently of policy factorization."""
    need(check.verify(arena, solution) and solution["status"] == "SAT" and arena["H"] == "all",
         "NO_STABLE_SOLUTION")
    winner = solution["lower"]["layers"][-1]
    order = [arena["initial"]]
    for s in order:
        bits = table[sensor[s]]
        need(type(bits) is list and bits == [a for a in arena["actions"] if a in bits], "UNBOUND_GUARD_ACTION")
        moves = []
        for a in arena["actions"]:
            if rights[s][a] == "external" or rights[s][a] == "gate" and a in bits:
                moves.append(a)
        need(moves and moves == winner[s], "GUARD_MISMATCH")
        for a in moves:
            next_state = arena["rows"][s][a]["to"]
            if next_state not in order:
                order.append(next_state)
    need(set(table) == {sensor[s] for s in order}, "UNREACHED_GUARD_ENTRY")
    for key, bits in table.items():
        for a in bits:
            need(any(sensor[s] == key and rights[s][a] == "gate" for s in order), "UNTESTED_GUARD_BIT")
    return order


def transport(arena, rights, reached, views, renamings):
    """Transport the closed interface. Denial and absence have different outputs."""
    edges = {}
    for s, row in reached.items():
        for a in arena["actions"]:
            enabled = a in row["allow"]
            target = arena["rows"][s][a]["to"] if enabled else s
            need(target in reached, "UNCLOSED_TRANSPORT")
            edges[s, a] = {"to": target, "outcome": {
                "right": rights[s][a], "enabled": enabled, "count": len(row["allow"]),
                "sensor": views[s], "after": views[target]}}
    return {k: symmetry.transport(edges, arena["actions"], p) for k, p in renamings.items()}
