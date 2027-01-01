"""Order of diagnosis for a fixed-action interface. Hold the objective and clock constant."""
from ..environment import check, game, policy
from ..feedback.runtime import digest
from ..obligation.machine import need


def diagnose(model, possible=None):
    """The second arena may have more gate authority, never other effects or a different clock."""
    optimistic = model if possible is None else possible
    need(digest({**model, "required": optimistic["required"]}) == digest(optimistic)
         and all(set(optimistic["required"][s]) <= set(must) for s, must in model["required"].items()),
         "AUTHORITY_NOT_NESTED")
    need(model["H"] in ("all", 1), "UNSUPPORTED_DIAGNOSIS_HORIZON")
    low, high = game.solve(model), game.solve(optimistic)
    need(check.verify(model, low) and check.verify(optimistic, high), "BOUNDS_CHECK")
    root = model["initial"]
    weak, strong = low["lower"]["layers"][-1], high["upper"]["layers"][-1]
    need(all(s in strong and set(a) <= set(strong[s]) for s, a in weak.items()), "NONMONOTONE_BOUNDS")
    output = {"modelRef": digest(model), "optimisticRef": digest(optimistic),
              "depth": [game.depth(model, low["lower"]), game.depth(optimistic, high["upper"])]}
    if root not in strong:
        return {**output, "safety": "UNSAT", "next": "CHANGE_AUTHORITY_OR_REQUIREMENT",
                "optimisticLoss": game.loss(optimistic, high["upper"], True)}
    if root not in weak:
        if low["status"] == "UNSAT":
            next_step = "VERIFY_CONTROL_FIRST" if high["status"] == "SAT" else "VERIFY_CONTROL_AND_EFFECTS"
        else:
            next_step = "VERIFY_EFFECTS_OR_CONTROL" if high["status"] == "SAT" else "VERIFY_EFFECTS_FIRST"
        return {**output, "safety": "UNKNOWN", "next": next_step}
    if model["H"] == "all":
        paths, failure = policy._reachable(model, weak)
        need(not failure, "UNQUALIFIED_LOWER")
    else:
        paths = {root: []}
    gaps = [{"word": prefix + [a], "at": s, "event": a} for s, prefix in paths.items()
            for a in strong[s] if a not in weak[s]]
    return {**output, "safety": "SAT", "unresolvedMaximum": gaps,
            "next": "CLOSE_LANGUAGE_GAPS" if gaps else "CHECK_OBSERVABILITY"}
