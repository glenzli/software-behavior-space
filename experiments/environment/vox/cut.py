"""Vox reservation cut bound to reviewed Rust tokens and conditional outcomes."""

from copy import deepcopy
import json
import os
from pathlib import Path
import re
import subprocess

from src.feedback.relation import Relation
from src.feedback.runtime import digest, sha


_MANIFEST_SHA = "84a04d730ff540f6e865ea94b7df731315dfe3321d84d46c2a46a2ed176d3abf"
_MANIFEST = Path(__file__).with_name("manifest.json")
_ENVIRONMENT = "vox-segment-reservation-cut/1"
_OUTSIDE = "OUTSIDE_ONE_COMMAND_CUT"
_ATOMIC = re.compile(rb"[A-Za-z_][A-Za-z_0-9]*|[0-9][0-9_]*|::|->|=>|!=|==|\|\||&&|[!#%&()*+,./:;<=>?@\[\]^{|}~$-]")
_QUOTED = re.compile(rb'"(?:\\[\s\S]|[^"\\])*"')
_CHAR = re.compile(rb"'(?:\\.|[^'\\\n])'")
_LIFETIME = re.compile(rb"'[A-Za-z_][A-Za-z_0-9]*")
_SPACE = re.compile(rb"\s+")
_COMMENT = re.compile(rb"/\*|\*/")


def _need(condition, reason):
    if not condition:
        raise ValueError(reason)


def _tokens(data):
    """Lex the supported ASCII Rust tokens in pinned spans, with opaque string contents."""
    result = []
    index = 0
    while index < len(data):
        whitespace = _SPACE.match(data, index)
        if whitespace:
            index = whitespace.end()
            continue
        if data.startswith(b"//", index):
            end = data.find(b"\n", index + 2)
            index = len(data) if end < 0 else end
            continue
        if data.startswith(b"/*", index):
            depth = 1
            for marker in _COMMENT.finditer(data, index + 2):
                depth += 1 if marker[0] == b"/*" else -1
                if depth == 0:
                    index = marker.end()
                    break
            _need(depth == 0, "VOX_UNCLOSED_COMMENT")
            continue
        _need(not data.startswith((b'r"', b"r#", b'br"', b"br#", b'b"', b"b'", b'c"', b'cr"', b"cr#"), index),
              "VOX_UNSUPPORTED_LITERAL")
        if data[index] == ord('"'):
            token = _QUOTED.match(data, index)
        elif data[index] == ord("'"):
            token = _CHAR.match(data, index) or _LIFETIME.match(data, index)
        else:
            token = _ATOMIC.match(data, index)
        _need(token is not None, "VOX_UNSUPPORTED_TOKEN")
        result.append(token[0].decode("utf-8"))
        index = token.end()
    return result


def _balanced(tokens):
    closes = {")": "(", "}": "{", "]": "["}
    stack = []
    for token in tokens:
        if token in closes.values():
            stack.append(token)
        elif token in closes:
            _need(stack and stack.pop() == closes[token], "VOX_DELIMITER_DRIFT")
    _need(not stack, "VOX_DELIMITER_DRIFT")


def _span(data, bounds):
    lines = data.splitlines(keepends=True)
    first, last = bounds
    _need(1 <= first <= last <= len(lines), "VOX_LINE_SPAN")
    start = sum(map(len, lines[:first - 1]))
    part = b"".join(lines[first - 1:last])
    return [start, start + len(part)], part


def _check_span(blobs, stamp):
    bounds, part = _span(blobs[stamp["file"]], stamp["lines"])
    _need(bounds == stamp["byteRange"] and sha(part) == stamp["sha"], "VOX_SOURCE_SPAN_DRIFT")
    atoms = _tokens(part)
    _need(len(atoms) == stamp["tokenCount"] and digest(atoms) == stamp["tokenSHA"], "VOX_SOURCE_TOKEN_DRIFT")
    return atoms


def _git(repo, *args):
    env = {key: val for key, val in os.environ.items() if not key.startswith("GIT_")}
    env.update(GIT_NO_REPLACE_OBJECTS="1", GIT_NO_LAZY_FETCH="1", GIT_OPTIONAL_LOCKS="0", GIT_TERMINAL_PROMPT="0")
    try:
        run = subprocess.run(["git", "--no-replace-objects", "-c", "protocol.allow=never", "-C", str(repo), *args],
                             env=env, capture_output=True, timeout=5, check=True)
    except (OSError, subprocess.SubprocessError) as error:
        raise ValueError("VOX_LOCAL_GIT_READ_FAILED") from error
    return run.stdout


def _worktree(repo, item):
    relative = Path(item["path"])
    path = repo
    for part in relative.parts:
        _need(part not in ("/", ".."), "VOX_SOURCE_PATH")
        path = path / part
        _need(not path.is_symlink(), "VOX_SOURCE_SYMLINK")
    _need(path.is_file(), "VOX_SOURCE_NOT_REGULAR")
    with path.open("rb") as stream:
        before = os.fstat(stream.fileno())
        _need(before.st_size == item["liveBytes"], "VOX_WORKTREE_SOURCE_DRIFT")
        data = stream.read(item["liveBytes"] + 1)
        after = os.fstat(stream.fileno())
    _need(before.st_ino == after.st_ino and before.st_mtime_ns == after.st_mtime_ns
          and before.st_size == after.st_size and sha(data) == item["liveSHA"], "VOX_WORKTREE_SOURCE_DRIFT")
    return data


def _verify_live(manifest):
    parent = Path(os.environ.get("SBS_REPO_ROOT", Path(__file__).resolve().parents[4]))
    repo = (parent / "vox").resolve()
    head = manifest["head"].encode()
    _need(_git(repo, "rev-parse", "--verify", "HEAD").strip() == head, "VOX_HEAD_DRIFT")
    blobs = {}
    for key, item in manifest["files"].items():
        tree = _git(repo, "ls-tree", "-z", "--full-tree", manifest["head"], "--", item["path"])
        expected = f"100644 blob {item['headBlob']}\t{item['path']}\0".encode()
        _need(tree == expected, "VOX_HEAD_TREE_DRIFT")
        old = _git(repo, "cat-file", "blob", item["headBlob"])
        _need(sha(old) == item["headSHA"], "VOX_HEAD_SOURCE_DRIFT")
        blobs[key] = _worktree(repo, item)
        _need((blobs[key] != old) == item["modified"], "VOX_WORKTREE_DIFFERENCE_DRIFT")
    for stamp in (*manifest["anchors"].values(), *manifest["checkpoints"].values()):
        atoms = _check_span(blobs, stamp)
        width = stamp["needleLength"]
        starts = [i for i in range(len(atoms) - width + 1) if digest(atoms[i:i + width]) == stamp["needleSHA"]]
        _need(starts == [stamp["needleTokenIndex"]], "VOX_LEXICAL_ANCHOR_DRIFT")
    for stamp in manifest["balancedBlocks"]:
        _balanced(_check_span(blobs, stamp))
    for key, item in manifest["files"].items():
        _need(_worktree(repo, item) == blobs[key], "VOX_WORKTREE_CHANGED_DURING_CHECK")
    _need(_git(repo, "rev-parse", "--verify", "HEAD").strip() == head, "VOX_HEAD_DRIFT")


_ENTRY = (("render-lock", "render_lock"), ("entry-version", "entry_version"))
_CHECK_CANCEL = _ENTRY + (("adopted-source-and-plan", "entry_source"), ("entry-cancel-sample", "entry_cancel"))
_RESERVE = _CHECK_CANCEL + (
    ("reservation-call", "reserve"), ("reservation-project-lock", "update_lock"),
    ("reservation-version-guard", "update"), ("reservation-row-in-closure", "reserve"),
    ("reservation-version-increment", "update_increment"), ("reservation-checked-write", "update_write"),
    ("reservation-write-returned", "write"), ("progress-before-execution", "progress_begin"),
)
_EXEC = _RESERVE + (("executor-call", "execute"),)
_SAMPLE = _EXEC + (("post-executor-cancel-sample", "post_cancel"),)
_OBJECT = _SAMPLE + (("record-and-object-call", "blob"), ("object-call-returned", "objects"),
                     ("validate-segment", "validate_segment"))
_COMMIT = _OBJECT + (("publication-call", "publish"), ("publication-project-lock", "update_lock"),
                     ("publication-version-guard", "update"))
_SOURCE_CHECK = _COMMIT + (("publication-source-guard", "source_guard"),)
_CANDIDATE = _SOURCE_CHECK + (("candidate-in-closure", "candidate"), ("completed-run-in-closure", "complete"),
                             ("publication-version-increment", "update_increment"),
                             ("publication-checked-write", "update_write"))
_PUBLISH = _CANDIDATE + (("publication-write-returned", "write"), ("progress-after-write", "progress_end"))
_FAILURE = (("failure-finalizer-branch", "failure"), ("failure-project-lock", "lock"),
            ("failure-read-and-run-lookup", "failure_lookup"))
_CLEANUP = _FAILURE + (("failure-version-increment", "failure_version"), ("failure-write-returned", "write"))


def _case(name, path, *, reserved=False, terminal=None, error=None, missing=None, object_call=False,
          entry=True, reserve=None, publish=None, source=None, entry_cancel=False, post_cancel=None, late=False):
    stale_inputs = (entry, reserve, publish, source)
    samples = (entry_cancel, post_cancel)
    condition = {
        "entryVersionMatch": entry, "reserveVersionMatch": reserve, "publishVersionMatch": publish,
        "sourceMatch": source, "entryCancelObserved": entry_cancel, "postCancelObserved": post_cancel,
        "stale": True if False in stale_inputs else None if None in stale_inputs else False,
        "sampledCancel": True if True in samples else None if None in samples else False,
        "cancelBeforePublish": True if late or True in samples else None,
        "lateCancelControl": late, "reserved": reserved, "terminalRun": terminal,
        "published": None if missing else terminal == "completed",
        "putObjectReached": object_call, "blobMayPersist": None if object_call is not True else True,
        "error": error,
    }
    return {"id": name, "path": [{"stage": stage, "anchor": pin} for stage, pin in path],
            "family": "SYNTHETIC_CONTROL" if late else "CONDITIONAL_SOURCE_PATH",
            "facts": condition, "gap": missing}


_CASES = (
    _case("clean", _PUBLISH, reserved=True, reserve=True, publish=True, source=True, post_cancel=False,
          object_call=True, terminal="completed"),
    _case("cancel_at_entry", _CHECK_CANCEL, entry_cancel=True, error="speech_cancelled"),
    _case("cancel_at_return", _SAMPLE + _CLEANUP, reserved=True, reserve=True, post_cancel=True,
          terminal="cancelled", error="speech_cancelled"),
    _case("wrong_initial_version", _ENTRY, entry=False, entry_cancel=None, error="stale_project"),
    _case("edit_before_publish", _COMMIT + _CLEANUP, reserved=True, reserve=True, publish=False, post_cancel=False,
          object_call=True, terminal="failed", error="stale_project"),
    _case("source_mismatch", _SOURCE_CHECK + _CLEANUP, reserved=True, reserve=True, publish=True, source=False,
          post_cancel=False, object_call=True, terminal="failed", error="stale_source"),
    _case("execute_error", _EXEC + _CLEANUP, reserved=True, reserve=True, terminal="failed", error="executor-error"),
    _case("validate_error_after_blob", _OBJECT + _CLEANUP, reserved=True, reserve=True, post_cancel=False,
          object_call=True, terminal="failed", error="segment-validation-error"),
    _case("write_error_after_rename", _CANDIDATE + (("publication-rename-returned", "manifest_rename"),
          ("publication-directory-sync-fails", "manifest_directory_sync")), reserved=True, reserve=True,
          publish=True, source=True, post_cancel=False, object_call=True, missing="MANIFEST_RENAME_BEFORE_DIRECTORY_SYNC_ERROR"),
    _case("unqualified_external_call", _EXEC, reserved=True, reserve=True, object_call=None,
          missing="OPAQUE_EXECUTOR_OR_STORAGE_EFFECT"),
    _case("failure_cleanup_unknown", _EXEC + _FAILURE, reserved=True, reserve=True, error="executor-error",
          missing="FAILURE_TERMINAL_WRITE_OR_RUN_LOOKUP_UNQUALIFIED"),
)
_LATE = _case("late_cancel_after_check",
              _SAMPLE + (("synthetic-cancel-after-last-sample", None),) + _PUBLISH[len(_SAMPLE):],
              reserved=True, reserve=True, publish=True, source=True, post_cancel=False, object_call=True,
              terminal="completed", late=True)


def _effect(op, aid, at):
    return {"op": op, "actor": "segment-render", "owner": "segment-render",
            "resource": "" if op == "close" else "reserved-run",
            "version": "reserved-generation:" + aid, "ticket": "invocation:" + aid, "at": at}


def build(*, live=False):
    raw = _MANIFEST.read_bytes()
    _need(sha(raw) == _MANIFEST_SHA, "VOX_MANIFEST_DIGEST")
    manifest = json.loads(raw)
    _need(manifest["format"] == "sbs.vox-token-cut/1" and len(manifest["anchors"]) == 21, "VOX_MANIFEST_SHAPE")
    if live:
        _verify_live(manifest)
    cases = {case["id"]: deepcopy(case) for case in _CASES}
    evidence = {"format": "sbs.vox-reservation-cut/1", "authority": "CONDITIONAL_RUST_TOKEN_CUT", "liveRuntime": "UNKNOWN",
                "environment": _ENVIRONMENT, "horizon": 1, "manifestRef": _MANIFEST_SHA,
                "generatorRef": sha(Path(__file__).read_bytes()), "sources": manifest,
                "scope": {
                    "command": "One render_segment_using invocation for one freshly selected reservation. Preflight and progress callbacks succeed unless a gap says otherwise. No other remembered runs are analysed.",
                    "lock": "render.lock try-lock and project.lock paths are lexical facts. Mutual exclusion, alias stability and all competing writers sharing the latter lock are assumptions.",
                    "version": "Reservation and publication guard then checked increment in update are lexical. Failure uses a separate lookup and ordinary addition. No wrap, rollback or version bypass are assumed. The event version is the captured reservation generation, never the failure path's current manifest version.",
                    "writes": "Known fulfilment assumes the exact run is found and its terminal manifest write returns successfully. Candidate append and completed status in a closure are not a successful write. A post-rename error can coexist with visible effects; durability and fallback cleanup remain open.",
                    "object": "A returned put_object can precede rejection; reuse, residue, cleanup and durable persistence are not established. No audio, worker, app or storage is executed.",
                    "cancel": "An actual sampled true excludes publishing in this cut. A missed or unvisited sample does not show that no cancellation happened. The late-cancel scenario is a separate synthetic comparison only.",
                    "boundary": "A subsequent command is outside the cut. Panic, crashes, arbitrary callback effects, lock behavior and execution coverage are not established.",
                }, "auditActions": list(cases), "knownActions": [case["id"] for case in _CASES if not case["gap"]],
                "unknownActions": [case["id"] for case in _CASES if case["gap"]],
                "cases": list(cases.values()), "syntheticControls": [deepcopy(_LATE)]}

    def step(state, action):
        if state["commandUsed"]:
            return {"sourceOutcome": "unknown", "afterPrefix": state, "journal": [],
                    "outcome": {"kind": "unknown", "reason": _OUTSIDE}}
        case = cases[action["id"]]
        journal = deepcopy(case["path"])
        gap = case["gap"]
        out = {"kind": "unknown", "reason": gap} if gap else {"kind": "return"}
        return {"sourceOutcome": "unknown" if gap else "normal-live", "afterPrefix": {"commandUsed": True},
                "journal": journal, "outcome": {**out, **case["facts"]}}

    actions = [{"id": aid, "params": {}, "choices": {"conditionalPath": aid}} for aid in cases]
    source = Relation(digest(evidence), {"commandUsed": False}, actions, step, environment=_ENVIRONMENT).snapshot()
    effects = {}
    for row in source["rows"]:
        sid, aid = row["stateId"], row["actionId"]
        case = cases[aid]
        stages = [event["stage"] for event in row["journal"]]
        selected = []
        if "reservation-write-returned" in stages:
            selected.append(_effect("create", aid, stages.index("reservation-write-returned")))
            if case["facts"]["terminalRun"] is not None:
                terminal = "publication-write-returned" if case["facts"]["terminalRun"] == "completed" else "failure-write-returned"
                selected.extend([_effect("fulfil", aid, stages.index(terminal)), _effect("close", aid, len(stages))])
        effects[sid, aid] = selected
    return source, effects, {}, evidence
