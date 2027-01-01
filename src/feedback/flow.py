"""One process, one approved worker cut, explicit evidence budget."""
from . import ocr
from .ledger import Ledger, change
from .relation import Relation
from .runtime import PINS, ROOT, dependencies, digest, fixtures, sha
from .solve import solve, validate


def program():
    files = ["scripts/evaluate.py"] + ["src/feedback/" + f + ".py"
             for f in ("__init__", "runtime", "ocr", "relation", "ledger", "solve", "flow")]
    return {name: sha((ROOT / name).read_bytes()) for name in files}


def check_request(req):
    if not isinstance(req, dict) or set(req) != {
        "format", "environment", "unit", "initial", "actions", "H", "role", "forbidden"
    } or req["format"] != "sbs.evaluate/1":
        raise ValueError("INVALID_REQUEST")
    if (req["environment"] != "isolated-ocr/1" or req["unit"] != "action"
            or req["initial"] != ["state_0"]):
        raise ValueError("UNSUPPORTED_SCOPE")
    if type(req["H"]) is not int or not 0 <= req["H"] <= 100:
        raise ValueError("INVALID_HORIZON")
    if not isinstance(req["role"], str) or not 0 < len(req["role"].strip()) <= 256:
        raise ValueError("INVALID_ROLE")
    ids = req["actions"]
    supported = {a["id"] for a in fixtures.actions("ocr", True)}
    if (not isinstance(ids, list) or not ids or len(ids) > len(supported)
            or not all(isinstance(a, str) and a in supported for a in ids)
            or len(set(ids)) != len(ids)):
        raise ValueError("UNSUPPORTED_ACTIONS")
    validate(req["forbidden"])


class Session:
    """Reuse facts only inside this process, at the same admitted source."""
    def __init__(self, raw, pins):
        self.q = ocr.qualify(raw)
        self.source = {
            "format": "sbs.feedback-source/1", "sourceSHA": sha(raw),
            "qualified": self.q["sourceReceipt"], "irDigest": digest(self.q["ir"]),
            "frontend": PINS["frontend"],
            "adapter": {p: pins["src/feedback/" + p + ".py"] for p in ("ocr", "runtime")},
            "environment": "isolated-ocr/1", "scope": fixtures.ocr["scope"],
            "assumption": "A qualified point replays only its exact observed outcome in the deterministic reset harness.",
        }
        self.steps = {}
        self.probes = {}

    def run(self, request, budget, checker):
        ledger = Ledger()
        src = ledger.node("SOURCE", self.source)
        req = ledger.node("OBLIGATION", request)
        counts = {"baseInterpreted": 0, "baseReused": 0, "baseNativeMatches": 0,
                  "acquired": 0, "reusedProbes": 0}

        def step(before, action):
            key = digest([src, before, action])
            if key in self.steps:
                counts["baseReused"] += 1
            else:
                row = ocr.base_step(self.q, before, action)
                self.steps[key] = row
                counts["baseInterpreted"] += 1
                counts["baseNativeMatches"] += int(row["sourceOutcome"] != "unknown")
            return self.steps[key]

        def probe(before, action, partial):
            key = digest([src, before, action, partial])
            if key in self.probes:
                counts["reusedProbes"] += 1
            else:
                self.probes[key] = ocr.acquire(self.q, before, action, partial)
                counts["acquired"] += 1
            return self.probes[key]

        catalog = {a["id"]: a for a in self.q["actions"]}
        selected = [catalog[k] for k in request["actions"]]
        model = Relation(src, dict.fromkeys(fixtures.ocr["globals"]), selected, step)
        stages, probes = [], []
        while True:
            relation = model.snapshot()
            result = solve(relation, request)
            stage = ledger.snapshot(relation, req, result, checker)
            stages.append(stage)
            target = model.target(result, request["H"], {"redirect-err.exit"})
            if not target or not target["eligible"] or len(probes) >= budget:
                break
            event = model.acquire(target, probe)
            ref = ledger.node("PROBE", event, [src])
            probes.append({**event, **target, "evidenceRef": ref,
                           "selectedBy": stage["proofRef"]})

        return {
            "format": "sbs.evaluation/1", "status": stage["status"], "liveRuntime": "UNKNOWN",
            "source": self.source, "sourceRef": src, "ir": self.q["ir"],
            "requirement": request, "requirementRef": req,
            "semanticRef": stage["semanticRef"], "proofRef": stage["proofRef"],
            "budget": budget, "work": counts, "remainingTarget": target,
            "stopReason": ("BOUND_COVERED" if stage["status"] == "PROVED_CONDITIONAL"
                           else "COUNTEREXAMPLE" if stage["status"] == "MODEL_COUNTEREXAMPLE"
                           else "BUDGET" if target["eligible"] else target["reason"]),
            "stages": stages, "probes": probes, "retirements": ledger.retirements,
            "nodes": ledger.nodes, "relations": ledger.relations, "rows": ledger.rows,
            "active": sorted(ledger.active),
        }


def evaluate(raw, request, budget, previous=None):
    if type(budget) is not int or not 0 <= budget <= 16:
        raise ValueError("INVALID_BUDGET")
    check_request(request)
    pins = program()
    checker = {"rule": PINS["rule"], "host": pins}

    if previous is not None:
        old_raw, old_req = previous
        check_request(old_req)
        old_session = Session(old_raw, pins)
        old = old_session.run(old_req, budget, checker)
        session = old_session if old_raw == raw else Session(raw, pins)
    else:
        session = Session(raw, pins)
    current = session.run(request, budget, checker)
    if previous is not None:
        def active(doc):
            return {k: doc["nodes"][k] for k in doc["active"]}
        current["transition"] = {
            **change(active(old), active(current)),
            "before": {k: old[k] for k in (
                "sourceRef", "requirementRef", "semanticRef", "proofRef", "status", "work")},
            "beforeDigest": digest({**old, "checker": checker}), "sharedSource": session is old_session,
        }
    if program() != pins or dependencies() != PINS:
        raise ValueError("PROGRAM_DRIFT")
    current["checker"] = checker
    return {**current, "seal": digest(current)}
