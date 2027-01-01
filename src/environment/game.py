"""Greatest allowed actions under a nonblocking requirement. No application semantics."""

from ..feedback.solve import _relation_tables
from ..obligation.machine import need


def arena(product, horizon, always):
    states, actions, rows = _relation_tables(product)
    mandatory = set(actions if always == "all" else always)
    need(mandatory <= actions.keys(), "UNADMITTED_MANDATORY_ACTION")
    table, required = {}, {}
    for sid, state in states.items():
        # With no outstanding duty the contract cannot exclude a new job.
        held = state["values"]["live"]
        required[sid] = [a for a in actions if not held or a in mandatory]
        table[sid] = {}
        for aid in actions:
            row = rows[sid, aid]
            result = row["outcome"]
            if row["sourceOutcome"] == "unknown":
                edge = {"kind": "unknown", "reason": result["reason"]}
            elif result["breach"]:
                edge = {"kind": "bad", "reason": result["reason"]}
            else:
                edge = {"kind": "pass", "to": row["afterStateId"]}
            table[sid][aid] = edge
    return {"H": horizon, "initial": "state_0", "actions": list(actions), "rows": table, "required": required}


def _iterate(model, optimistic):
    horizon = model["H"]
    domain = set(model["rows"])
    layers = []
    # At most |S| strict decreases and one final equality.
    limit = len(domain) + 1
    for _ in range(limit if horizon == "all" else min(horizon, limit)):
        offer = {}
        for sid in sorted(domain):
            row = model["rows"][sid]
            allowed = [a for a in model["actions"]
                       if row[a].get("to") in domain or (optimistic and row[a]["kind"] == "unknown")]
            if allowed and set(model["required"][sid]) <= set(allowed):
                offer[sid] = allowed
        layers.append(offer)
        if domain == offer.keys():
            return {"layers": layers, "stable": True}
        domain = set(offer)
    return {"layers": layers, "stable": False}


def solve(model):
    lower, upper = (_iterate(model, optimistic) for optimistic in (False, True))
    root = model["initial"]
    status = ("SAT" if root in lower["layers"][-1] else
              "UNSAT" if root not in upper["layers"][-1] else "UNKNOWN")
    return {"lower": lower, "upper": upper, "status": status}


def depth(model, side):
    """First finite loss, or the requested depth if no loss was forced."""
    for i, layer in enumerate(side["layers"]):
        if model["initial"] not in layer:
            return i
    return model["H"]


def loss(model, side, optimistic):
    """A local rejection graph, with strictly decreasing ranks back to terminal edges."""
    if model["initial"] in side["layers"][-1]:
        return None
    gone = {}
    for i, layer in enumerate(side["layers"], 1):
        for sid in sorted(set(model["rows"]) - set(layer) - set(gone)):
            blocked = {}
            for aid, edge in model["rows"][sid].items():
                if edge["kind"] == "pass":
                    target = edge["to"]
                    if target in gone and gone[target]["rank"] < i:
                        blocked[aid] = {"to": target, "lostAt": gone[target]["rank"]}
                elif not optimistic or edge["kind"] == "bad":
                    blocked[aid] = edge
            missing = [a for a in model["required"][sid] if a in blocked]
            need(missing or len(blocked) == len(model["actions"]), "LOSS_WITHOUT_CAUSE")
            gone[sid] = {"rank": i, "cause": "MANDATORY" if missing else "DEADLOCK",
                         "blocked": {a: blocked[a] for a in missing} if missing else blocked}
    return gone
