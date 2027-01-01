"""Check obligation-state projections under a fixed two-field observation."""

from ..compatibility import certificate, projection
from ..compatibility.fixed import _as_design
from ..compatibility.schema import canonical, digest, named, need, validate
from .symmetry import transport


_FORBIDDEN = ["eq", ["read", "outcome", "breach"], ["lit", True]]
_FIELDS = {"empty": [], "count": ["count"], "live": ["live"], "holders": ["holders"]}


def _withhold(body, status, reason, **details):
    return {**body, **details, "status": status, "reason": reason, "invariant": "UNKNOWN",
            "projections": {name: {"status": status, "reason": reason, "invariant": "UNKNOWN"} for name in _FIELDS}}


def _admit(relation, request):
    need(type(relation) is dict and relation.get("kind") == "STEP_RELATION"
         and named(relation.get("sourceReceiptDigest")), "UNBOUND_SOURCE_RELATION")
    need(type(request) is dict and canonical(request.get("forbidden")) == canonical(_FORBIDDEN),
         "UNSUPPORTED_OBLIGATION_REQUIREMENT")
    need(request.get("initial") == ["state_0"] and request.get("unit") == "action"
         and request.get("actions") == [action["id"] for action in relation["actions"]]
         and request.get("environment") == relation["environment"], "QUOTIENT_SCOPE_DIFFERS")
    values = {}
    for state in relation["states"]:
        sid, value = state["id"], state["values"]
        need(type(value) is dict and set(value) == {"base", "live", "count"} and named(value["base"])
             and type(value["live"]) is list and type(value["count"]) is int, "UNSUPPORTED_OBLIGATION_STATE")
        need(value["count"] == len(value["live"]), "OBLIGATION_COUNT_MISMATCH")
        need(named(sid) and sid not in values, "INVALID_OBLIGATION_STATE_ID")
        values[sid] = value

    normalized, unresolved, breached = [], [], []
    for row in relation["rows"]:
        point = {key: row[key] for key in ("stateId", "actionId")}
        if row["sourceOutcome"] == "unknown":
            unresolved.append(point)
            continue
        need(row["sourceOutcome"] in ("normal-live", "caught-exception-live"), "UNSUPPORTED_SOURCE_EXIT")
        target = row["afterStateId"]
        need(named(target) and target in values
             and canonical(row["afterPrefix"]) == canonical(values[target]), "UNBOUND_OBLIGATION_SUCCESSOR")
        outcome = row["outcome"]
        need(type(outcome) is dict and outcome.get("kind") == "return" and type(outcome.get("breach")) is bool,
             "UNSUPPORTED_OBLIGATION_OBSERVATION")
        if outcome["breach"]:
            breached.append(point)
        # The design protocol requires an outcome kind. This constant carries no source distinction.
        observed = {"kind": "return", "breach": outcome["breach"], "count": values[target]["count"]}
        normalized.append({**row, "outcome": observed})
    return {**relation, "rows": normalized}, unresolved, breached


def _derive_holders(design):
    if any(type(debt) is not dict or not named(debt.get("holder"))
           for state in design["states"] for debt in state["values"]["live"]):
        return False
    for state in design["states"]:
        values = state["values"]
        state["values"] = {**values, "holders": sorted(debt["holder"] for debt in values["live"])}
    return True


def _witness(result, design, fields, transitions, values):
    aid = result["actionId"]
    endpoints = result["witness"]
    actual = []
    projected = []
    for endpoint in endpoints:
        [sid] = design["initial"]
        for step in endpoint["prefix"]:
            need(step["from"] == sid and step["option"] == "fixed" and step["branch"] == 0,
                 "QUOTIENT_WITNESS_PREFIX")
            sid = transitions[sid, step["action"]]["to"]
        need(sid == endpoint["stateId"], "QUOTIENT_WITNESS_ENDPOINT")
        branch = transitions[sid, aid]
        after = {field: values[branch["to"]][field] for field in fields}
        expected = [[{"outcome": branch["outcome"], "to": after, "bad": []}]]
        need(canonical(endpoint["offers"]) == canonical(expected), "QUOTIENT_WITNESS_OBSERVATION")
        actual.append(branch["outcome"])
        projected.append({field: values[sid][field] for field in fields})
    need(len(endpoints) == 2 and canonical(projected[0]) == canonical(projected[1])
         and canonical(endpoints[0]["offers"]) != canonical(endpoints[1]["offers"]), "QUOTIENT_WITNESS_DOES_NOT_DISTINGUISH")
    return {"suffix": [aid], "kind": "OBSERVATION" if actual[0] != actual[1] else "PROJECTED_SUCCESSOR"}


def _public_result(result):
    if result["status"] == "DISTINGUISHED":
        outputs = (endpoint["offers"] for endpoint in result["witness"])
    else:
        outputs = (offers for group in result.get("quotient", []) for offers in group["actions"].values())
    for offers in outputs:
        for branches in offers:
            for branch in branches:
                branch["outcome"] = {name: branch["outcome"][name] for name in ("breach", "count")}
    return result


def inspect_relation(relation, request, permutations=None):
    """Check strict reachable quotients of an admitted deterministic STEP table."""
    body = {"format": "sbs.obligation-quotient/1", "liveRuntime": "UNKNOWN", "observes": ["breach", "count"]}
    try:
        normalized, unresolved, breached = _admit(relation, request)
        body.update(sourceRef=relation["sourceReceiptDigest"], semanticRef=digest(relation), requirementRef=digest(request))
        if unresolved:
            return _withhold(body, "UNKNOWN", "INCOMPLETE_SOURCE_RELATION", sourceGaps=unresolved)
        design = _as_design(normalized, request)
        have_holders = _derive_holders(design)
        validate(design, [request])
    except (KeyError, TypeError, ValueError) as error:
        return _withhold(body, "UNKNOWN", "UNSUPPORTED_QUOTIENT_INPUT", detail=str(error))

    if breached:
        return _withhold(body, "NOT_PROVED", "BREACH_IN_CLOSED_RELATION", breached=breached)
    receipt = certificate.issue(design, [request])
    checked = certificate.check(design, [request], receipt)
    body.update(compatibility=receipt, compatibilityCheck=checked)
    policy = {(row["stateId"], row["actionId"]): row["option"] for row in receipt["proof"]["policy"]}
    transitions = {(row["stateId"], row["actionId"]): row["options"][0]["branches"][0] for row in design["rows"]}
    if receipt["status"] != "SAT" or policy != dict.fromkeys(transitions, "fixed"):
        return _withhold(body, "NOT_PROVED", "MISSING_TOTAL_SAFE_POLICY")

    values = {state["id"]: state["values"] for state in design["states"]}
    projections = {}
    for name, fields in _FIELDS.items():
        if name == "holders" and not have_holders:
            projections[name] = {"status": "UNKNOWN", "reason": "HOLDER_FIELD_UNAVAILABLE", "invariant": "UNKNOWN"}
            continue
        result = projection.inspect(design, [request], fields, receipt=receipt)
        if result["invariant"] != "ALL_FINITE_PREFIXES":
            return _withhold(body, "NOT_PROVED", "PROJECTION_CLOSURE_NOT_CHECKED")
        if result["status"] == "DISTINGUISHED":
            result["distinction"] = _witness(result, design, fields, transitions, values)
        projections[name] = _public_result(result)
    renamings = {label: transport(transitions, request["actions"], candidate)
                 for label, candidate in (permutations or {}).items()}
    return {**body, "status": "PROVED_CONDITIONAL", "invariant": "ALL_FINITE_PREFIXES",
            "projections": projections, "renamings": renamings}
