"""Product of a finite source relation with the outstanding-effects monitor."""
from ..feedback.relation import Relation
from ..feedback.runtime import digest
from ..feedback.solve import _relation_tables, solve
from .machine import advance, need

FORBIDDEN = ["eq", ["read", "outcome", "breach"], ["lit", True]]


def validate(request):
    need(type(request) is dict and set(request) == {"format", "property", "H", "due"}
         and request["format"] == "sbs.obligation/1" and request["property"] == "matched-close"
         and type(request["H"]) is int and 0 <= request["H"] <= 100, "OBLIGATION_REQUEST")
    due = request["due"]
    need(due is None or type(due) is int and 0 <= due <= 8, "DEADLINE_RANGE")


def lift(source, effects, request, grants=None):
    validate(request)
    grants = {} if grants is None else grants
    states, actions, rows = _relation_tables(source)
    need(set(rows) == set(effects) and "state_0" in states, "INCOMPLETE_MAPPING")
    binding = {"source": digest(source), "effects": digest([[*k, effects[k]] for k in sorted(effects)]),
               "grants": digest(grants), "deadline": request["due"], "property": request["property"]}

    def step(state, action):
        cell = state["base"], action["id"]
        row = rows[cell]
        missing = None
        if row["sourceOutcome"] == "unknown":
            missing = row["outcome"]["reason"]
            need(type(missing) is str and missing, "UNQUALIFIED_GAP")
        site = {"row": digest(row), "stateId": cell[0], "actionId": cell[1]}
        run = advance(state["live"], effects[cell], site=site, grants=grants,
                      deadline=request["due"], missing=missing)
        journal = [{"sourceCell": site, "sourceOutcome": row["sourceOutcome"]}, *run["journal"]]
        prefix = {"base": row["afterStateId"] if run["status"] == "pass" else None,
                  "live": run["live"], "count": len(run["live"])}
        if run["status"] == "unknown":
            return {"sourceOutcome": "unknown", "afterPrefix": prefix, "journal": journal,
                    "outcome": {"kind": "unknown", "reason": run["reason"]}}
        breach = run["status"] == "bad"
        # The existing monitor ends on a bad edge. Its syntactic self-loop
        # target cannot be used for continuation. Keep the actual cut in journal.
        if breach:
            journal.append({"failure": run["reason"], "prefix": prefix})
        return {"sourceOutcome": "normal-live", "afterPrefix": state if breach else prefix,
                "journal": journal, "outcome": {"kind": "return", "breach": breach, "reason": run["reason"]}}

    env = "obligation/" + source["environment"]
    product = Relation(digest(binding), {"base": "state_0", "live": [], "count": 0},
                       source["actions"], step, environment=env).snapshot()
    rule = {"format": "sbs.evaluate/1", "unit": "action", "initial": ["state_0"],
            "environment": env, "H": request["H"], "actions": list(actions), "forbidden": FORBIDDEN,
            "role": "No unmatched discharge, abandoned responsibility or exceeded declared deadline"}
    return binding, product, rule


def witness(product, result, kind):
    word = result[kind]["word"]
    if not word:
        return None
    _, _, rows = _relation_tables(product)
    state, path = "state_0", []
    for i, aid in enumerate(word):
        row = rows[state, aid]
        outcome = row["outcome"]
        terminal = "unknown" if outcome["kind"] == "unknown" else "bad" if outcome["breach"] else "pass"
        need(terminal == (kind if i == len(word) - 1 else "pass"), "WITNESS_MISMATCH")
        path.append({"state": state, "action": aid, "observed": row["journal"], "outcome": outcome,
                     "remaining": row["journal"][-1]["prefix"] if terminal == "bad" else row["afterPrefix"]})
        state = row["afterStateId"]
    return path


def evaluate(source, events, request, grants=None):
    binding, product, rule = lift(source, events, request, grants)
    result = solve(product, rule)
    return product, {"binding": binding, "relation": digest(product), "rule": rule, "result": result,
                     "states": len(product["states"]), "rows": len(product["rows"]),
                     "traces": {k: witness(product, result, k) for k in ("bad", "unknown")}}
