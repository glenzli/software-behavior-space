"""Match observed Set and Promise events to the old product, stopping on the first breach."""
from ..feedback.runtime import digest
from ..obligation.machine import need


def _classify(row, keys):
    kinds = [e["kind"] for e in row["events"]]
    if kinds == ["guard-denied"]:
        need(row["outcome"]["kind"] == "guard-rejected" and row["before"] == row["after"], "EFFECT_BEFORE_DENY")
        return "blocked", row["events"][0]["command"]
    writes = [e for e in row["events"] if e["kind"] in ("set.add", "set.delete")]
    if not writes:
        need(row["before"] == row["after"] and any(e["kind"] == "set.has" and e["held"]
                                                  for e in row["events"]), "UNEXPLAINED_STUTTER")
        if "promote-call" in kinds:
            need(row["outcome"] == {"kind": "throw", "reason": "studio.alreadyQueued"}, "BUSY_THROW")
            return "inner-busy", None
        need(row["outcome"] == {"kind": "return", "value": False}, "BUSY_RETURN")
        return "early-false", None
    need(len(writes) == 1 and keys[row["job"]] == writes[0]["key"], "WRONG_OWNER")
    if writes[0]["kind"] == "set.add":
        need(kinds.index("replace-jobs") < kinds.index("promote-call") < kinds.index("set.add")
             < kinds.index("capability-pending") and row["outcome"]["kind"] == "pending", "ADMISSION_ORDER")
        return "admitted", "start-" + row["job"]
    need(writes[0]["removed"] and kinds[0] in ("gate-resolve", "gate-reject")
         and kinds.index("set.delete") < kinds.index("settled"), "RELEASE_ORDER")
    # Collapse a rejection to an abort only for local release, never for platform cancellation.
    if kinds[0] == "gate-reject":
        need(kinds.index("set.delete") < kinds.index("replace-jobs")
             and row["outcome"] == {"kind": "return", "value": False}, "REJECT_ORDER")
        return "rejected", "abort-" + row["job"]
    return "fulfilled", "finish-" + row["job"]


def trace(proof, native, access, policy=None):
    source = proof["origin"]["source"]
    pin = source["qualified"]
    sample = native["source"]
    need(sample["revision"] == pin["origin"]["revision"] and sample["sha256"] == source["sourceSHA"]
         and sample["file"] == pin["file"] and sample["gitBlob"] == pin["origin"]["blob"]
         and sample["slices"]["promote"] == pin["slices"]["promote"] and sample["compiler"] == pin["compiler"],
         "CROSS_SOURCE_TRACE")
    keys = source["scope"]["keys"]
    model, product = proof["arena"], proof["product"]
    rows = {(r["stateId"], r["actionId"]): r for r in product["rows"]}
    state = model["initial"]
    last, terminal = None, None
    word, events = [], []
    for r in native["observations"]:
        need(last is None or last == r["before"], "RESET_DURING_REPLAY")
        last = r["after"]
        for snapshot in (r["before"], r["after"]):
            need(sorted(keys[k] for k in snapshot["pending"]) == snapshot["keys"], "HELD_KEY_MISMATCH")
        kind, a = _classify(r, keys)
        item = {"evidence": digest(r), "kind": kind, "label": a, "charged": False}
        events.append(item)
        if terminal is not None:
            item["outsideQuery"] = True
            continue
        if kind == "blocked":
            need(policy and access[state][a] == "gate" and a not in policy[state]["allow"], "DENIED_ALLOWED_EVENT")
            continue
        if a is None:
            need(kind == "early-false", "UNMAPPED_DIRECT_CALL")
            continue
        need(access[state][a] != "absent" and (policy is None or a in policy[state]["allow"]), "PROBE_ESCAPED_DOMAIN")
        row, edge = rows[state, a], model["rows"][state][a]
        need(edge["kind"] != "unknown", "UNQUALIFIED_STEP")
        after = row["journal"][-1]["prefix"] if edge["kind"] == "bad" else row["afterPrefix"]
        ages = {d["holder"]: d["age"] for d in after["live"]}
        need(sorted(ages) == last["pending"], "OBLIGATION_MISMATCH")
        item.update(charged=True, state=state, ages=ages, cell=row["journal"][0]["sourceCell"])
        word.append(a)
        if edge["kind"] == "bad":
            terminal = edge
        else:
            state = edge["to"]
    return {"ref": digest(native), "word": word, "terminal": terminal, "events": events}
