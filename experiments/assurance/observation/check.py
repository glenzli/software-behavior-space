#!/usr/bin/env python3
"""Replay finite observation queries over the two sealed SBS assurance tables."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
GENERIC = HERE.parent.parent / "observation-certificates" / "generic-query"
sys.path.insert(0, str(GENERIC))
import core
import query_entry


SCOPE = "supplied finite model only"
ACTIONS = ["answer-no", "answer-yes"]
CUTS = {
    "history": "push threw with a previously available redo; can the same future be redone?",
    "writer": "actor-unavailable; did this attempt commit the target?",
}
FIELDS = {
    "history": ("push", "canRedoAfterPush", "lengthAfterPush", "cursorAfterPush", "noticeCount"),
    "writer": ("reply", "received", "acknowledged", "head", "targetCommits"),
}
BOOLS = {"beforeCanRedo", "canRedoAfterPush", "received", "acknowledged"}
COUNTS = {"lengthAfterPush", "cursorAfterPush", "noticeCount", "targetCommits"}


def require(test, reason):
    if not test:
        raise ValueError(reason)


def indexed(rows, key, label):
    require(isinstance(rows, list) and 0 < len(rows) <= 256, f"{label} must be a bounded nonempty list")
    result = {}
    for row in rows:
        name = row[key]
        require(isinstance(name, str) and name and name not in result, f"invalid or duplicate key in {label}")
        result[name] = row
    return result


def equal(first, second):
    # JSON boolean, integer, and string values stay distinct.
    return core.canonical(first) == core.canonical(second)


def field(facts, name):
    value = facts[name]
    if name in BOOLS:
        require(type(value) is bool, f"non-boolean {name}")
    elif name in COUNTS:
        require(type(value) is int and 0 <= value <= 256, f"invalid count {name}")
    else:
        require(isinstance(value, str) and value, f"invalid symbol {name}")
    return value


def eligible(track, outcome):
    facts = outcome["facts"]
    if track == "history":
        require(field(facts, "push") in {"ok", "throw"}, "unexpected push exit")
        return field(facts, "push") == "throw" and field(facts, "beforeCanRedo")
    require(field(facts, "reply") in {"actor-unavailable", "ok", "variant-conflict", "head-conflict", "busy", "busy-snapshot"},
            "unexpected writer reply")
    return field(facts, "reply") == "actor-unavailable"


def classification(track, facts):
    if track == "history":
        value = field(facts, "redoValue")
        require(value in {"future", "none"}, "redo target falls outside the fixture cut")
        return value == "future"
    return field(facts, "targetCommits") > 0


def version_rows(track, version, selected, cold):
    revision = version["revision"]
    plan_rows = indexed(version["cases"], "id", f"{track} declared cases")
    selected_rows = indexed(selected["rows"], "id", f"{track} selective rows")
    cold_rows = indexed(cold["rows"], "id", f"{track} cold rows")
    require(plan_rows.keys() == selected_rows.keys() == cold_rows.keys(), f"{track} declared, selective and cold IDs differ")
    selected_counts = {"new": 0, "reused": 0, "unmeasured": 0}
    entries = []
    for row_id, plan_row in plan_rows.items():
        selected_row, cold_row = selected_rows[row_id], cold_rows[row_id]
        require(equal(plan_row["input"], selected_row["input"]) and equal(plan_row["input"], cold_row["input"]),
                f"{track} {revision[:8]} {row_id} input mismatch")
        predicted, replay = plan_row["predicted"], cold_row["observed"]
        status, original = selected_row["status"], selected_row["observed"]
        require(status in selected_counts, f"{track} {row_id} has unreconciled selective status {status!r}")
        require(equal(selected_row["predicted"], predicted), f"{track} {row_id} selective prediction mismatch")
        if status == "unmeasured":
            require(original is None, f"{track} {row_id} unmeasured row has a selective observation")
        else:
            require(original is not None and equal(replay, original), f"{track} {row_id} selective and cold records differ")
        if plan_row.get("kind", "real") == "control":
            continue
        require(predicted is not None and replay is not None and equal(predicted, replay),
                f"{track} {revision[:8]} {row_id} real case lacks matching prediction and cold observation")
        if eligible(track, replay):
            facts = replay["facts"]
            entries.append((row_id, {name: field(facts, name) for name in FIELDS[track]}, classification(track, facts)))
            selected_counts[status] += 1
    require({label for _, _, label in entries} == {False, True}, f"{track} cut must contain both outcomes")
    return entries, selected_counts


def descriptor(name, values):
    if name in BOOLS:
        return {"kind": "bool"}
    if name in COUNTS:
        return {"kind": "int", "min": min(values), "max": max(values)}
    return {"kind": "enum", "values": sorted(set(values))}


def relation(track, revision, entries):
    return query_entry.build({"kind": "supplied", "relation": {
        "meta": {"id": track + "-" + revision, "origin": "supplied-finite-model",
                 "coverage": "exact-on-declared-domain", "scope": SCOPE, "cut": CUTS[track], "provenance": {}},
        "input_types": {name: descriptor(name, [item[name] for _, item, _ in entries]) for name in FIELDS[track]},
        "outcome_types": {"agrees": {"kind": "bool"}},
        "actions": ACTIONS,
        "rows": [{"id": row_id, "input": features, "evidence": None,
                  "suffixes": {"answer-no": [{"agrees": not label}], "answer-yes": [{"agrees": label}]}}
                 for row_id, features, label in entries],
    }})


def questions(track):
    if track == "history":
        return {"initial-only": ("push",),
                "cursor-and-notice": ("push", "cursorAfterPush", "noticeCount"), "all": FIELDS[track]}
    return {"initial-only": ("reply",), "receipt-only": ("reply", "received", "acknowledged"),
            "with-head": ("reply", "received", "acknowledged", "head"), "all": FIELDS[track]}


def solve(track, version, entries, selective_counts):
    revision = version["revision"]
    supplied = relation(track, revision, entries)
    runs = {}
    for name, fields in questions(track).items():
        query = {"id": track + ":" + name, "relation_id": supplied["meta"]["id"], "expected_scope": SCOPE,
                 "expected_cut": CUTS[track], "require_nonempty": True, "actions": ACTIONS,
                 "requirement": ["get", "o.agrees"], "initial_observations": [fields[0]],
                 "costs": {field_name: 1 for field_name in fields}}
        result = query_entry.one(supplied, query, oracle=True)
        runs[name] = {"query": query, "result": result}
    return {"revision": revision, "sources": version["sources"], "declaredRows": len(version["cases"]),
            "classifiedRows": len(entries), "answerYes": sum(label for _, _, label in entries),
            "selectiveCounts": selective_counts, "relation": supplied, "queries": runs}


def track_report(track, bundle):
    plan, run, audit = (bundle[key] for key in ("plan", "run", "audit"))
    require(plan["track"] == track and run["plan"] == plan["seal"] and audit["plan"] == plan["seal"]
            and audit["run"] == run["seal"], f"{track} archive links differ")
    planned = indexed(plan["versions"], "revision", f"{track} declared revisions")
    selected = indexed(run["stages"], "revision", f"{track} selective stages")
    cold = indexed(audit["stages"], "revision", f"{track} cold stages")
    require(planned.keys() == selected.keys() == cold.keys(), f"{track} version coverage differs")
    revisions = []
    for revision, version in planned.items():
        rows, selective_counts = version_rows(track, version, selected[revision], cold[revision])
        revisions.append(solve(track, version, rows, selective_counts))
    return {"plan": plan["seal"], "run": run["seal"], "audit": audit["seal"], "revisions": revisions}


def report(bundles):
    return {"format": "sbs.assurance-observation/1", "scope": SCOPE,
            "solverFiles": {"experiments/observation-certificates/generic-query/" + name:
                            sha256((GENERIC / name).read_bytes()).hexdigest()
                            for name in ("core.py", "query_entry.py", "adapters.py")},
            "tracks": {name: track_report(name, bundles[name]) for name in CUTS}}


def summary(result):
    summaries = {}
    for track, track_result in result["tracks"].items():
        rows = []
        for revision in track_result["revisions"]:
            queries = {}
            for name, item in revision["queries"].items():
                checked = item["result"]
                certificate = checked["certificate"]
                oracle = checked["independent_small_subset_oracle"]
                queries[name] = {"status": certificate["status"], "minimum": oracle["minimum"], "ties": oracle["ties"]}
                failed = [step for step in certificate["trace"] if not step["adequate"]]
                if failed:
                    queries[name]["witness"] = [row["id"] for row in failed[-1]["core"]]
            rows.append({"revision": revision["revision"], "classifiedRows": revision["classifiedRows"],
                         "answerYes": revision["answerYes"], "selectiveCounts": revision["selectiveCounts"],
                         "queries": queries})
        summaries[track] = rows
    return {"status": "verified", "scope": result["scope"], "tracks": summaries}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true", help="compare with the saved local certificate")
    mode.add_argument("--record", action="store_true", help="create the local certificate once")
    args = parser.parse_args()
    try:
        checked = subprocess.run(["node", str(HERE / "read.mjs")], check=True, capture_output=True, timeout=15)
        result = report(json.loads(checked.stdout))
        output = HERE / "evidence.json"
        if args.check:
            require(equal(result, json.loads(output.read_text())), "local observation certification changed")
        else:
            with output.open("x") as file:
                file.write(json.dumps(result, indent=2, ensure_ascii=False) + "\n")
        print(json.dumps(summary(result), ensure_ascii=False))
    except subprocess.CalledProcessError as error:
        print(f"unknown: archive rejected: {error.stderr.decode().strip()}", file=sys.stderr)
        sys.exit(1)
    except (OSError, ValueError, KeyError, TypeError, subprocess.TimeoutExpired) as error:
        print(f"unknown: {error}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
