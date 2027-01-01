"""Check selected certificate words against one continuous isolated source session each."""

from argparse import ArgumentParser
from base64 import b64encode
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT))

from scripts.evaluate import documents
from src.feedback import promote
from src.feedback.runtime import canonical, digest, files, sha
from src.obligation import bridge, certificate, pins
from src.obligation.machine import need


def walk(tables, word, start="state_0", *, final_open=False):
    _, states, actions, rows = tables
    selected = []
    sid = start
    for index, aid in enumerate(word):
        a, row = actions[aid], rows[sid, aid]
        before = states[sid]["values"]
        is_open = final_open and index == len(word) - 1
        need((row["sourceOutcome"] == "unknown") == is_open, "REPLAY_SOURCE_BOUNDARY")
        selected.append((before, a, row))
        sid = row["afterStateId"]
        if not is_open:
            need(states[sid]["values"] == row["afterPrefix"], "REPLAY_SOURCE_STATE")
    return selected, sid


def plan(data):
    safety = certificate.issue("storybook", data, documents(HERE / "safety.json"))
    deadline = certificate.issue("storybook", data, documents(HERE / "deadline.json"))
    final = deadline["stages"][-1]
    bad = final["result"]["bad"]
    need(final["result"]["status"] == "MODEL_COUNTEREXAMPLE"
         and bad["word"] and bad["distance"] == len(bad["word"])
         and final["traces"]["bad"][-1]["outcome"]["reason"] == "DEADLINE_EXCEEDED",
         "REPLAY_DEADLINE_WITNESS")
    pair = safety["quotient"]["renamings"]["swapOnlyStart"]
    need(pair["status"] == "DISTINGUISHED" and pair["word"] and pair["renamed"], "REPLAY_RENAMING_WITNESS")
    first = safety["stages"][0]["result"]["unknown"]
    need(safety["stages"][0]["result"]["status"] == "UNKNOWN" and first["word"]
         and first["distance"] == len(first["word"]) and first["word"] == data["probes"][0]["word"],
         "REPLAY_INITIAL_GAP")
    partial_trace, _ = walk(bridge.snapshot(data, 0), first["word"], final_open=True)
    partial = partial_trace[-1][2]
    bound = safety["bound"]
    need(bound["status"] == "NO_FINITE_BOUND" and bound["prefix"] and bound["cycle"], "REPLAY_RESIDENCE_WITNESS")
    at_cycle = next(state["values"] for state in safety["finalProduct"]["states"] if state["id"] == bound["stateId"])
    [debt] = [item for item in at_cycle["live"] if item["birth"] == bound["birth"]]
    repetitions = 3
    closed = bridge.snapshot(data, len(data["stages"]) - 1)
    words = {"deadline": bad["word"], "swap-original": pair["word"], "swap-renamed": pair["renamed"],
             "first-gap": first["word"], "residence-prefix": bound["prefix"] + bound["cycle"] * repetitions}
    paths = {}
    for name, word in words.items():
        points, state = walk(closed, word)
        # Explicit hygiene commands are observed in the same session, outside the word.
        cleanup = [f"finish-{owner}" for owner in closed[1][state]["values"]["held"]]
        tail, end = walk(closed, cleanup, state)
        need(closed[1][end]["values"] == {"held": []}, "REPLAY_CLEANUP_STATE")
        paths[name] = {"word": word, "points": points, "cleanup": cleanup, "tail": tail}
    resolved = paths["first-gap"]["points"][-1][2]
    evidence = data["probes"][0]["evidenceRef"]
    need(partial["stateId"] == resolved["stateId"] and partial["actionId"] == resolved["actionId"]
         and resolved["evidenceRef"] == evidence, "REPLAY_GAP_BINDING")
    proofs = {"safety": safety["seal"], "deadline": deadline["seal"]}
    contrasts = {
        "deadline": {"distance": bad["distance"], "reason": "DEADLINE_EXCEEDED"},
        "swapOnlyStart": {"disposition": pair["status"], "counts": pair["counts"]},
        "firstGap": {"unknownSourceRow": digest(partial), "closedSourceRow": digest(resolved), "evidenceRef": evidence},
        "residence": {"coverage": "FINITE_PREFIX_ONLY", "prefix": bound["prefix"], "cycle": bound["cycle"],
                      "repetitions": repetitions, "holderAtCycleBoundary": debt["holder"]},
    }
    return paths, proofs, contrasts


def native(raw, paths):
    parent = Path(os.environ.get("SBS_REPO_ROOT", ROOT.parent))
    compiler = Path(os.environ.get("SBS_RECOGNITION_TYPESCRIPT",
                    parent / "storybook-co-editor/app/node_modules/typescript/lib/typescript.js"))
    node = shutil.which("node")
    need(node and compiler.is_absolute() and compiler.is_file(), "TS_HOST_UNAVAILABLE")
    compiler = compiler.resolve()
    command = [node, "--max-old-space-size=192", "--permission", "--allow-fs-read=" + str(ROOT),
               "--allow-fs-read=" + str(compiler), str(HERE / "replay.mjs")]
    request = {"bytes": b64encode(raw).decode(), "paths": [
        {"id": name, "actions": [a for _, a, _ in path["points"] + path["tail"]]}
        for name, path in paths.items()
    ]}
    try:
        ran = subprocess.run(command, env={"SBS_RECOGNITION_TYPESCRIPT": str(compiler)}, cwd=ROOT,
                             input=canonical(request).encode(), capture_output=True, timeout=12, check=True)
        need(len(ran.stdout) <= 320_000, "REPLAY_OUTPUT_LIMIT")
        reply = json.loads(ran.stdout)
        need(type(reply) is dict, "REPLAY_BAD_OUTPUT")
        return reply
    except (OSError, subprocess.SubprocessError, json.JSONDecodeError) as error:
        raise ValueError("REPLAY_WORKER_FAILED") from error


def journal_events(row, owner):
    """Project the checked source journal to the observable continuous runner events."""
    events, settlement = [], None

    def add(kind, **fields):
        events.append({"kind": kind, "job": owner, **fields})

    for item in row["journal"]:
        kind = item["kind"]
        if kind == "read":
            add("set.has", key=item["key"], present=item["present"])
        elif kind == "write" and item["op"] == "add":
            add("set.add", key=item["key"])
        elif kind == "suspend":
            add("await")
        elif kind == "driver-idle":
            add("idle", op=item["op"])
        elif kind == "external":
            delivery = item["outcome"]
            if item["id"] == "events.once.complete" and delivery["kind"] == "ok":
                add("emit")
                settlement = {"status": "fulfilled"}
            else:
                need(item["id"] == promote.CANCEL and delivery["kind"] == "throw", "REPLAY_DELIVERY")
                add("abort")
                settlement = {"status": "rejected", "name": delivery["reason"], "code": delivery["code"]}
            add("await-settle", **settlement)
        else:
            need(kind == "write" and item["op"] == "delete" and settlement is not None, "REPLAY_JOURNAL")
            add("set.delete", key=item["key"], removed=True)
            add("settle", **settlement)
    if row["outcome"]["kind"] == "source-throw":
        add("settle", status="rejected", name="Error")
    return events


def compare(data, paths, response):
    source = data["source"]
    need(canonical(response["qualified"]) == canonical(source["qualified"])
         and canonical(response["ir"]) == canonical(data["ir"]), "REPLAY_QUALIFICATION")
    need([item["id"] for item in response["paths"]] == list(paths), "REPLAY_WORDS")
    keys = source["scope"]["keys"]
    probes = {item["evidenceRef"]: item["evidence"]["observed"] for item in data["probes"]}
    proved = {}
    for name, observed in zip(paths, response["paths"]):
        path = paths[name]
        trace = path["points"] + path["tail"]
        need(len(trace) == len(observed["rows"]), "REPLAY_LENGTH")
        steps = []
        for (before, a, row), actual in zip(trace, observed["rows"]):
            after, owner = row["afterPrefix"], a["params"]["job"]
            expect = {"before": before, "after": after, "outcome": row["outcome"],
                      "keysBefore": sorted(keys[h] for h in before["held"]),
                      "keysAfter": sorted(keys[h] for h in after["held"]),
                      "events": journal_events(row, owner)}
            need(canonical(actual) == canonical(expect), "REPLAY_NATIVE_ROW")
            ref = row["evidenceRef"]
            if ref:
                point = probes[ref]
                # The point verifier takes actual rebuild/drain counts from the older point receipt.
                # Continuous rows have neither per-command rebuilds nor per-command drains.
                promote.verify(keys, before, a, row, point)
                need(canonical(actual) == canonical({field: point[field] for field in expect}), "REPLAY_POINT_CONTINUOUS")
            steps.append({"action": a["id"], "sourceRow": digest(row), **actual})
        end = len(path["points"])
        need(steps[-1]["after"] == {"held": []}, "REPLAY_NATIVE_DRAIN")
        proved[name] = {"word": path["word"], "steps": steps[:end],
                        "heldAtWordEnd": steps[end - 1]["after"]["held"],
                        "cleanup": {"word": path["cleanup"], "steps": steps[end:]}}
    return proved


def main():
    parser = ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--check", help="replay and compare a previous stable JSON report")
    options = parser.parse_args()
    need(__debug__ and not sys.flags.optimize, "OPTIMIZED_RUNTIME")
    data = documents(HERE / "receipts/storybook-source.json", 1_048_576)
    paths, proofs, contrasts = plan(data)
    raw = pins.read("storybook")
    need(sha(raw) == data["source"]["sourceSHA"], "REPLAY_SOURCE_BYTES")
    observations = compare(data, paths, native(raw, paths))
    counts = [len(observations[name]["heldAtWordEnd"]) for name in ("swap-original", "swap-renamed")]
    need(counts == contrasts["swapOnlyStart"]["counts"], "REPLAY_RENAMING_COUNTS")
    cycle = contrasts["residence"]
    boundaries = [len(cycle["prefix"]) + n * len(cycle["cycle"]) - 1 for n in range(cycle["repetitions"] + 1)]
    steps = observations["residence-prefix"]["steps"]
    need(all(cycle["holderAtCycleBoundary"] in steps[i]["after"]["held"] for i in boundaries),
         "REPLAY_RESIDENCE_HOLDER")
    repo, revision, path, checksum = pins.ORIGINS["storybook"]
    body = {
        "format": "sbs.obligation-replay/1", "authority": "CONDITIONAL_CONTROLLED_CUT", "liveRuntime": "UNKNOWN",
        "source": {"repo": repo, "revision": revision, "file": path, "sha256": checksum,
                   "sourceRef": data["sourceRef"], "receipt": data["seal"], "closedSemanticRef": data["semanticRef"],
                   "compiler": data["source"]["qualified"]["compiler"], "node": data["source"]["qualified"]["node"]},
        "proofs": proofs, "contrasts": contrasts, "paths": observations,
        "counts": {"words": len(observations),
                   "wordCommands": sum(len(item["steps"]) for item in observations.values()),
                   "cleanupCommands": sum(len(item["cleanup"]["steps"]) for item in observations.values())},
        "tools": files("experiments/obligation/replay.py", "experiments/obligation/replay.mjs"),
        "scope": "One isolated original-source session per word. Controlled Node settlement. Explicit cleanup is outside each word.",
    }
    result = {**body, "seal": digest(body)}
    if options.check is not None:
        need(canonical(documents(options.check, 320_000)) == canonical(result), "STALE_REPLAY_REPORT")
        result = {"checked": True, "seal": result["seal"]}
    print(canonical(result))


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, TypeError, AssertionError, StopIteration) as error:
        code = str(error)
        if not code.isascii() or not code.replace("_", "").isalnum() or not code.isupper():
            code = "STORYBOOK_REPLAY_FAILED"
        print(canonical({"status": "UNKNOWN", "liveRuntime": "UNKNOWN", "reason": code}))
        sys.exit(2)
