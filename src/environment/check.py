"""Verify local recurrences in a finite environment-qualification certificate."""


def _need(condition, message):
    if not condition:
        raise ValueError(message)


def _name(value):
    return type(value) is str and bool(value)


def _object(value, keys):
    return type(value) is dict and set(value) == keys


def _arena(arena):
    _need(_object(arena, {"initial", "H", "actions", "rows", "required"}), "invalid arena fields")
    initial, horizon = arena["initial"], arena["H"]
    _need(type(initial) is str and initial == "state_0", "invalid initial state")
    _need(type(horizon) is int and 1 <= horizon <= 100 or type(horizon) is str and horizon == "all",
          "invalid horizon")

    actions, rows, required = arena["actions"], arena["rows"], arena["required"]
    _need(type(actions) is list and 1 <= len(actions) <= 16 and all(_name(a) for a in actions),
          "invalid action alphabet")
    alphabet = set(actions)
    _need(len(alphabet) == len(actions), "duplicate action")
    _need(type(rows) is dict and 1 <= len(rows) <= 64 and initial in rows
          and all(_name(sid) for sid in rows), "invalid state table")
    _need(_object(required, set(rows)), "incomplete required-action table")

    for sid, moves in rows.items():
        _need(_object(moves, alphabet), "non-total action table")
        obligations = required[sid]
        _need(type(obligations) is list and len(obligations) <= len(actions)
              and all(_name(a) for a in obligations), "invalid required actions")
        _need(obligations == [aid for aid in actions if aid in obligations], "required actions out of order or unknown")
        for edge in moves.values():
            _need(type(edge) is dict and _name(edge.get("kind")), "invalid edge")
            if edge["kind"] == "pass":
                _need(_object(edge, {"kind", "to"}) and _name(edge["to"]) and edge["to"] in rows,
                      "invalid pass target")
            else:
                _need(edge["kind"] in ("bad", "unknown") and _object(edge, {"kind", "reason"})
                      and _name(edge["reason"]), "invalid terminal edge")
    return initial, horizon, actions, rows, required


def _bound(side, horizon, actions, rows, required, *, optimistic):
    _need(_object(side, {"layers", "stable"}) and type(side["stable"]) is bool, "invalid bound fields")
    layers = side["layers"]
    limit = len(rows) + 1 if horizon == "all" else min(horizon, len(rows) + 1)
    _need(type(layers) is list and 1 <= len(layers) <= limit, "invalid number of layers")

    states = set(rows)
    previous = states
    for index, layer in enumerate(layers):
        _need(type(layer) is dict and len(layer) <= len(states) and all(_name(sid) and sid in states for sid in layer),
              "layer contains an unregistered state")
        for sid, moves in rows.items():
            allowed = []
            for aid in actions:
                edge = moves[aid]
                if (edge["kind"] == "pass" and edge["to"] in previous
                        or optimistic and edge["kind"] == "unknown"):
                    allowed.append(aid)
            winning = bool(allowed) and all(aid in allowed for aid in required[sid])
            if winning:
                offered = layer.get(sid)
                _need(type(offered) is list and len(offered) == len(allowed)
                      and all(_name(aid) for aid in offered) and offered == allowed,
                      "layer does not give the exact admissible actions")
            else:
                _need(sid not in layer, "non-winning state in layer")

        current = set(layer)
        stable = current == previous
        _need(not stable or index == len(layers) - 1, "layers continue past first stability")
        previous = current
    _need(side["stable"] == stable, "incorrect stability flag")
    _need(stable or horizon != "all" and len(layers) == horizon, "layers end before the horizon or stability")
    return previous


def verify(arena, proof):
    """Return True exactly when the certificate checks against the stated arena."""
    initial, horizon, actions, rows, required = _arena(arena)
    _need(_object(proof, {"lower", "upper", "status"}), "invalid proof fields")
    lower = _bound(proof["lower"], horizon, actions, rows, required, optimistic=False)
    upper = _bound(proof["upper"], horizon, actions, rows, required, optimistic=True)
    status = "SAT" if initial in lower else "UNSAT" if initial not in upper else "UNKNOWN"
    _need(type(proof["status"]) is str and proof["status"] == status, "incorrect status")
    return True
