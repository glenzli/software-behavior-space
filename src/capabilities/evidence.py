"""Cross-check two evidence studies on already admitted environment proofs."""

from copy import deepcopy
from itertools import combinations

from ..environment import check, contract, game, policy
from ..feedback.runtime import canonical, digest
from ..feedback.solve import validate_request
from ..obligation.certificate import ACCEPTED
from ..obligation.machine import need
from ..obligation.product import FORBIDDEN


def _sha(value):
    return type(value) is str and len(value) == 64 and all(c in "0123456789abcdef" for c in value)


def _proof(proof, case):
    required = {"format", "case", "request", "contract", "origin", "tools", "product", "baseline",
                "arena", "solution", "liveRuntime", "seal"}
    need(type(proof) is dict and required <= proof.keys() and proof["case"] == case
         and proof["format"] == "sbs.environment-proof/1" and proof["liveRuntime"] == "UNKNOWN",
         "WRONG_EVIDENCE_SCOPE")
    need(proof["seal"] == digest({k: v for k, v in proof.items() if k != "seal"}), "STALE_EVIDENCE_SEAL")
    request = proof["request"]
    clock = contract.validate(case, request)
    table, audit = proof["product"], proof["baseline"]
    binding, rule = audit["binding"], audit["rule"]
    need(type(binding) is dict and set(binding) == {"source", "effects", "grants", "deadline", "property"}
         and all(_sha(binding[k]) for k in ("source", "effects", "grants"))
         and canonical(binding["deadline"]) == canonical(clock["due"])
         and binding["property"] == clock["property"]
         and table["sourceReceiptDigest"] == digest(binding) and audit["relation"] == digest(table),
         "STALE_PRODUCT_BINDING")
    initial, rule_actions = validate_request(rule)
    arena = game.arena(table, request["H"], request["always"])
    need(canonical(arena) == canonical(proof["arena"]) and initial == [arena["initial"]]
         and rule_actions == arena["actions"] and rule["environment"] == table["environment"]
         and canonical(rule["forbidden"]) == canonical(FORBIDDEN) and rule["H"] == clock["H"],
         "STALE_ARENA_OR_MONITOR")
    check.verify(arena, proof["solution"])
    return table, arena


def _states(table):
    states = {s["id"]: s["values"] for s in table["states"]}
    by_value = {canonical(v): sid for sid, v in states.items()}
    need(len(states) == len(by_value), "AMBIGUOUS_STATE_VALUES")
    return states, by_value


def _position(row, values):
    res = row["journal"][0] if row["journal"] else None
    need(type(res) is dict and set(res) == {"sourceCell", "sourceOutcome"}, "MISSING_SOURCE_CELL")
    site = res["sourceCell"]
    need(type(site) is dict and set(site) == {"row", "stateId", "actionId"} and _sha(site["row"])
         and site["stateId"] == values["base"] and site["actionId"] == row["actionId"],
         "DIFFERENT_SOURCE_CELL")
    return site, res["sourceOutcome"]


def _lineage(prior, fresh):
    a, b = prior["origin"], fresh["origin"]
    anchors = ("kind", "ledger", "linearNames", "source")
    need(a["kind"] == "CONTROLLED_POINT_EVIDENCE" and a["ledger"] == ACCEPTED["storybook"]
         and canonical({k: a[k] for k in anchors}) == canonical({k: b[k] for k in anchors})
         and _sha(a["source"]["sourceSHA"]), "DIFFERENT_SOURCE_OR_LEDGER")
    need(canonical(prior["request"]) == canonical(fresh["request"])
         and canonical(prior["contract"]) == canonical(fresh["contract"])
         and canonical(prior["baseline"]["rule"]) == canonical(fresh["baseline"]["rule"])
         and canonical(prior["tools"]) == canonical(fresh["tools"]), "DIFFERENT_CLOCK_RULE_OR_TOOLS")
    old, new = a["probes"], b["probes"]
    need(type(a["stage"]) is int and a["stage"] == 3 and type(b["stage"]) is int and b["stage"] == 4
         and type(old) is list and type(new) is list and len(new) == 4 and len(old) == 3
         and all(_sha(ref) for ref in new) and len(set(new)) == len(new) and new[:-1] == old,
         "NOT_ONE_ADDED_PROBE")
    l, r = prior["baseline"]["binding"], fresh["baseline"]["binding"]
    need(l["grants"] == r["grants"] and l["source"] != r["source"] and l["effects"] != r["effects"],
         "WRONG_REFINEMENT_BINDING")
    return new[-1]


def _offers(proof, side):
    return {(sid, aid) for sid, options in proof["solution"][side]["layers"][-1].items() for aid in options}


def diff(prior, fresh):
    """Check the admitted Storybook stage 3→4 refinement, aligned by state values."""
    left, old_arena = _proof(prior, "storybook")
    right, new_arena = _proof(fresh, "storybook")
    reference = _lineage(prior, fresh)
    old_states, old_values = _states(left)
    new_states, new_values = _states(right)
    need(old_values.keys() == new_values.keys() and len(old_states) == 9
         and canonical(left["actions"]) == canonical(right["actions"]), "DIFFERENT_STATE_OR_ACTION_DOMAIN")
    matches = {sid: new_values[value] for value, sid in old_values.items()}
    reverse = {sid: old_sid for old_sid, sid in matches.items()}
    need(matches[old_arena["initial"]] == new_arena["initial"]
         and all(old_arena["required"][a] == new_arena["required"][b] for a, b in matches.items()),
         "DIFFERENT_CONTROL_AUTHORITY")
    new_rows = {(r["stateId"], r["actionId"]): r for r in right["rows"]}
    changed = {}
    source_sites = set()
    for old_row in left["rows"]:
        sid, aid = old_row["stateId"], old_row["actionId"]
        new_sid = matches[sid]
        new_row = new_rows[new_sid, aid]
        old_site, old_outcome = _position(old_row, old_states[sid])
        new_site, new_outcome = _position(new_row, new_states[new_sid])
        normalized = {**new_row, "stateId": sid, "afterStateId": reverse.get(new_row["afterStateId"])}
        old_edge, new_edge = old_arena["rows"][sid][aid], new_arena["rows"][new_sid][aid]
        if old_edge["kind"] != "unknown" or new_edge["kind"] == "unknown":
            need(canonical(old_row) == canonical(normalized), "UNRELATED_PRODUCT_ROW_DRIFT")
            continue
        prefix = old_row["journal"][1:]
        need(old_outcome == "unknown" and new_outcome in ("normal-live", "caught-exception-live")
             and old_site["row"] != new_site["row"]
             and old_row["environmentId"] == new_row["environmentId"]
             and canonical(prefix) == canonical(new_row["journal"][1:1 + len(prefix)]),
             "UNQUALIFIED_SOURCE_REFINEMENT")
        source_sites.add((old_site["stateId"], aid, old_site["row"], new_site["row"], new_outcome))
        need(new_edge["kind"] not in changed, "UNEXPECTED_RESOLVED_CONTEXTS")
        changed[new_edge["kind"]] = (sid, aid, new_row)

    need(len(source_sites) == 1 and set(changed) == {"pass", "bad"}, "NOT_ONE_SOURCE_CELL_TWO_CONTEXTS")
    state, action, old_row_digest, new_row_digest, source_outcome = next(iter(source_sites))
    old_lo, old_hi = (_offers(prior, side) for side in ("lower", "upper"))
    new_lo, new_hi = ({(reverse[sid], aid) for sid, aid in _offers(fresh, side)}
                      for side in ("lower", "upper"))
    need(prior["solution"]["status"] == fresh["solution"]["status"] == "SAT"
         and all(proof["solution"][side]["stable"]
                 for proof in (prior, fresh) for side in ("lower", "upper"))
         and (len(old_lo), len(old_hi), len(new_lo), len(new_hi)) == (29, 31, 30, 30)
         and old_lo < new_lo == new_hi < old_hi
         and new_lo - old_lo == {changed["pass"][:2]} and old_hi - new_hi == {changed["bad"][:2]},
         "OFFER_REFINEMENT_DIFFERS")
    paths, problem = policy._reachable(old_arena, prior["solution"]["lower"]["layers"][-1])
    need(problem is None and all(item[0] in paths for item in changed.values()), "NO_KNOWN_REPLAY_PREFIX")
    transitions = {}
    for kind, (sid, aid, row) in changed.items():
        transitions[kind] = {"priorStateId": sid, "freshStateId": matches[sid],
                             "stateValuesDigest": digest(old_states[sid]), "actionId": aid,
                             "word": paths[sid] + [aid], "prior": "unknown", "fresh": kind,
                             "reason": row["outcome"]["reason"]}
    return {"authority": "ARCHIVED_CONTROLLED_POINT_REFINEMENT", "liveRuntime": "UNKNOWN",
            "matchedStates": len(matches),
            "prior": {"seal": prior["seal"], "stage": 3, "status": "SAT", "lower": len(old_lo), "upper": len(old_hi)},
            "fresh": {"seal": fresh["seal"], "stage": 4, "status": "SAT", "lower": len(new_lo), "upper": len(new_hi)},
            "sourceCell": {"ledger": prior["origin"]["ledger"], "programSHA": prior["origin"]["source"]["sourceSHA"],
                           "evidenceRef": reference, "stateId": state, "actionId": action,
                           "priorRow": old_row_digest, "freshRow": new_row_digest, "outcome": source_outcome},
            "changes": [transitions["pass"], transitions["bad"]], "counterexample": transitions["bad"]}


def _control(arena, targets):
    changed = deepcopy(arena)
    changed["rows"][arena["initial"]].update(targets)
    solution = game.solve(changed)
    check.verify(changed, solution)
    return solution["status"]


def one_step(proof):
    """Report the actual Vox gap and solve model-only completions separately."""
    _, arena = _proof(proof, "vox")
    origin = proof["origin"]
    evidence = origin["evidence"]
    need(origin["kind"] == "STATIC_ONE_COMMAND" and evidence["authority"] == "CONDITIONAL_RUST_TOKEN_CUT"
         and type(evidence["horizon"]) is int and evidence["horizon"] == 1
         and evidence["liveRuntime"] == "UNKNOWN" and arena["H"] == 1
         and all(required == arena["actions"] for required in arena["required"].values()), "NOT_OFFICIAL_VOX_CUT")
    root = arena["initial"]
    rows = arena["rows"][root]
    known = [aid for aid in arena["actions"] if rows[aid]["kind"] == "pass"]
    unknown = [aid for aid in arena["actions"] if rows[aid]["kind"] == "unknown"]
    targets = {rows[aid]["to"] for aid in known}
    need(len(arena["rows"]) == 2 and len(known) == 8 and len(unknown) == 3
         and known == evidence["knownActions"] and unknown == evidence["unknownActions"]
         and arena["actions"] == evidence["auditActions"] and len(targets) == 1 and root not in targets
         and all(edge == {"kind": "unknown", "reason": "OUTSIDE_ONE_COMMAND_CUT"}
                 for sid in targets for edge in arena["rows"][sid].values())
         and proof["solution"]["status"] == "UNKNOWN", "WRONG_VOX_FRONTIER")
    target = next(iter(targets))
    passes = []
    for size in range(len(unknown) + 1):
        for selected in combinations(unknown, size):
            status = _control(arena, {aid: {"kind": "pass", "to": target} for aid in selected})
            need(status == ("SAT" if size == len(unknown) else "UNKNOWN"), "UNEXPECTED_PASS_CONTROL")
            passes.append({"assumedPass": list(selected), "status": status})
    failures = []
    for aid in unknown:
        status = _control(arena, {aid: {"kind": "bad", "reason": "HYPOTHETICAL_QUALIFIED_BREACH"}})
        need(status == "UNSAT", "UNEXPECTED_BAD_CONTROL")
        failures.append({"assumedBad": aid, "status": status})
    return {"horizon": 1, "mandatory": arena["actions"], "liveRuntime": "UNKNOWN",
            "actual": {"seal": proof["seal"], "authority": evidence["authority"], "status": "UNKNOWN",
                       "knownPass": known, "unknown": [{"actionId": a, "reason": rows[a]["reason"]} for a in unknown],
                       "winningTableStates": {side: len(proof["solution"][side]["layers"][-1])
                                              for side in ("lower", "upper")}},
            "controls": {"authority": "SYNTHETIC_CONTROL", "passSubsets": passes, "singleBad": failures,
                         "outsideCut": "UNCHANGED_UNKNOWN"}}
