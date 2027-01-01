"""The checked archive is outside any candidate enforcement certificate."""
import json
import subprocess

from scripts.evaluate import documents, unique
from ..feedback.runtime import ROOT, canonical, digest, files
from ..obligation.machine import need

ARC = ROOT / "experiments/enforcement/receipts"
FRONT = "src/enforcement/callers.mjs"
NATIVE = "experiments/enforcement/native.mjs"
# Relative to the reviewed host, never accepted from --check or the runner.
REVIEWED = {
    "tools": "1cc423dc2667050b67f23517a175ddcbbd9a313afbebf6c3c9eff886e735515a",
    "callers": "94b59a47c4eabca0ee39d1ed363dcab0e101e5d41b368be8f55ee952a1c55702",
    "manual": "111b75bb164f1259c6a6a577cf607681d69c1a46a16f42e087428c46537062dd",
    "guarded": "4e623b2fbdf4e45d60f02ef943229fa24182f820bbb4707d75ca40b540903b79",
}


def adapters():
    return files(FRONT, NATIVE, "src/closure/callers.mjs", "src/closure/source.mjs",
                 "src/compile/constraints.mjs", "src/compile/ir.mjs", "src/transfer/challenge.mjs",
                 "src/feedback/typescript/frontend.mjs", "experiments/recognition/judge/fixtures.mjs",
                 "experiments/recognition/judge/slices.mjs",
                 *("experiments/recognition/ts/" + f + ".mjs" for f in ("bindings", "index", "scan")))


def acquire(name, live, guard=None, *, word=None):
    need(name in ("callers", "manual", "guarded") and (guard is not None) == (name == "guarded"), "PROBE_TYPE")
    need((word is not None) == (name != "callers") or not live, "MISSING_WITNESS")
    need(digest(adapters()) == REVIEWED["tools"], "UNREVIEWED_ADAPTER")
    if live:
        command = ["node", "--max-old-space-size=192", FRONT if name == "callers" else NATIVE]
        if word is not None:
            command.append("--probe")
        request = canonical({"word": word, "guard": guard}).encode() if word is not None else b""
        run = subprocess.run(command, cwd=ROOT, input=request,
                             capture_output=True, timeout=15, check=False)
        need(run.returncode == 0 and len(run.stdout) < 131072, "ORIGINAL_REPLAY_FAILED")
        data = json.loads(run.stdout.decode(), object_pairs_hook=unique)
    else:
        data = documents(ARC / (name + ".json"), 131072)
    need(digest(data) == REVIEWED[name], "UNREVIEWED_RECEIPT")
    if name != "callers":
        need(word is None or word == data["word"], "STALE_PROBE_WORD")
        need(data["format"] == "sbs.enforcement.native/1" and data["scope"]["liveRuntime"] == "UNKNOWN"
             and guard == data["guard"] and data["seal"] == digest({k: v for k, v in data.items() if k != "seal"}),
             "GUARD_OR_EVIDENCE_DRIFT")
    return data


def boundary(proof, callers):
    """Require positive evidence for the manual projection, keeping named gaps elsewhere."""
    old = proof["origin"]["source"]["qualified"]
    pin, cut, store = callers["source"], callers["promote"], callers["storage"]
    need(callers["format"] == "sbs.enforcement.callers/1" and pin["file"] == old["file"]
         and pin["compiler"] == old["compiler"] and pin["sha256"] == old["sourceSHA"]
         and all(pin[k] == old["origin"][k] for k in ("id", "revision", "blob")), "UNBOUND_CALLERS")
    order = [cut[k]["line"] for k in ("guard", "add", "await", "release")]
    need(order == sorted(set(order)) and cut["busy"] == "throw" and cut["settlement"] == "UNKNOWN"
         and cut["releaseWhen"] == "protected-try-exits", "UNQUALIFIED_OUTER_SHELL")
    sites = {c["id"]: c for c in callers["callers"]}
    manual = sites["accept"]
    need(manual["priorGuard"]["onPresent"] == "return-false" and not manual["automatic"]
         and manual["priorGuard"]["line"] < manual["applying"]["line"] < manual["await"]["line"]
         and manual["applying"]["status"] == "applying", "UNQUALIFIED_MANUAL_GATE")
    need(callers["controls"]["stopJob"]["applyingAbort"] == "UNESTABLISHED", "UNREVIEWED_CANCEL_CONTROL")
    # The source provides positions and order. The threat model gives a
    # caller no authority over either outcome after the capability call.
    need(cut["capability"] == "promoteStudioIllustration" and cut["encoding"] == "json-tuple"
         and cut["fields"] == ["workspaceId", "pageId", "regionId"], "UNBOUND_CAPABILITY")
    effects = {"start": {"at": cut["add"], "free": "gate", "held": "absent",
                         "refusedAt": manual["priorGuard"]["exitAt"]}}
    for op in ("finish", "abort"):
        effects[op] = {"at": cut["await"], "release": cut["release"], "free": "absent", "held": "external"}
    writers = {w["owner"] for w in store["writes"]}
    return {"case": pin["id"], "source": digest(callers), "manualSite": manual["await"], "opportunities": effects,
            "manualRefusalBeforeUpdate": manual["priorGuard"]["exitAt"],
            "scope": "One accept closure, fresh eligible requests at two distinct region keys. Stable inputs, no reentry or other writers.",
            "excludedCallers": sorted(set(sites) - {"accept"}), "otherWriters": sorted(writers - {"promote"}),
            "pastFirstUpdate": {k: s["applying"]["line"] for k, s in sites.items()},
            "candidateBefore": manual["applying"]["line"], "unmaskable": "Either settlement of a pending call",
            "observation": "A new local Set emptiness check at entry. No assumption of a public sensor.",
            "projection": "Fulfilment and rejection after local release only. No abort or remote effect identity.",
            "callback": "Controlled pure availability read in the new sample. No callback in the prior driver.",
            "unit": "admission or settlement, excluding early false and pre-entry denial",
            "comparison": "one extra tick per unavoidable busy refusal, even if other denials are free",
            "open": ["atomicity across opaque calls", "external commit", "settlement or time bound",
                     "cross-writer exclusion", "whole-program admission", "stale delivery after key reuse",
                     "fresh eligibility after completion", "availability of the new gate at every entry"]}
