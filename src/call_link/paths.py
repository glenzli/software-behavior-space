"""Bind complete archived witnesses to native design rows, with no extra solver."""
from ..compatibility.schema import validate
from ..feedback.runtime import canonical, digest
from ..obligation.machine import need


def walk(design, requirements, witnesses):
    """Only closed single-response/single-branch finite paths are admitted here.

    Each witness gives the independently reconstructed initial state plus
    ordered (action, complete outcome, complete next-state value) triples.
    Reject more responses, open cells or omitted paths; never sample one
    favorable branch. The native compatibility checker handles verdicts.
    """
    scope = validate(design, requirements)
    need(scope["H"] == 2 and scope["unit"] == "action"
         and len(witnesses) == len(design["initial"]) > 0, "LINK_SCOPE")
    initial = {canonical(w["initial"]): w for w in witnesses}
    need(len(initial) == len(witnesses), "LINK_WITNESS_ALIAS")
    states = {row["id"]: row for row in design["states"]}
    rows = {(row["stateId"], row["actionId"]): row for row in design["rows"]}
    seen, used, result = set(), set(), []
    for start in design["initial"]:
        encoded = canonical(states[start]["values"])
        need(encoded in initial, "LINK_INITIAL_MISMATCH")
        w = initial.pop(encoded)
        at = start
        path = [start]
        refs = [digest(states[at]["values"])]
        edges = []
        need(0 < len(w["steps"]) <= scope["H"], "LINK_SEQUENCE")
        for action, outcome, next_values in w["steps"]:
            need(states[at]["enabled"] == [action], "LINK_MANDATORY_ACTION")
            row = rows[at, action]
            need(not row["open"] and len(row["options"]) == 1
                 and len(row["options"][0]["branches"]) == 1, "LINK_OPEN_RESPONSE")
            edge = row["options"][0]["branches"][0]
            target = edge["to"]
            need(canonical(edge["outcome"]) == canonical(outcome), "LINK_OUTCOME_MISMATCH")
            need(canonical(states[target]["values"]) == canonical(next_values), "LINK_INTERMEDIATE_MISMATCH")
            used.add((at, action))
            edges.append({"action": action, "row": digest(row), "outcome": digest(edge["outcome"])})
            at = target
            path.append(at)
            refs.append(digest(states[at]["values"]))
        need(not states[at]["enabled"], "LINK_NONTERMINAL")
        seen.update(path)
        result.append({"identity": w["identity"], "evidence": w["evidence"], "states": path,
                       "stateRefs": refs, "edges": edges, "binding": w["binding"],
                       "acceptedTerminal": w["accepted"]})
    need(not initial and seen == states.keys() and used == rows.keys(), "LINK_INCOMPLETE_COVERAGE")
    return result
