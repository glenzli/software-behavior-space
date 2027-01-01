"""Check a conservation equation on every passing product edge, independently of search."""
from collections import Counter

from ..feedback.runtime import digest
from .machine import KEY, need


def _index(record, holder):
    return (record["birth"], *(record[k] for k in KEY), holder)


def _read(value):
    live = value["live"]
    need(len(live) == value["count"] == len({d["birth"] for d in live}), "COUNT_DRIFT")
    return Counter(_index(d, d["holder"]) for d in live)


def balance(relation):
    # Positive and negative terms retain their signs. Counter subtraction
    # alone truncates negative entries, which would hide a second discharge.
    states = {s["id"]: s["values"] for s in relation["states"]}
    checked, counts = 0, Counter()
    for row in relation["rows"]:
        if row["sourceOutcome"] == "unknown" or row["outcome"]["breach"]:
            continue
        before = states[row["stateId"]]
        after = states[row["afterStateId"]]
        expected = _read(before)
        pending = Counter(d["birth"] for d in before["live"] if d["delivery"] == "pending")
        site = row["journal"][0]["sourceCell"]
        need(site["stateId"] == before["base"] and site["actionId"] == row["actionId"], "CAUSE_LOCATION")
        for item in row["journal"][1:]:
            op = item["op"]
            counts[op] += 1
            if op in ("quiet", "close"):
                need(all(not n or op == "close" and slot[-1] != item["actor"]
                         for slot, n in expected.items()), "UNCLOSED")
                continue
            slot = _index(item, item["actor"])
            if op == "create":
                source = {k: v for k, v in item.items() if k != "birth"}
                need(item["birth"] == digest([site, source]) and not expected[slot], "BIRTH_MISMATCH")
                expected[slot] += 1
            else:
                need(expected[slot] == 1, "UNMATCHED_ACTOR")
                if op in ("dispatch", "deliver"):
                    pending[item["birth"]] += 1 if op == "dispatch" else -1
                    need(0 <= pending[item["birth"]] <= 1, "DELIVERY_BALANCE")
                if op in ("fulfil", "cancel"):
                    need(pending[item["birth"]] == 0, "PREMATURE_RELEASE")
                if op in ("transfer", "fulfil", "cancel"):
                    expected[slot] -= 1
                if op == "transfer":
                    expected[_index(item, item["to"])] += 1
        need(expected == _read(after), "OBLIGATION_BALANCE")
        need(pending == Counter(d["birth"] for d in after["live"] if d["delivery"] == "pending"),
             "DELIVERY_BALANCE")
        checked += 1
    return {"passingEdges": checked, "operationsOnPassingEdges": dict(counts)}
