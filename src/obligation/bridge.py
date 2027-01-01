"""Re-use the qualified source relation and its pointwise evidence ledger."""
from ..feedback.flow import evaluate, program
from ..feedback.ports import adapter
from ..feedback.runtime import PINS, digest
from ..feedback.solve import _relation_tables
from .machine import lower_ordered, need
from .pins import ORIGINS, read


def binding(case):
    if case == "storybook":
        from . import storybook
        return storybook
    if case == "ocr":
        from . import ocr
        return ocr
    raise ValueError("UNREVIEWED_CASE")


def discovery(cut):
    # Locate missing source rows only. The real monitor is compiled after lowering.
    return {"format": "sbs.evaluate/1", "unit": "action", "environment": cut.ENV,
            "role": "Expose the first unqualified source boundary", "actions": list(cut.ACTIONS),
            "initial": ["state_0"], "H": 100, "forbidden": ["lit", False]}


def capture(case):
    cut = binding(case)
    return evaluate(read(case), discovery(cut), 8)


def validate(case, doc):
    cut = binding(case)
    source = doc["source"]
    need(doc["format"] == "sbs.evaluation/1" and doc["liveRuntime"] == "UNKNOWN"
         and doc["seal"] == digest({k: v for k, v in doc.items() if k != "seal"}), "EVALUATION_SEAL")
    need(source["environment"] == cut.ENV and digest(source) == doc["sourceRef"]
         and digest(doc["ir"]) == source["irDigest"] == source["qualified"]["irDigest"]
         and source["sourceSHA"] == source["qualified"]["sourceSHA"] == ORIGINS[case][3]
         and doc["requirement"] == discovery(cut) and doc["requirementRef"] == digest(doc["requirement"]),
         "UNBOUND_SOURCE")
    need(doc["checker"] == {"rule": PINS, "host": program()}
         and source["adapter"] == adapter(cut.ENV).dependencies(), "STALE_ADAPTER")
    need(len(doc["stages"]) == 1 + len(doc["probes"]) and doc["budget"] == 8
         and doc["stages"][-1]["semanticRef"] == doc["semanticRef"], "INCOMPLETE_LEDGER")


def snapshot(doc, index):
    ref = doc["stages"][index]["semanticRef"]
    table = doc["relations"][ref]
    relation = {**table, "rows": [doc["rows"][k] for k in table["rows"]]}
    source = doc["sourceRef"]
    need(digest(relation) == ref and relation["sourceReceiptDigest"] == source
         and relation["environment"] == doc["source"]["environment"], "STALE_RELATION")
    states, actions, rows = _relation_tables(relation)
    need(list(actions) == doc["requirement"]["actions"] and states["state_0"]["values"] == doc["source"]["initial"],
         "SOURCE_DOMAIN_DRIFT")
    for row, rid in zip(relation["rows"], table["rows"]):
        before = states[row["stateId"]]["values"]
        act = actions[row["actionId"]]
        need(digest({"source": source, "before": before, "action": act, "row": row}) == rid, "ROW_REF")
    return relation, states, actions, rows


_STEP = ("journal", "afterPrefix", "sourceOutcome", "outcome")


def check_evidence(doc, index, previous, current):
    probe = doc["probes"][index - 1]
    ref = probe["evidenceRef"]
    event = {k: probe[k] for k in ("sourceRef", "before", "action", "missing", "prefixDigest", "evidence", "stepDigest")}
    need(digest(event) == ref and probe["sourceRef"] == doc["sourceRef"]
         and probe["selectedBy"] == doc["stages"][index - 1]["proofRef"], "STALE_PROBE")
    pos = probe["stateId"], probe["actionId"]
    _, old_states, old_actions, old_rows = previous
    _, states, actions, rows = current
    prior, resolved = old_rows[pos], rows[pos]
    need(old_actions == actions and all(states.get(k) == v for k, v in old_states.items())
         and all(rows.get(k) == row for k, row in old_rows.items() if k != pos), "UNRELATED_ROW_DRIFT")
    need(prior["sourceOutcome"] == "unknown" and resolved["sourceOutcome"] != "unknown"
         and probe["missing"] == prior["journal"][-1] and resolved["evidenceRef"] == ref
         and probe["before"] == states[pos[0]]["values"] and probe["action"] == actions[pos[1]]
         and digest({k: prior[k] for k in _STEP}) == probe["prefixDigest"]
         and digest({k: resolved[k] for k in _STEP}) == probe["stepDigest"], "PROBE_ROW_BINDING")
    ev = probe["evidence"]
    need(all(ev[k] == v for k, v in {
        "sourceSHA": doc["source"]["sourceSHA"], "sourceReceiptDigest": digest(doc["source"]["qualified"]),
        "irDigest": doc["source"]["irDigest"], "state": probe["before"], "action": probe["action"],
        "stepDigest": probe["stepDigest"], "partialDigest": probe["prefixDigest"]}.items()), "PROBE_BINDING")
    prefix = prior["journal"][:-1] + [{**probe["missing"], "outcome": ev["choice"]}]
    need(resolved["journal"][:len(prefix)] == prefix, "PROBE_PREFIX")


def stages(case, doc):
    validate(case, doc)
    cut, source = binding(case), doc["source"]
    previous = None
    for index in range(len(doc["stages"])):
        current = snapshot(doc, index)
        relation, states, actions, rows = current
        if previous:
            check_evidence(doc, index, previous, current)
        refs = {(p["stateId"], p["actionId"]): p["evidenceRef"] for p in doc["probes"][:index]}
        need(len(refs) == index and refs == {k: r["evidenceRef"] for k, r in rows.items()
                                             if r["evidenceRef"] is not None}, "UNQUALIFIED_EVIDENCE")
        effects = {}
        for (sid, aid), row in rows.items():
            events = cut.lower(states[sid]["values"], actions[aid], row, source["scope"])
            if hasattr(cut, "verify_positions"):
                cut.verify_positions(doc["ir"], row)
            effects[sid, aid] = lower_ordered(events, row, source["sourceSHA"])
        yield relation, effects
        previous = current
