"""Re-issue the underlying solver proof and bind caller authority, cost, and witnesses."""
from scripts.evaluate import documents
from ..environment import certificate as environment
from ..feedback.runtime import ROOT, digest, files
from ..obligation.machine import need
from . import admission, control, ledger, storybook, witness


def tools():
    names = ("__init__", "admission", "control", "observe", "storybook", "domain", "ledger", "witness", "certificate")
    return files("scripts/enforcement.py", "scripts/evaluate.py", *("src/enforcement/" + n + ".py" for n in names))


def _previous(live, mark):
    base = ROOT / "experiments/environment"
    checked = documents(base / "receipts/storybook-service.json", 8_388_608)
    need(checked["seal"] == "0ef893a6e34de5a121780c4bf2d76a248e85e596a03aa7234bc34f6aacec8a0f",
         "UNREVIEWED_ENVIRONMENT")
    proof = environment.issue("storybook", documents(base / "service.json"), live=live, mark=mark)
    environment.verify(proof, checked)
    mark("priorCertificate")
    return proof


def issue(depth=4, *, live=False, mark=lambda _: None):
    need(type(depth) is int and 3 <= depth <= 100, "REQUEST_WORD_LENGTH")
    pins = tools()
    proof = _previous(live, mark)
    data = admission.acquire("callers", live)
    scope = admission.boundary(proof, data)
    mark("callerAdmission")
    report = storybook.qualify(proof, scope)
    guard = storybook.compile_guard(report)
    caller = report["boundaries"]["beforeAccept"]
    authority = caller["rights"]
    keyed = control.bind(proof["arena"], authority)
    actual = control.check_gate(keyed, authority, caller["synthesis"]["solution"],
                                storybook.views(proof["product"])["busy"], guard)
    need(set(actual) == set(caller["synthesis"]["reachable"]), "OUTSIDE_WINNING_DOMAIN")
    mark("controlAndObservation")
    counts = storybook.measure(proof, report, depth)
    history = ledger.stages(proof, scope, depth)
    mark("fixedDomainAndPriorStages")
    first = counts["opportunities"]["first"]["bad"]
    need(first is not None, "NO_SUPPORTED_WITNESS")
    raw = admission.acquire("manual", live, word=first["prefix"])
    race = witness.trace(proof, raw, authority)
    need(race["word"] == first["prefix"] and race["terminal"] == {"kind": "bad", "reason": first["reason"]},
         "PROBE_MISSED_COUNTEREXAMPLE")
    mark("manualProbe")
    guarded = admission.acquire("guarded", live, guard, word=first["prefix"])
    retry = witness.trace(proof, guarded, authority, caller["synthesis"]["reachable"])
    need(retry["terminal"] is None and any(e["kind"] == "blocked" for e in retry["events"]), "NO_INTERVENTION")
    mark("guardedProbe")
    need(tools() == pins and digest(admission.adapters()) == admission.REVIEWED["tools"], "PROGRAM_DRIFT")
    body = {"format": "sbs.enforcement-proof/1", "case": "storybook", "liveRuntime": "UNKNOWN",
            "status": "CONDITIONAL", "prior": proof["seal"], "request": proof["request"],
            "tools": pins, "evidence": admission.REVIEWED, "boundary": scope,
            "domain": {"depth": depth, "actions": proof["arena"]["actions"], "counts": counts},
            "manual": race, "intervention": retry, "guard": guard, "stages": history, **report}
    return {**body, "seal": digest(body)}


def verify(fresh, prior):
    need(type(prior) is dict and prior.get("format") == fresh["format"], "CERTIFICATE_FORMAT")
    for k, name in (("prior", "ENVIRONMENT"), ("tools", "TOOLS"), ("evidence", "SOURCE"),
                    ("request", "REQUIREMENT"), ("boundary", "BOUNDARY"),
                    ("boundaries", "AUTHORITY"), ("guard", "GATE"), ("domain", "DOMAIN")):
        need(digest(prior.get(k)) == digest(fresh[k]), "STALE_" + name)
    need(digest(prior) == digest(fresh), "PROOF_DIFFERS")


def summary(proof):
    results = proof["boundaries"]
    choices = results["beforeAccept"]["candidates"]
    counts = proof["domain"]["counts"]
    return {"case": proof["case"], "checked": True, "status": proof["status"], "liveRuntime": proof["liveRuntime"],
            "seal": proof["seal"], "unit": proof["boundary"]["unit"], "due": proof["request"]["due"],
            "open": proof["boundary"]["open"], "guard": proof["guard"],
            "fullObservationModel": {k: {"status": v["synthesis"]["solution"]["status"],
                                         "depth": v["synthesis"]["depth"]} for k, v in results.items()},
            "oneBitGate": {k: v["implementation"]["views"]["busy"]["memoryless"]["status"]
                           for k, v in results.items() if "implementation" in v},
            "oldSchedules": {k: v.get("originalLanguage", v["status"]) for k, v in choices.items()},
            "witness": proof["manual"]["word"], "guardedWord": proof["intervention"]["word"],
            "perStage": [r["status"] for r in proof["stages"]],
            "words": {k: {j: x for j, x in v.items() if type(x) is int} for k, v in counts.items()}}
