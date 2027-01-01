"""Interpret a reviewed TypeScript reservation across one controlled await."""
from base64 import b64encode
from contextlib import contextmanager
import json
import os
from pathlib import Path
import shutil
import subprocess

from .ports import Cut
from .runtime import ROOT, canonical, digest, files, sha

BRIDGE = ROOT / "src/feedback/typescript/bridge.mjs"
JOBS = {"A": {"workspaceId": "w0", "pageId": "p0", "regionId": "r0"},
        "B": {"workspaceId": "w0", "pageId": "p0", "regionId": "r1"}}
CANCEL = "events.once.abort"


def dependencies():
    return files("src/feedback/promote.py", "src/feedback/typescript/bridge.mjs",
                 "src/feedback/typescript/frontend.mjs", "src/feedback/typescript/native.mjs",
                 "src/transfer/challenge.mjs", "experiments/recognition/ts/index.mjs",
                 "experiments/recognition/ts/bindings.mjs", "experiments/recognition/ts/scan.mjs",
                 "experiments/recognition/judge/slices.mjs")


def need(ok, reason):
    if not ok:
        raise ValueError(reason)


@contextmanager
def worker(raw):
    root = Path(os.environ.get("SBS_REPO_ROOT", ROOT.parent))
    compiler = Path(os.environ.get("SBS_RECOGNITION_TYPESCRIPT",
                    root / "storybook-co-editor/app/node_modules/typescript/lib/typescript.js"))
    node = shutil.which("node")
    need(node and compiler.is_absolute() and compiler.is_file(), "TS_HOST_UNAVAILABLE")
    compiler = compiler.resolve()
    command = [node, "--max-old-space-size=192", "--permission", "--allow-fs-read=" + str(ROOT),
               "--allow-fs-read=" + str(compiler), str(BRIDGE)]
    with subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL, cwd=ROOT, env={"SBS_RECOGNITION_TYPESCRIPT": str(compiler)}) as process:
        def ask(op, **fields):
            process.stdin.write(canonical({"op": op, **fields}).encode() + b"\n")
            process.stdin.flush()
            line = process.stdout.readline(256_000)
            need(line.endswith(b"\n"), "TS_BRIDGE_UNAVAILABLE")
            result = json.loads(line)
            if "error" in result:
                raise ValueError(result["error"])
            return result

        try:
            yield ask("qualify", bytes=b64encode(raw).decode()), ask
        finally:
            process.stdin.close()
        need(process.wait(timeout=5) == 0, "TS_BRIDGE_FAILURE")


def keys_for(ir):
    need(ir["format"] == "sbs.feedback.typescript-promote/1" and [op["op"] for op in ir["ops"]]
         == ["has", "add", "await", "delete"] and ir["ops"][0]["onPresent"] == "throw"
         and ir["ops"][3]["phase"] == "finally", "TS_UNSUPPORTED_PLAN")
    keys = {}
    for name, fields in JOBS.items():
        values = [fields[k] for k in ir["fields"]]
        if ir["encoding"] == "direct" and len(values) == 1:
            keys[name] = values[0]
        elif ir["encoding"] == "json-tuple":
            # The admitted identifiers are fixed, plain ASCII strings.
            keys[name] = canonical(values)
        else:
            raise ValueError("TS_KEY_ENCODING")
    return keys


def interpret(ir, keys, state, action, answer=None):
    """One driver command, ending only at quiescence or at a missing boundary."""
    command, job = action["params"]["op"], action["params"]["job"]
    key, held = keys[job], list(state["held"])
    guard, _, wait, _ = ir["ops"]
    journal = []
    at = ir["at"]
    source = "normal-live"

    def record(kind, site, **fields):
        journal.append({"kind": kind, "at": at[site], **fields})

    if command == "start":
        present = any(keys[h] == key for h in held)
        record("read", "guard", key=key, present=present)
        if present:
            source = "caught-exception-live"
            outcome = {"kind": "source-throw", "reason": guard["tag"]}
        else:
            held.append(job)
            record("write", "add", op="add", key=key)
            record("suspend", "await", id=wait["capability"], job=job)
            outcome = {"kind": "return", "value": "held"}
    elif job not in held:
        journal.append({"kind": "driver-idle", "op": command, "job": job})
        outcome = {"kind": "return", "value": "idle"}
    else:
        if command == "abort":
            choice = answer or {"kind": "unknown", "reason": "unobserved cancellation delivery at await"}
            record("external", "await", id=CANCEL, args=[job], outcome=choice)
            if not answer:
                return {"sourceOutcome": "unknown", "outcome": choice, "afterPrefix": state, "journal": journal}
            need(choice["kind"] == "throw", "TS_UNSUPPORTED_CANCELLATION")
            source = "caught-exception-live"
            outcome = {"kind": "external-throw", "reason": choice["reason"]}
        else:
            record("external", "await", id="events.once.complete", args=[job], outcome={"kind": "ok"})
            outcome = {"kind": "return", "value": "completed"}
        held.remove(job)
        record("write", "release", op="delete", key=key)
    return {"sourceOutcome": source, "outcome": outcome, "afterPrefix": {"held": sorted(held)}, "journal": journal}


def verify(keys, state, action, step, observed):
    """Compare the prediction with actual key operations and promise settlement order."""
    command, job = action["params"]["op"], action["params"]["job"]
    key, outcome = keys[job], step["outcome"]
    after = step["afterPrefix"]
    need(observed["before"] == state and observed["after"] == after and observed["outcome"] == outcome
         and observed["keysBefore"] == sorted(keys[h] for h in state["held"])
         and observed["keysAfter"] == sorted(keys[h] for h in after["held"])
         and observed["rebuildStarts"] == len(state["held"])
         and observed["cleanupFinishes"] == len(after["held"]), "TS_NATIVE_STATE")
    events = []

    def event(kind, **fields):
        events.append({"kind": kind, "job": job, **fields})

    if command == "start":
        busy = outcome["kind"] == "source-throw"
        event("set.has", key=key, present=busy)
        if busy:
            event("settle", status="rejected", name="Error")
        else:
            event("set.add", key=key)
            event("await")
    elif job not in state["held"]:
        event("idle", op=command)
    else:
        if command == "abort":
            event("abort")
            settlement = {"status": "rejected", "name": outcome["reason"], "code": observed["events"][1]["code"]}
        else:
            event("emit")
            settlement = {"status": "fulfilled"}
        event("await-settle", **settlement)
        event("set.delete", key=key, removed=True)
        event("settle", **settlement)
    need(canonical(observed["events"]) == canonical(events), "TS_NATIVE_ORDER")


@contextmanager
def admit(raw):
    with worker(raw) as (doc, ask):
        ir = doc["ir"]
        receipt = {**doc["sourceReceipt"], "node": doc["node"]}
        source = sha(raw)
        need(receipt["sourceSHA"] == ir["sourceSHA"] == source and digest(ir) == receipt["irDigest"],
             "TS_SOURCE_BINDING")
        keys = keys_for(ir)
        actions = [{"id": op + "-" + job, "params": {"op": op, "job": job}, "choices": {}}
                   for job in JOBS for op in ("start", "finish", "abort")]
        scope = {"jobs": JOBS, "keys": keys, "assumptions": receipt["assumptions"],
                 "command": "Start suspends or rejects. Finish or abort drives one job to settlement, idle is a no-op.",
                 "projection": "Quiescent held owners, ignoring creation order. Unique per-job gate, no outside writers.",
                 "host": "Node events.once with a private emitter and AbortController; no application services."}
        work = {"commands": 0, "startsToRestore": 0, "cleanupFinishes": 0, "selectedStarts": 0}

        def native(op, state, action):
            reply = ask(op, source=source, state=state, action=action)
            need(reply["source"] == source and reply["action"] == action["id"], "TS_BRIDGE_BINDING")
            observed = reply["observation"]
            work["commands"] += 1
            work["selectedStarts"] += int(action["params"]["op"] == "start")
            work["startsToRestore"] += observed["rebuildStarts"]
            work["cleanupFinishes"] += observed["cleanupFinishes"]
            return observed

        def step(state, action):
            result = interpret(ir, keys, state, action)
            if result["sourceOutcome"] != "unknown":
                verify(keys, state, action, result, native("step", state, action))
            return result


        def acquire(state, action, partial):
            expected = interpret(ir, keys, state, action)
            need(canonical(expected) == canonical(partial) and expected["sourceOutcome"] == "unknown",
                 "TS_NOT_OPEN")
            observed = native("acquire", state, action)
            events = observed["events"]
            need(len(events) == 4 and events[1]["kind"] == "await-settle" and events[1]["status"] == "rejected"
                 and events[1]["name"] == "AbortError" and events[1]["code"] == "ABORT_ERR",
                 "TS_UNSUPPORTED_DELIVERY")
            answer = {"kind": "throw", "reason": events[1]["name"], "code": events[1]["code"]}
            completed = interpret(ir, keys, state, action, answer)
            verify(keys, state, action, completed, observed)
            return {"step": completed, "evidence": {
                "format": "sbs.feedback.promote-acquisition/1", "sourceSHA": source,
                "sourceReceiptDigest": digest(receipt), "irDigest": digest(ir),
                "state": state, "action": action, "partialDigest": digest(expected),
                "missing": {"id": CANCEL, "journalIndex": 0, "at": ir["at"]["await"]},
                "choice": answer, "observed": observed, "stepDigest": digest(completed)}}

        yield Cut(ir, receipt, {"held": []}, actions, scope, (CANCEL,), step, acquire, work)
