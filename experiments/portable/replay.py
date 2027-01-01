"""Check the same evaluation entry on fixed Storybook and OCR worker bytes."""

import argparse
from hashlib import sha1, sha256
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
DEFAULT_REPO = Path(os.environ.get("SBS_REPO_ROOT", ROOT.parent)) / "storybook-co-editor"
FILE = "app/src/components/studio/useIllustrationQueue.ts"
PINS = {
    "book0": ("4e02c4ba73f99f635909b29bf05b0863659f4d12", "4bfd1a6b4f1413883f4f74695fd0099df407b7be",
              "29b75c634eeea5f604973b5ca2522fd9cb03b15dda09c1d7d7a3bba2c6ab9dbe", ["pageId"]),
    "book1": ("20acd8960ae4be26166aeda07c6f507dee2dc8bd", "c005b076c6e1a9ef022a931ddbf4c5df8c5b4ff4",
              "c927dcbea3af0fbe242312c239e7a3377be30ce37212cee1592588b68550638c", ["pageId", "regionId"]),
    "book2": ("9e3353d39418f1577248dfe74d986099ebd4e16f", "9d3ec6cd19b918790cc14124407c6bd29838075d",
              "c9d93aa7c5fb32ca10fa59034d977f6964ad77ceee0ac772d58ddc5994fa1e50", ["workspaceId", "pageId", "regionId"]),
}
PROVED, BAD, UNKNOWN = "PROVED_CONDITIONAL", "MODEL_COUNTEREXAMPLE", "UNKNOWN"
REFS = ("sourceRef", "requirementRef", "semanticRef", "proofRef")
WORK = ("baseInterpreted", "baseReused", "baseNativeMatches", "acquired", "reusedProbes")
STAGE = ("status", "safeThrough", "states", "rows", "unknownRows", "bad", "unknown", "semanticRef", "proofRef")
STEP = ("sourceOutcome", "outcome", "afterPrefix", "journal")
MOVEMENT = ("retired", "retained", "added")
STARTS = {"start-A", "start-B"}


def need(condition, reason):
    if not condition:
        raise ValueError(reason)


def encoded(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode()


def digest(value):
    return sha256(encoded(value)).hexdigest()


def example(name):
    return HERE / f"example-{name}.json"


def source(repo, version):
    revision, blob, fingerprint, _ = PINS[version]
    result = subprocess.run(
        ["git", "-C", str(repo), "cat-file", "blob", f"{revision}:{FILE}"], capture_output=True, check=True, timeout=10,
        env={**os.environ, "GIT_NO_REPLACE_OBJECTS": "1", "GIT_NO_LAZY_FETCH": "1", "GIT_OPTIONAL_LOCKS": "0"},
    )
    raw = result.stdout
    need(sha256(raw).hexdigest() == fingerprint
         and sha1(f"blob {len(raw)}\0".encode() + raw).hexdigest() == blob, f"{version} source pin differs")
    return raw


def drift(raw):
    guard = b"if (promoting.current.has(key)) throw new Error(t('studio.alreadyQueued'));"
    need(raw.count(guard) == 1, "drift fixture does not locate a unique busy guard")
    return raw.replace(guard, guard.replace(b"has(key)", b"has('different-key')"), 1)


def refresh(raw):
    return raw + b"\n// Portable replay source requalification.\n"


def invoke(raw, request, budget, *options, refusal=False, checked=False):
    completed = subprocess.run(
        [sys.executable, "-I", "-S", "-B", "scripts/evaluate.py", "--source", "-", "--request", str(request),
         "--budget", str(budget), *map(str, options)], cwd=ROOT, input=raw, capture_output=True, timeout=60,
    )
    doc = json.loads(completed.stdout)
    if refusal:
        need(completed.returncode == 2 and doc["status"] == UNKNOWN and doc["checked"] is False
             and doc.get("liveRuntime") == UNKNOWN and not doc.get("proofRef") and bool(doc.get("reason")),
             "an unsupported or stale input was not refused")
        return doc
    need(completed.returncode == 0, f"evaluation machine entry refused {doc.get('reason', 'without a reason')}")
    if checked:
        need(doc["checked"] is True and isinstance(doc["seal"], str), "fresh certificate check did not succeed")
        return doc
    need(doc["format"] == "sbs.evaluation/1" and doc["liveRuntime"] == UNKNOWN and doc["budget"] == budget
         and doc["source"]["sourceSHA"] == sha256(raw).hexdigest()
         and doc["seal"] == digest({key: value for key, value in doc.items() if key != "seal"}), "receipt binding differs")
    return doc


def ocr_case():
    directory = ROOT / "experiments/feedback"
    sys.path.insert(0, str(directory))
    try:
        from fixture import original
    finally:
        sys.path.pop(0)
    return invoke(original(), directory / "example-return-identity.json", 1)


def row_index(doc, stage):
    relation = doc["relations"][stage["semanticRef"]]
    rows = {(row["stateId"], row["actionId"]): row for row in (doc["rows"][ref] for ref in relation["rows"])}
    return relation, rows


def start_projection(doc):
    relation, rows = row_index(doc, doc["stages"][-1])
    states = {entry["id"]: entry["values"] for entry in relation["states"]}
    return sorted([{"before": states[sid], "action": action, **{key: row[key] for key in STEP[:3]}}
                   for (sid, action), row in rows.items()], key=lambda row: encoded([row["before"], row["action"]]))


def bad_trace(doc, property_name):
    stage = doc["stages"][-1]
    word = stage["bad"]["word"]
    need(len(word) == 2 and set(word) == STARTS, "contention witness must start two different regions")
    relation, rows = row_index(doc, stage)
    states = {entry["id"]: entry["values"] for entry in relation["states"]}
    trace, sid = [], "state_0"
    for action in word:
        row = rows[sid, action]
        next_id = row["afterStateId"]
        need(row["afterPrefix"] == states[next_id], "contention witness cannot replay")
        trace.append({"action": action, "before": states[sid], "after": states[next_id], "outcome": row["outcome"]})
        sid = next_id
    first, last = trace
    prior_job = first["action"][-1]
    need(first["before"] == {"held": []} and last["before"] == first["after"] == {"held": [prior_job]}
         and first["outcome"] == {"kind": "return", "value": "held"}, "first start does not occupy its own region")
    if property_name == "independent":
        need(last["outcome"] == {"kind": "source-throw", "reason": "studio.alreadyQueued"}
             and last["after"] == last["before"], "old page lock did not block the other region")
    else:
        need(last["outcome"] == {"kind": "return", "value": "held"}
             and last["after"] == {"held": ["A", "B"]}, "new lock did not permit two region owners on one page")
    return trace


def probe_summary(doc, index):
    probe = doc["probes"][index]
    old_stage, new_stage = doc["stages"][index:index + 2]
    _, old = row_index(doc, old_stage)
    _, new = row_index(doc, new_stage)
    cell = probe["stateId"], probe["actionId"]
    evidence = probe["evidence"]
    need({point for point, row in old.items() if new.get(point) != row} == {cell}
         and probe["sourceRef"] == doc["sourceRef"] and probe["selectedBy"] == old_stage["proofRef"]
         and old[cell]["sourceOutcome"] == "unknown" and new[cell]["evidenceRef"] == probe["evidenceRef"]
         and evidence["sourceSHA"] == doc["source"]["sourceSHA"] and evidence["state"] == probe["before"]
         and evidence["action"] == probe["action"] and evidence["partialDigest"] == digest({key: old[cell][key] for key in STEP})
         and evidence["stepDigest"] == probe["stepDigest"] == digest({key: new[cell][key] for key in STEP}),
         "acquisition changed or reused the wrong point")
    if doc["requirement"]["environment"] == "isolated-promote/1":
        action = probe["action"]
        job = action["params"]["job"]
        observed = evidence["observed"]
        need(action["params"]["op"] == "abort" and job in probe["before"]["held"]
             and new[cell]["outcome"] == {"kind": "external-throw", "reason": "AbortError"}
             and new[cell]["sourceOutcome"] == "caught-exception-live"
             and evidence["missing"]["id"] == "events.once.abort"
             and new[cell]["afterPrefix"] == {"held": [held for held in probe["before"]["held"] if held != job]},
             "aborted owner was retained or another region was released")
        events = observed["events"]
        need(observed["before"] == probe["before"] and observed["after"] == new[cell]["afterPrefix"]
             and observed["outcome"] == new[cell]["outcome"] and observed["rebuildStarts"] == len(probe["before"]["held"])
             and [event["kind"] for event in events] == ["abort", "await-settle", "set.delete", "settle"]
             and all(event["job"] == job for event in events) and events[1]["name"] == events[3]["name"] == "AbortError"
             and events[2]["removed"] is True and events[2]["key"] in observed["keysBefore"]
             and observed["keysAfter"] == [key for key in observed["keysBefore"] if key != events[2]["key"]],
             "AbortError delivery and original Set cleanup do not match the completed point")
    return {"stateId": cell[0], "actionId": cell[1], "before": probe["before"], "action": probe["action"],
            "after": new[cell]["afterPrefix"], "outcome": new[cell]["outcome"], "word": probe["word"],
            "sourceRef": probe["sourceRef"], "evidenceRef": probe["evidenceRef"], "observed": evidence["observed"]}


def summarize(doc, version, expected, work, previous=None, *, refreshed=False):
    stages, actual = [], []
    for stage in doc["stages"]:
        relation, rows = row_index(doc, stage)
        need(len(relation["states"]) == stage["states"] and len(rows) == len(relation["rows"]) == stage["rows"]
             and sum(row["sourceOutcome"] == "unknown" for row in rows.values()) == stage["unknownRows"], "relation coverage differs")
        need(all(len(stage[key]["word"]) == (stage[key]["distance"] or 0) for key in ("bad", "unknown")),
             "distance and word lengths differ")
        frontier = len(stage["frontier"])
        actual.append(tuple(stage[key] for key in STAGE[:5]) + (stage["bad"]["distance"], stage["unknown"]["distance"], frontier))
        stages.append({**{key: stage[key] for key in STAGE}, "frontier": frontier})
    need(actual == expected and doc["status"] == stages[-1]["status"], f"unexpected {version} coverage: {actual}")
    need(tuple(doc["work"][key] for key in WORK) == work, f"unexpected {version} work: {doc['work']}")
    probes = [probe_summary(doc, index) for index in range(len(doc["probes"]))]
    need(len(probes) == len(stages) - 1 == work[3] + work[4], "stage and probe counts differ")
    qualified = doc["source"]["qualified"]
    need(qualified["variant"] == version, "source variant differs")
    anchor = {"version": version, "sha256": doc["source"]["sourceSHA"], "irDigest": doc["source"]["irDigest"],
              "environment": doc["requirement"]["environment"]}
    for key in ("compiler", "lockstep", "slice", "slices", "node", "coverage", "suffixBytes"):
        if key in qualified:
            anchor[key] = qualified[key]
    if version in PINS:
        revision, blob, fingerprint, fields = PINS[version]
        origin = qualified["origin"]
        need((origin["revision"], origin["blob"], origin["sha256"]) == (revision, blob, fingerprint)
             and qualified["sourceSHA"] == anchor["sha256"] and (anchor["sha256"] != fingerprint) == refreshed
             and (qualified["suffixBytes"] > 0) == refreshed and doc["ir"]["fields"] == fields
             and anchor["compiler"]["version"] == "6.0.3", "identity fields or compiler do not match this version")
        anchor.update(revision=revision, blob=blob, file=FILE, fields=fields, originalSHA=fingerprint)
    result = {"source": anchor, **{key: doc[key] for key in REFS}, "status": doc["status"], "liveRuntime": doc["liveRuntime"],
              "H": doc["requirement"]["H"], "actions": doc["requirement"]["actions"], "budget": doc["budget"], "seal": doc["seal"],
              "work": doc["work"], "adapterWork": doc.get("adapterWork", {}), "stages": stages, "probes": probes,
              "stopReason": doc["stopReason"], "remainingTarget": doc["remainingTarget"],
              "retirements": [{key: len(delta[key]) for key in MOVEMENT} for delta in doc["retirements"]]}
    if previous is not None:
        change = doc["transition"]
        old, new = set(previous["active"]), set(doc["active"])
        previous_run = {key: val for key, val in previous.items() if key not in ("seal", "transition")}
        previous_run.update({key: change["before"][key] for key in ("work", "adapterWork")})
        need(all(change["before"][key] == previous[key] for key in REFS) and change["beforeDigest"] == digest(previous_run)
             and [set(change[key]) for key in MOVEMENT] == [old - new, old & new, new - old], "ledger transition differs")
        result["transition"] = {"before": change["before"], "beforeDigest": change["beforeDigest"],
                                "sharedSource": change["sharedSource"], "counts": {key: len(change[key]) for key in MOVEMENT},
                                "retainedRefs": [key for key in REFS if previous[key] in change["retained"]],
                                "retiredRefs": [key for key in REFS if previous[key] in change["retired"]]}
    return result


def replay(repo, work):
    raw = {label: source(repo, label) for label in PINS}
    independent, exclusive = example("region-independent"), example("page-exclusive")
    cancel, missing = example("cancel-clears"), example("missing-field")
    old = work / "fixed-book0.ts"
    old.write_bytes(raw["book0"])
    region0 = invoke(raw["book0"], independent, 0)
    region1 = invoke(raw["book1"], independent, 0, "--before-source", old)
    region2 = invoke(raw["book2"], independent, 0)
    page0 = invoke(raw["book0"], exclusive, 0)
    page1 = invoke(raw["book1"], exclusive, 0, "--before-request", independent)
    cancel1 = invoke(raw["book1"], cancel, 1)
    cancel2 = invoke(raw["book2"], cancel, 4)
    gap = invoke(raw["book2"], missing, 1)
    ocr = ocr_case()
    refreshed = refresh(raw["book2"])
    rebound2 = invoke(refreshed, independent, 0)

    safe = (PROVED, 2, 4, 8, 0, None, None, 0)
    cancel_one = [(UNKNOWN, 1, 4, 24, n, None, 2, n) for n in (4, 3)]
    cases = {
        "region-book0": summarize(region0, "book0", [(BAD, 1, 3, 6, 0, 2, None, 0)], (6, 0, 6, 0, 0)),
        "region-book1": summarize(region1, "book1", [safe], (8, 0, 8, 0, 0), region0),
        "region-book2": summarize(region2, "book2", [safe], (8, 0, 8, 0, 0)),
        "region-book2-refreshed": summarize(rebound2, "book2", [safe], (8, 0, 8, 0, 0), refreshed=True),
        "page-book0": summarize(page0, "book0", [(PROVED, 2, 3, 6, 0, None, None, 0)], (6, 0, 6, 0, 0)),
        "page-book1": summarize(page1, "book1", [(BAD, 1, 4, 8, 0, 2, None, 0)], (0, 8, 0, 0, 0), region1),
        "cancel-book1": summarize(cancel1, "book1", cancel_one, (24, 0, 20, 1, 0)),
        "cancel-book2": summarize(cancel2, "book2", cancel_one + [(UNKNOWN, 2, 4, 24, n, None, 3, n) for n in (2, 1)]
                                 + [(PROVED, 3, 4, 24, 0, None, None, 0)], (24, 0, 20, 4, 0)),
        "missing-field": summarize(gap, "book2", [(UNKNOWN, 0, 2, 2, 0, None, 1, 1)], (2, 0, 2, 0, 0)),
        "ocr-same-entry": summarize(ocr, "fixed-original", [(UNKNOWN, 0, 2, 6, 2, None, 1, 1),
                                                            (PROVED, 1, 3, 9, 1, None, 2, 0)], (9, 0, 7, 1, 0)),
    }
    need(cases["region-book1"]["transition"]["retainedRefs"] == ["requirementRef"]
         and cases["region-book1"]["transition"]["sharedSource"] is False
         and cases["page-book1"]["transition"]["retainedRefs"] == ["sourceRef", "semanticRef"]
         and cases["page-book1"]["transition"]["sharedSource"] is True
         and page1["adapterWork"]["commands"] == 0, "source and contract replacement were not distinguished")
    need(cancel1["stopReason"] == "BUDGET" and cancel2["stopReason"] == "BOUND_COVERED"
         and len({(p["stateId"], p["actionId"]) for p in cancel2["probes"]}) == 4, "abort coverage does not match the point budget")
    need(gap["stopReason"] == "MONITOR_GAP" and gap["remainingTarget"]["eligible"] is False
         and gap["stages"][0]["frontier"] == [{"stateId": "state_0", "actionId": "start-A", "word": ["start-A"], "kind": "MONITOR"}],
         "missing observation should not select an external probe")
    cases["region-book0"]["trace"] = bad_trace(region0, "independent")
    cases["page-book1"]["trace"] = bad_trace(page1, "exclusive")

    obsolete = work / "old-receipt.json"
    obsolete.write_bytes(encoded(region2))
    stale = invoke(refreshed, independent, 0, "--check", obsolete, refusal=True)
    need(stale["reason"] == "STALE_OR_DIFFERENT_EVIDENCE" and rebound2["sourceRef"] != region2["sourceRef"]
         and rebound2["requirementRef"] == region2["requirementRef"] and rebound2["proofRef"] != region2["proofRef"],
         "same version source bytes did not independently rebind the proof")
    rejected = invoke(drift(raw["book2"]), independent, 0, refusal=True)
    need(rejected["reason"] == "TS_UNREVIEWED_SOURCE", "changed busy guard was not rejected by its source pin")

    projections = {name: start_projection(doc) for name, doc in zip(PINS, [region0, region1, region2])}
    first, second, third = projections.values()
    need(len(first) == 6 and len(second) == 8 and second == third and first != second
         and len({doc["sourceRef"] for doc in (region0, region1, region2)}) == 3
         and len({doc["semanticRef"] for doc in (region0, region1, region2)}) == 3,
         "two-region start projection or source separation differs")
    quotient = {name: {"points": len(rows), "digest": digest(rows), "rows": rows} for name, rows in projections.items()}
    record = {"format": "sbs.portable.replay/1", "cases": cases, "startProjection": quotient,
              "refusals": {"old-proof": stale, "source-drift": rejected}}
    return {**record, "seal": digest(record)}


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--repo", type=Path, default=DEFAULT_REPO, help="local Storybook Git repository")
    parser.add_argument("--check", type=Path, help="compare against a saved summary after fresh acquisitions")
    args = parser.parse_args()
    with TemporaryDirectory(prefix="sbs-portable-replay-") as scratch:
        result = replay(args.repo, Path(scratch))
    if args.check:
        need(encoded(result) == encoded(json.loads(args.check.read_bytes())), "fresh replay differs from the saved summary")
        result = {"checked": True, "cases": len(result["cases"]), "seal": result["seal"]}
    sys.stdout.buffer.write(encoded(result) + b"\n")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError) as error:
        print(f"Portable replay failed: {error}", file=sys.stderr)
        raise SystemExit(1) from None
    except (OSError, subprocess.SubprocessError):
        print("Portable replay could not read the fixed source or invoke the machine entry.", file=sys.stderr)
        raise SystemExit(1) from None
