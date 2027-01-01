"""Snapshot-local support sets. Input receipts are never admitted as facts."""
from .runtime import digest


def change(old, new):
    old_ids, new_ids = set(old), set(new)
    retained = old_ids & new_ids
    if any(old[k] != new[k] for k in retained):
        raise ValueError("REUSED_ID_WITH_DIFFERENT_SUPPORT")
    retired = old_ids - new_ids
    if any(retired.intersection(new[k]["requires"]) for k in new):
        raise ValueError("STALE_DEPENDENCY")
    return {"retired": sorted(retired), "retained": sorted(retained),
            "added": sorted(new_ids - old_ids)}


class Ledger:
    """Intern rows once and name the active closure for each evaluation."""
    def __init__(self):
        self.nodes = {}
        self.rows = {}
        self.relations = {}
        self.active = {}
        self.retirements = []

    def node(self, kind, payload, requires=()):
        ref = digest(payload)
        item = {"kind": kind, "requires": sorted(set(requires))}
        if self.nodes.setdefault(ref, item) != item or not all(k in self.nodes for k in requires):
            raise ValueError("INVALID_DEPENDENCIES")
        return ref

    def snapshot(self, relation, req_ref, result, checker):
        src = relation["sourceReceiptDigest"]
        values = {s["id"]: s["values"] for s in relation["states"]}
        actions = {a["id"]: a for a in relation["actions"]}
        row_refs = []
        for row in relation["rows"]:
            support = [src]
            if row["evidenceRef"]:
                support.append(row["evidenceRef"])
            # State indices are local. Never transfer them without their values.
            cell = {"source": src, "before": values[row["stateId"]],
                    "action": actions[row["actionId"]], "row": row}
            ref = self.node("STEP", cell, support)
            self.rows[ref] = row
            row_refs.append(ref)
        sem = self.node("STEP_RELATION", relation, [src, *row_refs])
        self.relations[sem] = {**relation, "rows": row_refs}
        projection = {"relation": sem, "requirement": req_ref, "graph": result["graphDigest"],
                      "checker": checker}
        monitored = self.node("MONITOR", projection, [sem, req_ref])
        proof = self.node("PROOF", {"monitor": monitored, "result": result}, [monitored])
        current = {}
        pending = [proof]
        while pending:
            ref = pending.pop()
            if ref not in current:
                current[ref] = self.nodes[ref]
                pending.extend(current[ref]["requires"])
        if self.active:
            self.retirements.append(change(self.active, current))
        self.active = current
        return {"semanticRef": sem, "monitorRef": monitored, "proofRef": proof,
                "states": len(values), "rows": len(row_refs),
                "unknownRows": sum(r["sourceOutcome"] == "unknown" for r in relation["rows"]),
                **result}
