"""Reissue and check eight OCR evaluations using the standalone machine entry point."""

import argparse
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
from fixture import MUTANT, MUTANT_SHA, ORIGINAL_SHA, original


UNKNOWN, PROVED, BAD = "UNKNOWN", "PROVED_CONDITIONAL", "MODEL_COUNTEREXAMPLE"
OPEN, LOAD, FAIL = "D0/R0/scope-exit-unknown", "D0/R1/ok", "D0/R1/construct-fail"
STAGE_FIELDS = ("status", "safeThrough", "states", "rows", "unknownRows", "bad", "unknown", "semanticRef", "proofRef")
WORK_FIELDS = ("baseInterpreted", "baseReused", "baseNativeMatches", "acquired", "reusedProbes")
STEP_FIELDS = ("sourceOutcome", "outcome", "afterPrefix", "journal")
REFS = ("sourceRef", "requirementRef", "semanticRef", "proofRef")
MOVEMENT = ("retired", "retained", "added")
EXIT_ORDER = ["redirect-err.exit", "redirect-out.exit"]


def encoded(data):
    return json.dumps(data, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()


def digest(data):
    return sha256(encoded(data)).hexdigest()


def need(condition, reason):
    if not condition:
        raise ValueError(reason)


def invoke(source, request, budget, *switches):
    completed = subprocess.run(
        [sys.executable, "-I", "-S", "-B", "scripts/evaluate.py", "--source", "-", "--request", str(request),
         "--budget", str(budget), *map(str, switches)],
        cwd=ROOT, input=source, capture_output=True, timeout=30,
    )
    result = json.loads(completed.stdout)
    need(completed.returncode == 0, "evaluation machine entry rejected the replay input")
    seal = result["seal"]
    need(result["format"] == "sbs.evaluation/1" and seal == digest({k: v for k, v in result.items() if k != "seal"}),
         "machine receipt seal differs")
    need(result["source"]["sourceSHA"] == sha256(source).hexdigest()
         and result["liveRuntime"] == UNKNOWN and result["budget"] == budget, "machine scope differs")
    return result


def example(name):
    return HERE / f"example-{name}.json"


def shift(request, horizon, directory):
    path = directory / f"{request.stem}-h{horizon}.json"
    path.write_bytes(encoded(json.loads(request.read_bytes()) | {"H": horizon}))
    return path


def points(document, stage):
    refs = document["relations"][stage["semanticRef"]]["rows"]
    index = {(document["rows"][ref]["stateId"], document["rows"][ref]["actionId"]): ref for ref in refs}
    need(len(refs) == len(index) == stage["rows"], "relation rows are incomplete or duplicate")
    return index


def writes(row):
    return [{k: event[k] for k in ("slot", "before", "after")} for event in row["journal"] if event["kind"] == "write"]


def movement(delta, nodes):
    return {kind: len(delta[kind]) for kind in MOVEMENT} | {
        "rows": {kind: sum(nodes[ref]["kind"] == "STEP" for ref in delta[kind]) for kind in MOVEMENT}
    }


def supports(nodes, proof):
    seen, todo = set(), [proof]
    while todo:
        ref = todo.pop()
        if ref not in seen:
            seen.add(ref)
            todo.extend(nodes[ref]["requires"])
    return seen


def probe_summary(document, index):
    probe = document["probes"][index]
    before, after = document["stages"][index:index + 2]
    cell = probe["stateId"], probe["actionId"]
    old, new = points(document, before), points(document, after)
    need({key for key, ref in old.items() if new.get(key) != ref} == {cell}, "one acquisition must replace exactly one old row")
    prior, settled = document["rows"][old[cell]], document["rows"][new[cell]]
    evidence = probe["evidence"]
    native = evidence["observed"]
    trace = [{k: event[k] for k in ("id", "args", "outcome")} for event in settled["journal"] if event["kind"] == "external"]
    exits = [event["id"] for event in trace if event["id"].endswith(".exit")]
    need(prior["sourceOutcome"] == "unknown" and settled["sourceOutcome"] == "normal-live"
         and settled["evidenceRef"] == probe["evidenceRef"] and probe["selectedBy"] == before["proofRef"]
         and probe["sourceRef"] == document["sourceRef"] and evidence["sourceSHA"] == document["source"]["sourceSHA"]
         and evidence["state"] == probe["before"] and evidence["action"] == probe["action"]
         and evidence["partialDigest"] == digest({key: prior[key] for key in STEP_FIELDS})
         and evidence["stepDigest"] == digest({key: settled[key] for key in STEP_FIELDS}), "probe is unbound")
    need(evidence["missing"]["id"] == EXIT_ORDER[0] and evidence["choice"] == {"kind": "ok", "value": None}
         and native["atHole"] == prior["afterPrefix"] and native["afterPrefix"] == settled["afterPrefix"]
         and native["outcome"] == settled["outcome"] and native["external"] == trace
         and native["streamsRestored"] is True and exits == EXIT_ORDER, "exit observation differs from the ordered trace")
    return {"stateId": cell[0], "actionId": cell[1], "before": probe["before"], "action": probe["action"],
            "word": probe["word"], "atHole": native["atHole"], "after": settled["afterPrefix"], "writes": writes(settled),
            "missing": evidence["missing"], "exitOrder": exits, "streamsRestored": native["streamsRestored"],
            "evidenceRef": probe["evidenceRef"], "selectedBy": probe["selectedBy"], "stepRef": new[cell]}


def summarize(document, expected_stages, expected_work, previous=None):
    stages, retirements, old_active = [], [], None
    nodes = document["nodes"]
    for stage in document["stages"]:
        index = points(document, stage)
        need(len(document["relations"][stage["semanticRef"]]["states"]) == stage["states"]
             and sum(document["rows"][ref]["sourceOutcome"] == "unknown" for ref in index.values()) == stage["unknownRows"],
             "stage counts differ from the referenced relation")
        need(all(len(stage[kind]["word"]) == (stage[kind]["distance"] or 0) for kind in ("bad", "unknown")),
             "distance and word lengths differ")
        stages.append({**{key: stage[key] for key in STAGE_FIELDS}, "frontier": len(stage["frontier"])})
        active = supports(nodes, stage["proofRef"])
        if old_active is not None:
            retirements.append({"retired": sorted(old_active - active), "retained": sorted(old_active & active),
                                "added": sorted(active - old_active)})
        old_active = active
    need(retirements == document["retirements"] and old_active == set(document["active"]),
         "stage invalidation differs from independent dependency traversal")
    outcomes = [(s["status"], s["safeThrough"], s["states"], s["rows"], s["unknownRows"],
                 s["bad"]["distance"], s["unknown"]["distance"], s["frontier"]) for s in stages]
    need(outcomes == expected_stages and stages[-1]["status"] == document["status"],
         f"unexpected stages at H={document['requirement']['H']}: {outcomes}")
    work = document["work"]
    need(tuple(work[name] for name in WORK_FIELDS) == expected_work, f"unexpected execution or reuse count: {work}")
    probes = [probe_summary(document, index) for index in range(len(document["probes"]))]
    need(len(probes) == len(stages) - 1 == work["acquired"] + work["reusedProbes"], "probe and stage counts differ")
    source = document["source"]
    qualified = source["qualified"]
    need(qualified["sourceSHA"] == source["sourceSHA"] and qualified["irDigest"] == source["irDigest"]
         and qualified["lockstep"] == {"status": "QUALIFIED", "checkedNodes": 25}, "source lockstep differs")
    status, target = document["status"], document["remainingTarget"]
    stop = ("BOUND_COVERED" if status == PROVED else "COUNTEREXAMPLE" if status == BAD
            else "BUDGET" if target["eligible"] else target["reason"])
    need(document["stopReason"] == stop, "stop reason does not explain the final stage")
    result = {"status": document["status"], "liveRuntime": document["liveRuntime"], "seal": document["seal"],
              **{key: document[key] for key in REFS}, "H": document["requirement"]["H"], "budget": document["budget"],
              "source": {"environment": source["environment"], **{key: qualified[key] for key in
                         ("sourceSHA", "irDigest", "variant", "compiler", "lockstep", "slice")}},
              "stages": stages, "work": work, "probes": probes, "remainingTarget": target, "stopReason": stop,
              "retirements": [movement(delta, nodes) for delta in retirements]}
    if previous is not None:
        transition = document["transition"]
        need(all(transition["before"][key] == previous[key] for key in REFS), "earlier certificate references differ")
        before_body = {key: item for key, item in previous.items() if key not in ("transition", "seal")}
        before_body["work"] = transition["before"]["work"]
        need(transition["beforeDigest"] == digest(before_body), "earlier receipt digest differs")
        old, new = set(previous["active"]), set(document["active"])
        need(set(transition["retired"]) == old - new and set(transition["retained"]) == old & new
             and set(transition["added"]) == new - old, "version transition differs from the active receipts")
        result["transition"] = {"before": transition["before"], "beforeDigest": transition["beforeDigest"],
                                "sharedSource": transition["sharedSource"],
                                "counts": movement(transition, previous["nodes"] | document["nodes"]),
                                "retiredPriorRefs": [key for key in REFS if previous[key] in transition["retired"]],
                                "retainedPriorRefs": [key for key in REFS if previous[key] in transition["retained"]]}
    return result


def mutant_trace(document):
    stage = document["stages"][-1]
    relation = document["relations"][stage["semanticRef"]]
    states = {state["id"]: state["values"] for state in relation["states"]}
    actions = {item["id"]: item["params"] for item in relation["actions"]}
    word = stage["bad"]["word"]
    need(word[:2] == [OPEN, FAIL] and word[2] in (LOAD, FAIL), "stale return word has different actions")
    index, sid = points(document, stage), "state_0"
    trace = []
    for aid in word:
        ref = index[sid, aid]
        row = document["rows"][ref]
        successor = row["afterStateId"]
        need(states[successor] == row["afterPrefix"], "stale return word has a discontinuous state")
        trace.append({"stateId": sid, "actionId": aid, "params": actions[aid], "before": states[sid],
                      "sourceOutcome": row["sourceOutcome"], "outcome": row["outcome"],
                      "afterStateId": successor, "after": states[successor],
                      "writes": writes(row), "external": [event["id"] for event in row["journal"] if event["kind"] == "external"],
                      "stepRef": ref})
        sid = successor
    engine_a = {"ref": "engine", "id": ["D0", "R0"]}
    empty = {"OCR_ENGINE": None, "OCR_MODEL_IDENTITY": None}
    a = {"OCR_ENGINE": engine_a, "OCR_MODEL_IDENTITY": {"tuple": ["D0", "R0"]}}
    b_with_a = {"OCR_ENGINE": engine_a, "OCR_MODEL_IDENTITY": {"tuple": ["D0", "R1"]}}
    need([row["before"] for row in trace] == [empty, a, b_with_a]
         and [row["after"] for row in trace] == [a, b_with_a, b_with_a], "stale return word has different state updates")
    returned = {"kind": "return", "value": engine_a}
    need([row["sourceOutcome"] for row in trace] == ["normal-live", "caught-exception-live", "normal-live"]
         and [row["outcome"] for row in trace] == [returned, {"kind": "external-throw", "reason": "construct"}, returned]
         and [[write["slot"] for write in row["writes"]] for row in trace] ==
             [["OCR_MODEL_IDENTITY", "OCR_ENGINE"], ["OCR_MODEL_IDENTITY"], []]
         and trace[2]["params"] == {"detection_model": "D0", "recognition_model": "R1"}
         and not trace[2]["external"] and not trace[2]["writes"], "terminal payload is not an old-engine cache hit")
    return trace


def replay(source, directory):
    req = example("return-identity")
    full = example("return-identity-full")
    construct = example("construct-identity")
    original_path = directory / "checked-ocr-original.py.txt"
    original_path.write_bytes(source)
    mutation = MUTANT.read_bytes()
    need(sha256(mutation).hexdigest() == MUTANT_SHA, "private mutation pin differs")
    one = invoke(source, req, 1)
    two = invoke(source, example("return-identity-h2"), 2)
    all_one = invoke(source, full, 1)
    all_long = invoke(source, shift(full, 100, directory), 16)
    gap = invoke(source, example("missing-field"), 1)
    rebound = invoke(source, construct, 1, "--before-request", req)
    changed = invoke(mutation, construct, 1, "--before-source", original_path)
    stale = invoke(mutation, shift(req, 3, directory), 1)

    both_open = (UNKNOWN, 0, 2, 6, 2, None, 1)
    cases = {
        "return-h1": summarize(one, [both_open + (1,), (PROVED, 1, 3, 9, 1, None, 2, 0)], (9, 0, 7, 1, 0)),
        "return-h2": summarize(two, [both_open + (2,), (UNKNOWN, 1, 3, 9, 1, None, 2, 1),
                                     (PROVED, 2, 3, 9, 0, None, None, 0)], (9, 0, 7, 2, 0)),
        "full-h1": summarize(all_one, [(UNKNOWN, 0, 5, 80, n, None, 1, n - 12) for n in (16, 15)], (80, 0, 64, 1, 0)),
        "full-h100": summarize(all_long, [(UNKNOWN, int(n <= 12), 5, 80, n, None, 1 + int(n <= 12), n)
                                         for n in range(16, 0, -1)] + [(PROVED, 100, 5, 80, 0, None, None, 0)],
                                (80, 0, 64, 16, 0)),
        "missing-field": summarize(gap, [(UNKNOWN, 0, 2, 2, 0, None, 1, 1)], (2, 0, 2, 0, 0)),
        "construct-rebound": summarize(rebound, [both_open + (1,), (PROVED, 1, 3, 9, 1, None, 2, 0)], (0, 9, 0, 0, 1), one),
        "construct-mutation": summarize(changed, [(BAD, 0, 3, 9, 3, 1, 1, 1)], (9, 0, 6, 0, 0), rebound),
        "return-mutation-h3": summarize(stale, [(UNKNOWN, 0, 3, 9, 3, None, 1, 3),
                                               (BAD, 1, 5, 15, 3, 3, 2, 3)], (15, 0, 11, 1, 0)),
    }
    need(one["stages"][0]["unknown"]["word"] == [OPEN] and one["stages"][1]["unknown"]["word"] == [LOAD, OPEN]
         and two["probes"][1]["word"] == [LOAD, OPEN] and len({p["stateId"] for p in two["probes"]}) == 2,
         "the same missing action must bind to two different states")
    need(len({(p["stateId"], p["actionId"]) for p in all_long["probes"]}) == 16, "full closure folded distinct acquisition points")
    need(gap["remainingTarget"] == {"stateId": "state_0", "actionId": LOAD, "word": [LOAD],
                                    "reason": "MONITOR_GAP", "eligible": False}
         and gap["stages"][0]["frontier"] == [{"stateId": "state_0", "actionId": LOAD, "word": [LOAD], "kind": "MONITOR"}],
         "missing field should not request an external probe")
    need(cases["construct-rebound"]["transition"]["retainedPriorRefs"] == ["sourceRef", "semanticRef"]
         and rebound["transition"]["sharedSource"] is True and changed["transition"]["sharedSource"] is False
         and cases["construct-mutation"]["transition"]["retiredPriorRefs"] == ["sourceRef", "semanticRef", "proofRef"]
         and changed["stages"][-1]["bad"]["word"] == [FAIL], "contract/source transition did not retire the expected dependencies")
    cases["return-mutation-h3"]["trace"] = mutant_trace(stale)
    record = {"format": "sbs.feedback.replay/1", "originalSHA": ORIGINAL_SHA, "mutationSHA": MUTANT_SHA, "cases": cases}
    return {**record, "seal": digest(record)}, one


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--source", type=Path, help="optional fixed original worker bytes")
    parser.add_argument("--check", type=Path, help="compare with an existing replay summary after fresh evaluations")
    parser.add_argument("--receipt", type=Path, help="write a new full H1 machine receipt")
    args = parser.parse_args()
    source = original() if args.source is None else args.source.read_bytes()
    need(sha256(source).hexdigest() == ORIGINAL_SHA, "original source pin differs")
    with TemporaryDirectory(prefix="sbs-feedback-replay-") as directory:
        result, receipt = replay(source, Path(directory))
    if args.check is not None:
        need(encoded(result) == encoded(json.loads(args.check.read_bytes())), "fresh replay differs from the saved summary")
    if args.receipt is not None:
        with args.receipt.open("xb") as output:
            output.write(encoded(receipt) + b"\n")
    if args.check is not None:
        result = {"checked": True, "cases": len(result["cases"]), "seal": result["seal"]}
    sys.stdout.buffer.write(encoded(result) + b"\n")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError) as error:
        print(f"Replay failed: {error}", file=sys.stderr)
        raise SystemExit(1) from None
    except (OSError, subprocess.SubprocessError):
        print("Replay failed to read, write or invoke the local machine entry.", file=sys.stderr)
        raise SystemExit(1) from None
