"""A bounded evaluation shares only evidence from the same admitted scope."""
from contextlib import contextmanager

from .ledger import Ledger, change
from .ports import adapter
from .relation import Relation
from .runtime import PINS, dependencies, digest, files
from .solve import solve, validate_request


def program():
    modules = ("__init__", "runtime", "ports", "relation", "ledger", "monitor", "solve", "flow")
    return files("scripts/evaluate.py", *(f"src/feedback/{name}.py" for name in modules))


@contextmanager
def admitted(raw, request):
    environment = request["environment"]
    backend = adapter(environment)
    pins = backend.dependencies()
    with backend.admit(raw) as bound:
        source = bound.source(raw, environment, pins)
        yield Session(bound, source)
        if bound.source(raw, environment, backend.dependencies()) != source:
            raise ValueError("ADAPTER_DRIFT")


class Session:
    def __init__(self, bound, source):
        self.bound = bound
        self.source = source
        self.steps = {}
        self.probes = {}

    def run(self, request, budget, checker):
        bound = self.bound
        work = bound.work.copy()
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
                row = bound.step(before, action)
                self.steps[key] = row
                counts["baseInterpreted"] += 1
                counts["baseNativeMatches"] += int(row["sourceOutcome"] != "unknown")
            return self.steps[key]

        def probe(before, action, partial):
            key = digest([src, before, action, partial])
            if key in self.probes:
                counts["reusedProbes"] += 1
            else:
                self.probes[key] = bound.checked_acquire(before, action, partial)
                counts["acquired"] += 1
            return self.probes[key]

        catalog = {a["id"]: a for a in bound.actions}
        if not all(k in catalog for k in request["actions"]):
            raise ValueError("UNSUPPORTED_ACTIONS")
        selected = [catalog[k] for k in request["actions"]]
        model = Relation(src, bound.initial, selected, step, environment=self.source["environment"])
        stages, probes = [], []
        while True:
            relation = model.snapshot()
            result = solve(relation, request)
            stage = ledger.snapshot(relation, req, result, checker)
            stages.append(stage)
            target = model.target(result, request["H"], bound.capabilities)
            if not target or not target["eligible"] or len(probes) >= budget:
                break
            event = model.acquire(target, probe)
            ref = ledger.node("PROBE", event, [src])
            probes.append({**event, **target, "evidenceRef": ref,
                           "selectedBy": stage["proofRef"]})

        return {
            "format": "sbs.evaluation/1", "status": stage["status"], "liveRuntime": "UNKNOWN",
            "source": self.source, "sourceRef": src, "ir": bound.ir,
            "requirement": request, "requirementRef": req,
            "semanticRef": stage["semanticRef"], "proofRef": stage["proofRef"],
            "adapterWork": {k: v - work.get(k, 0) for k, v in bound.work.items()},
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
    for req in (request, previous[1]) if previous is not None else (request,):
        initial, _ = validate_request(req)
        if initial != ["state_0"]:
            raise ValueError("UNSUPPORTED_INITIAL")
        adapter(req["environment"])
    pins = program()
    checker = {"rule": PINS, "host": pins}
    same = (previous is not None and raw == previous[0]
            and request["environment"] == previous[1]["environment"])
    if previous is not None and not same:
        with admitted(*previous) as session:
            old = session.run(previous[1], budget, checker)
    with admitted(raw, request) as session:
        if same:
            old = session.run(previous[1], budget, checker)
        current = session.run(request, budget, checker)
    if previous is not None:
        def active(doc):
            return {k: doc["nodes"][k] for k in doc["active"]}
        current["transition"] = {
            **change(active(old), active(current)),
            "before": {k: old[k] for k in (
                "sourceRef", "requirementRef", "semanticRef", "proofRef", "status", "work", "adapterWork")},
            "beforeDigest": digest({**old, "checker": checker}), "sharedSource": same,
        }
    if program() != pins or dependencies() != PINS:
        raise ValueError("PROGRAM_DRIFT")
    current["checker"] = checker
    return {**current, "seal": digest(current)}
