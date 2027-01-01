"""Compare requirements on one freshly issued, fully specified STEP relation."""
from ..feedback.flow import evaluate, program
from ..feedback.runtime import files
from ..feedback.solve import solve as evaluate_rule, validate_request
from .certificate import issue
from .schema import digest, need


def _as_design(relation, request):
    """This is a restriction to a fixed implementation, with no freedom to choose a reply."""
    states = [{**s, "enabled": request["actions"]} for s in relation["states"]]
    rows = []
    for row in relation["rows"]:
        need(row["sourceOutcome"] in ("normal-live", "caught-exception-live"), "INCOMPLETE_SOURCE_RELATION")
        branch = {"to": row["afterStateId"], "outcome": row["outcome"]}
        rows.append({"stateId": row["stateId"], "actionId": row["actionId"], "open": False,
                     "options": [{"id": "fixed", "branches": [branch]}]})
    return {"format": "sbs.design/1", "environment": relation["environment"], "unit": request["unit"],
            "initial": request["initial"], "states": states, "actions": relation["actions"], "rows": rows}


def evaluate_fixed(raw, requirements):
    need(2 <= len(requirements) <= 8, "FIXED_OPERAND_COUNT")
    first = requirements[0]
    for rule in requirements:
        validate_request(rule)
        need(all(rule[k] == first[k] for k in ("environment", "unit", "initial", "H", "actions")),
             "REQUIREMENT_SCOPE_MISMATCH")
    pins = files("src/compatibility/fixed.py")
    # No property-directed probing on this path. All rules see one and the same source snapshot.
    doc = evaluate(raw, first, 0)
    table = doc["relations"][doc["semanticRef"]]
    relation = {**table, "rows": [doc["rows"][ref] for ref in table["rows"]]}
    need(digest(relation) == doc["semanticRef"] and relation["sourceReceiptDigest"] == doc["sourceRef"]
         and digest(doc["source"]) == doc["sourceRef"], "FIXED_SOURCE_BINDING")
    gaps = [{k: row[k] for k in ("stateId", "actionId")} for row in relation["rows"]
            if row["sourceOutcome"] == "unknown"]
    scope = {k: first[k] for k in ("environment", "unit", "initial", "H", "actions")}
    body = {"format": "sbs.fixed-evaluation/1", "authority": "FIXED_SOURCE_RELATION", "liveRuntime": "UNKNOWN",
            "bridge": pins, "scope": scope, "requirementRefs": list(map(digest, requirements)),
            "sourceEvaluation": doc["seal"], "sourceRef": doc["sourceRef"], "semanticRef": doc["semanticRef"],
            "source": doc["source"], "work": doc["work"], "adapterWork": doc["adapterWork"],
            "sourceGaps": gaps}
    if gaps:
        # A hole in an implementation is not a choice offered to its designer.
        body.update(status="UNKNOWN", reason="INCOMPLETE_SOURCE_RELATION")
    else:
        results = [doc["stages"][-1]] + [evaluate_rule(relation, rule) for rule in requirements[1:]]
        design = _as_design(relation, first)
        certificate = issue(design, requirements)
        proof = certificate["proof"]
        need(proof["guaranteed"] == min(r["safeThrough"] for r in results), "FIXED_DEPTH_DISAGREES")
        status = {"SAT": "PROVED_CONDITIONAL", "UNSAT": "MODEL_COUNTEREXAMPLE", "UNKNOWN": "UNKNOWN"}
        verdict = status[certificate["status"]]
        if not certificate["gaps"]:
            expected = ("MODEL_COUNTEREXAMPLE" if any(r["status"] == "MODEL_COUNTEREXAMPLE" for r in results)
                        else "PROVED_CONDITIONAL")
            need(verdict == expected, "FIXED_STATUS_DISAGREES")
        keys = ("graphDigest", "status", "safeThrough", "bad", "unknown")
        body.update(status=verdict, design=design, compatibility=certificate,
                    perRule=[{k: result[k] for k in keys} for result in results])
    need(doc["checker"]["host"] == program() and pins == files(*pins), "PROGRAM_DRIFT")
    return {**body, "seal": digest(body)}
