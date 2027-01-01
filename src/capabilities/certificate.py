"""Reverse a fixed requirement into comparable capability obligations."""
from scripts.evaluate import documents
from ..enforcement import certificate as caller, control
from ..environment import certificate as environment
from ..feedback.runtime import ROOT, digest, files
from ..obligation.machine import need
from . import boundary, decision, evidence, sensors, storybook

PINS = {
    "storybook-service": "0ef893a6e34de5a121780c4bf2d76a248e85e596a03aa7234bc34f6aacec8a0f",
    "storybook-prior": "17689357a7d821dfc07378adfdc19267e0a8923ff282f4dfd47a2885222e28f3",
    "storybook-mandatory": "a3ab296613f8c3f4746166ffc7618df3b6b3d8b760378be54bcb195aef5694d5",
    "vox-cut": "c015b7955d73964a88cbbc50985f175c25ec81d1a7f5f9e32302b62f111e776c",
    "caller": "011c153a11c31398874cd7f702db8dac84b50410e7654e279d0809b00f84a417",
}


def tools():
    names = ("__init__", "authority", "boundary", "certificate", "decision", "evidence", "history",
             "memory", "sensors", "storybook")
    return files("scripts/capabilities.py", *("src/capabilities/" + k + ".py" for k in names))


def _read(name):
    if name == "caller":
        path = ROOT / "experiments/enforcement/receipts/proof.json"
        ref = documents(path, 2_097_152)
        need(ref["seal"] == PINS[name], "STALE_CALLER_PIN")
        current = caller.issue()
        caller.verify(current, ref)
    else:
        path = ROOT / "experiments/environment/receipts" / (name + ".json")
        ref = documents(path, 8_388_608)
        need(ref["seal"] == PINS[name], "STALE_ENVIRONMENT_PIN")
        current = environment.issue(ref["case"], ref["request"], stage=ref["origin"].get("stage"))
        environment.verify(current, ref)
    return current


def _reference_check(prices, observation, rights):
    ref = documents(boundary.ARCHIVE, 131072)["comparison"]
    count = {str(item["cost"]): {k: v for k, v in item.items() if k != "cost" and v}
             for item in rights["countsByCost"]}
    need(ref["counts"] == count and ref["slots"] == [[s for s, a in entry["slots"]]
         for entry in rights["minimum"]["certified"]], "ARCHIVE_AUTHORITY_MISMATCH")
    if all(c == 1 for c in prices.values()):
        need({frozenset(x) for x in observation["minimum"]} == {frozenset(x) for x in ref["sensors"]},
             "ARCHIVE_SENSOR_MISMATCH")


def issue(request, mark=lambda _: None):
    storybook.validate(request)
    pins = tools()
    service, prior, mandatory, vox, gate = (_read(k) for k in PINS)
    mark("reissueSealedInputs")
    values, cuts = storybook.derive(service, gate)
    driver, manual = cuts["driver"], cuts["caller"]
    passive = control.bind(driver[0], gate["boundaries"]["passive"]["rights"])
    decisions = {"driver": decision.diagnose(driver[0]), "prior": decision.diagnose(prior["arena"]),
                 "mandatory": decision.diagnose(mandatory["arena"]), "caller": decision.diagnose(manual[0]),
                 "passive": decision.diagnose(passive), "callerGateUnverified": decision.diagnose(passive, manual[0]),
                 "vox": decision.diagnose(vox["arena"])}
    refinement = evidence.diff(prior, service)
    static = evidence.one_step(vox)
    mark("boundsAndEvidence")
    controls = storybook.permissions(service, mandatory, gate)
    mark("authoritySearch")
    observations = {"driver": sensors.exact(*driver, values, ["count"], request["driver"]),
                    "caller": sensors.exact(*manual, values, [], request["caller"])}
    capacity = sensors.capacity(driver[0], driver[2], values, observations["driver"], request["minimumWordsH4"])
    weaker = sensors.minimum(capacity["checked"], capacity["ceiling"], 0)
    mark("sensorSearch")
    streams = {k: storybook.channels(cut, values) for k, cut in cuts.items()}
    signals = {k: storybook.notifications(cut, sensors.read(values, ("count",) if k == "driver" else ()),
                                          streams[k], request["notices"]) for k, cut in cuts.items()}
    registers = storybook.register_study(cuts, values, streams)
    native = documents(ROOT / "experiments/enforcement/receipts/guarded.json")
    pulse = storybook.pulse(gate, registers["caller/none/tick"]["machine"], native)
    mark("historyAndMemory")
    linked = boundary.evaluate()
    _reference_check(request["driver"], observations["driver"], controls["driver"])
    mark("linkedDesignChecks")
    need(tools() == pins, "PROGRAM_DRIFT")
    body = {"format": "sbs.capabilities-proof/1", "request": request, "tools": pins, "inputs": PINS,
            "liveRuntime": "UNKNOWN", "scope": "fixed qualified models, hypothetical capabilities",
            "decisions": decisions, "observation": observations, "safeSubset": weaker, "permissions": controls,
            "driverCapacity": capacity,
            "signals": signals, "registers": registers, "pulse": pulse, "refinement": refinement,
            "staticVox": static, "linkControls": linked}
    return {**body, "seal": digest(body)}


def verify(fresh, candidate):
    need(type(candidate) is dict and candidate.get("format") == fresh["format"], "PROOF_FORMAT")
    for key in ("inputs", "tools", "request", "permissions", "observation", "driverCapacity", "registers", "signals"):
        need(digest(candidate.get(key)) == digest(fresh[key]), "STALE_" + key.upper())
    need(digest(fresh) == digest(candidate), "PROOF_DIFFERS")


def summary(proof):
    cap = proof["driverCapacity"]
    return {"checked": True, "seal": proof["seal"], "liveRuntime": "UNKNOWN", "scope": proof["scope"],
            "next": {k: v["next"] for k, v in proof["decisions"].items()},
            "driverSafety": proof["safeSubset"],
            "driverCapacity": {k: v for k, v in cap.items() if k != "checked"},
            "exactSnapshots": {k: v["minimum"] for k, v in proof["observation"].items()},
            "exactNotifications": {k: v["minimum"] for k, v in proof["signals"].items()},
            "registerCalibration": {k: [v["lower"], v["upper"]] for k, v in proof["registers"].items()},
            "hypotheticalControl": {k: v["minimumCost"] for k, v in proof["permissions"].items()},
            "sourceGaps": [x["actionId"] for x in proof["staticVox"]["actual"]["unknown"]],
            "jointControls": {k: v["linked"] for k, v in proof["linkControls"]["generation"].items()}}
