"""Evidence admission. A static scenario is never offered as a controllable program input."""
from ..feedback.runtime import ROOT, digest
from ..obligation import bridge, certificate
from ..obligation.machine import need
from scripts.evaluate import documents

CASES = ("storybook", "ocr", "paint", "vox")
STATIC = ("paint", "vox")


def _read_static(case, live):
    if case == "paint":
        from experiments.environment.paint import cut
    else:
        from experiments.environment.vox import cut
    source, effects, grants, evidence = cut.build(live=live)
    need(source["sourceReceiptDigest"] == digest(evidence) and evidence["liveRuntime"] == "UNKNOWN",
         "STATIC_BINDING")
    need(all(r["stateId"] == "state_0" or r["sourceOutcome"] == "unknown" for r in source["rows"]),
         "EXTENDED_CUT")
    return source, effects, grants, {"kind": "STATIC_ONE_COMMAND", "evidence": evidence}


def read(case, live, stage):
    need(case in CASES and type(live) is bool, "UNSUPPORTED_CASE")
    if case in STATIC:
        need(stage is None, "NO_RUNTIME_PROBE_LEDGER")
        return _read_static(case, live)
    path = ROOT / "experiments/obligation/receipts" / (case + "-source.json")
    doc = bridge.capture(case) if live else documents(path, 1_048_576)
    need(doc["seal"] == certificate.ACCEPTED[case], "UNREVIEWED_SOURCE_RECEIPT")
    if stage is None:
        stage = len(doc["stages"]) - 1
    need(type(stage) is int and 0 <= stage < len(doc["stages"]), "UNAVAILABLE_PROBE_STAGE")
    # A retrospective restriction on admitted rows, not a blind prediction.
    relation, events = next(x for i, x in enumerate(bridge.stages(case, doc)) if i == stage)
    origin = {"kind": "CONTROLLED_POINT_EVIDENCE", "ledger": doc["seal"], "stage": stage,
              "source": doc["source"], "linearNames": "No late delivery across reuse of a live name.",
              "probes": [p["evidenceRef"] for p in doc["probes"][:stage]]}
    need(digest(relation) == doc["stages"][stage]["semanticRef"], "UNBOUND_PROBE_STAGE")
    return relation, events, {}, origin
