"""Qualification and one-edge acquisition for the reviewed OCR lifecycle slice."""

import __future__
import ast
import contextlib
from copy import deepcopy
from functools import lru_cache
import io
import json
import subprocess
import sys
import threading
import tokenize
from types import SimpleNamespace
import unicodedata

from .ports import Cut
from .runtime import BASE, canonical, checked, digest, files, sha


PY = BASE / "py"


def dependencies():
    return {**files("src/feedback/ocr.py"), "frontend": checked(PY, "MANIFEST.sha256",
            "eb00f2bebec86db3b9a2b9f5f96bbf9d0a31a31ffbb85a3cc48250a7eee79610",
            ["adapter.py", "lifecycle-frontend.py", "fixtures.py", "verify.py", "cli.py"])}


PINS = dependencies()
sys.path.insert(0, str(PY))
try:
    import adapter
    import fixtures
finally:
    sys.path.pop(0)


def cli(request):
    launcher = ("import runpy,sys; sys.path.insert(0,sys.argv[1]);"
                "runpy.run_path(sys.argv[1]+'/cli.py',run_name='__main__')")
    if dependencies() != PINS:
        raise ValueError("DEPENDENCY_DRIFT")
    completed = subprocess.run(
        [sys.executable, "-I", "-S", "-B", "-c", launcher, str(PY)],
        input=canonical(request).encode(), capture_output=True, timeout=8, check=True)
    return json.loads(completed.stdout)


@contextlib.contextmanager
def admit(raw):
    _need(len(raw) <= 32_768, "OCR_SOURCE_BYTES")
    q = qualify(raw)
    yield Cut(q["ir"], q["sourceReceipt"], dict.fromkeys(_MANIFEST["globals"]), q["actions"],
              _MANIFEST["scope"], (_MISSING,), lambda s, a: base_step(q, s, a),
              lambda s, a, partial: acquire(q, s, a, partial))


_ENTRY = "_load_engine"
_MISSING = "redirect-err.exit"
_MANIFEST = deepcopy(fixtures.ocr)
_STEPS = {"sourceOutcome", "outcome", "afterPrefix", "journal"}
_REVIEWED = {
    "515a80ab875511c817dc674d7b45e6c03c56bba82791836b16d7de2873778f96": {
        "variant": "fixed-original",
        "checkedSourceSHA": "1492e0f415dc977ef28771db1495cd5cf421e64ad049834247ff4516410fd329",
        "tokensSHA": "cedef3efabeb7e403ecd4bd3680f47aa915a0be514a9bb1464574b07db3d94ac",
    },
    "dd25def0b21b213387d80372863a285c8ed6b853ad6a63367f49781b865a093d": {
        "variant": "private-counterfactual",
        "checkedSourceSHA": "52025f3b202849bd0d7d365d7d003d1436e21f7b58ac75e38e1cf18b81e683e6",
        "tokensSHA": "18ca543056c9454f3704c47328dad3b0a882d765f960698f95088ed9a0fa3dd1",
    },
}
_LAYOUT = {tokenize.ENCODING, tokenize.COMMENT, tokenize.NL, tokenize.NEWLINE,
           tokenize.INDENT, tokenize.DEDENT, tokenize.ENDMARKER}
_ACTIONS = {row["id"]: row for row in fixtures.actions("ocr", True)}
_PARAMS = ("detection_model", "recognition_model")
_PAIRS = [tuple(row["params"][key] for key in _PARAMS) for row in _ACTIONS.values() if row["id"].endswith("/ok")]


def _need(condition, code):
    if not condition:
        raise ValueError(code)


def _compiler():
    # The prior bridge uses CPython 3.14's deferred annotations for the isolated definition.
    _need(sys.implementation.name == "cpython" and sys.version_info[:2] == (3, 14), "OCR_CPYTHON_314_REQUIRED")
    _need(sys.flags.optimize == 0, "OCR_OPTIMIZED_RUNTIME")
    return {"implementation": "cpython", "version": list(sys.version_info[:3]), "optimization": 0}


@lru_cache(maxsize=8)
def _review(text):
    try:
        raw = text.encode("utf-8")
    except UnicodeEncodeError as exc:
        raise ValueError("OCR_SOURCE_ENCODING") from exc
    _need(0 < len(raw) <= 1024 * 1024, "OCR_SOURCE_BYTES")
    _need(not any(unicodedata.category(char) == "Cf" for char in text), "OCR_INVISIBLE_SOURCE")
    try:
        encoding, _ = tokenize.detect_encoding(io.BytesIO(raw).readline)
        _need(encoding == "utf-8", "OCR_SOURCE_ENCODING")
        tokens = [(row.exact_type, row.string) for row in tokenize.tokenize(io.BytesIO(raw).readline)
                  if row.type not in _LAYOUT]
        tree = ast.parse(text, type_comments=True)
        tree_id = sha(ast.dump(tree, include_attributes=False, show_empty=True).encode())
    except (SyntaxError, tokenize.TokenError, RecursionError) as exc:
        raise ValueError("OCR_SOURCE_SYNTAX") from exc
    pin = _REVIEWED.get(tree_id)
    _need(pin is not None and pin["tokensSHA"] == digest(tokens), "OCR_UNREVIEWED_SOURCE")
    return tree_id


def _request(operation, text, **fields):
    try:
        result = cli({"operation": operation, "source": text, "manifest": _MANIFEST, **fields})
    except (OSError, subprocess.SubprocessError, ValueError) as exc:
        raise ValueError("OCR_FRONTEND_FAILURE") from exc
    _need(type(result) is dict and result.get("status") == "QUALIFIED", "OCR_FRONTEND_" + operation.upper())
    return result


@lru_cache(maxsize=8)
def _verified_nodes(text, ir_key):
    ir = json.loads(ir_key)
    result = _request("verify", text, ir=ir)
    report = result.get("lockstep", {})
    count = report.get("checkedNodes")
    _need(result.get("irDigest") == digest(ir) and report.get("status") == "QUALIFIED"
          and type(count) is int and count > 0, "OCR_LOCKSTEP")
    return count


def _receipt(text, ir):
    compiler = _compiler()
    tree_id = _review(text)
    pins = PINS["frontend"]
    count = _verified_nodes(text, canonical(ir))
    header = ir["sourceReceipt"]
    _need(header["sourceSHA"] == sha(text.encode()) and header["entry"] == _ENTRY
          and header["manifestDigest"] == digest(_MANIFEST)
          and header["frontendSHA"] == pins["lifecycle-frontend.py"], "OCR_SOURCE_BINDING")
    return {"format": "sbs.feedback.ocr-source/1", "sourceSHA": header["sourceSHA"],
            "irDigest": digest(ir), "astSHA": tree_id, **_REVIEWED[tree_id], "compiler": compiler,
            "cliSHA": pins["cli.py"], "adapterSHA": pins["adapter.py"], "checkerSHA": pins["verify.py"],
            "frontendSHA": pins["lifecycle-frontend.py"], "fixtureSHA": pins["fixtures.py"],
            "manifestDigest": header["manifestDigest"], "actionsDigest": digest(list(_ACTIONS.values())),
            "slice": deepcopy(header["slice"]), "lockstep": {"status": "QUALIFIED", "checkedNodes": count}}


def qualify(raw: bytes) -> dict:
    """Qualify the supplied bytes afresh against the old frontend and verifier."""
    _compiler()
    _need(type(raw) is bytes and 0 < len(raw) <= 1024 * 1024, "OCR_SOURCE_BYTES")
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise ValueError("OCR_SOURCE_ENCODING") from exc
    _review(text)
    result = _request("qualify", text)
    ir = result["ir"]
    receipt = _receipt(text, ir)
    _need(all(result.get(key) == receipt[key] for key in ("lockstep", "adapterSHA", "checkerSHA")),
          "OCR_FRONTEND_BINDING")
    return {"text": text, "ir": ir, "sourceReceipt": receipt, "actions": deepcopy(list(_ACTIONS.values()))}


def _bound(q, state, action):
    _need(type(q) is dict and type(q.get("text")) is str and type(q.get("ir")) is dict, "OCR_QUALIFICATION_SHAPE")
    receipt = _receipt(q["text"], q["ir"])
    _need(q.get("sourceReceipt") == receipt, "OCR_QUALIFICATION_BINDING")
    _need(type(state) is dict and set(state) == set(_MANIFEST["globals"]), "OCR_STATE_DOMAIN")
    engine, identity = state["OCR_ENGINE"], state["OCR_MODEL_IDENTITY"]
    _need(engine is None or any(engine == adapter.ref("engine", *pair) for pair in _PAIRS), "OCR_STATE_DOMAIN")
    _need(identity is None or any(identity == adapter.tup(list(pair)) for pair in _PAIRS), "OCR_STATE_DOMAIN")
    _need(type(action) is dict and type(action.get("id")) is str and action == _ACTIONS.get(action["id"]), "OCR_ACTION_DOMAIN")
    return receipt


def _external(step):
    return [{key: row[key] for key in ("id", "args", "outcome")}
            for row in step["journal"] if row["kind"] == "external"]


def _same_native(step, native):
    return (step["outcome"] == native["outcome"] and step["afterPrefix"] == native["afterPrefix"]
            and _external(step) == native["external"])


def base_step(q, state, action):
    _bound(q, state, action)
    step = adapter.execute(q["ir"], _MANIFEST, state, action)
    _need(set(step) == _STEPS, "OCR_STEP_SHAPE")
    if step["sourceOutcome"] != "unknown":
        try:
            native = fixtures.native("ocr", q["text"], _MANIFEST, state, action)
        except Exception as exc:
            raise ValueError("OCR_NATIVE_FAILURE") from exc
        _need(_same_native(step, native), "OCR_NATIVE_MISMATCH")
    return step


def _observe_exit(text, state, action):
    _compiler()
    _review(text)
    _need(threading.active_count() == 1, "OCR_REDIRECT_THREADING")
    _, function = adapter.function(text, _ENTRY)
    flags = __future__.annotations.compiler_flag
    code = compile(ast.Module(body=[function], type_ignores=[]), "reviewed-ocr-slice.py", "exec",
                   flags=flags, dont_inherit=True, optimize=0)
    reads = {slot: fixtures.decode(value) for slot, value in state.items()}
    before = sys.stdout, sys.stderr
    external, scopes = [], []
    at_hole = None

    def snapshot():
        return {slot: fixtures.encode(reads[slot]) for slot in _MANIFEST["globals"]}

    def log(event, args, value):
        choice = {"kind": "ok", "value": fixtures.encode(value)}
        external.append({"id": event, "args": args, "outcome": choice})

    class ObservedRedirect:
        def __init__(self, name, stream, redirect, target):
            self.name, self.stream, self.target = name, stream, target
            self.manager = redirect(target)

        def __enter__(self):
            self.previous = getattr(sys, self.stream)
            value = self.manager.__enter__()
            _need(value is self.target and getattr(sys, self.stream) is self.target
                  and self.previous is not self.target, "OCR_REDIRECT_ENTER")
            log(self.name + ".enter", [], None)
            return value

        def __exit__(self, exc_type, exc_value, exc_traceback):
            nonlocal at_hole
            active = getattr(sys, self.stream) is self.target
            if self.name == "redirect-err":
                at_hole = snapshot()
            value = self.manager.__exit__(exc_type, exc_value, exc_traceback)
            restored = getattr(sys, self.stream) is self.previous
            _need(active and restored and exc_type is None and value is None, "OCR_REDIRECT_EXIT")
            log(self.name + ".exit", [], value)
            scopes.append({"capability": self.name, "activeAtExit": active, "restored": restored, "returned": value})
            return value

    def construct(**kwargs):
        pair = [kwargs.pop("text_detection_model_dir"), kwargs.pop("text_recognition_model_dir")]
        _need(pair == [action["params"][key] for key in _PARAMS] and kwargs == {
            "use_doc_orientation_classify": False, "use_doc_unwarping": False,
            "use_textline_orientation": False, "engine": "onnxruntime", "device": "cpu"}, "OCR_CONSTRUCTOR_SCOPE")
        token = fixtures.decode(adapter.ref("engine", *pair))
        log("construct", pair, token)
        return token

    def importer(name, globals=None, locals=None, fromlist=(), level=0):
        _need(name == "paddleocr" and tuple(fromlist) == ("PaddleOCR",) and level == 0, "OCR_IMPORT_SCOPE")
        log("import-paddleocr", [], None)
        return SimpleNamespace(PaddleOCR=construct)

    redirects = SimpleNamespace(
        redirect_stdout=lambda target: ObservedRedirect("redirect-out", "stdout", contextlib.redirect_stdout, target),
        redirect_stderr=lambda target: ObservedRedirect("redirect-err", "stderr", contextlib.redirect_stderr, target),
    )
    reads.update(__builtins__={"__import__": importer}, contextlib=redirects, io=SimpleNamespace(StringIO=io.StringIO))
    try:
        exec(code, reads)
        returned = reads[_ENTRY](**action["params"])
    finally:
        intact = sys.stdout is before[0] and sys.stderr is before[1]
        if not intact:
            sys.stdout, sys.stderr = before
    _need(intact and returned is not None and returned is reads["OCR_ENGINE"], "OCR_NATIVE_RETURN")
    return {"outcome": {"kind": "return", "value": fixtures.encode(returned)}, "afterPrefix": snapshot(),
            "atHole": at_hole, "external": external, "scopes": scopes, "streamsRestored": intact}


def acquire(q, state, action, partial):
    """Acquire one missing outcome from a fresh, exact controlled episode."""
    receipt = _bound(q, state, action)
    expected = adapter.execute(q["ir"], _MANIFEST, state, action)
    _need(partial == expected, "OCR_PARTIAL_MISMATCH")
    journal = expected["journal"]
    last = journal[-1] if journal else {}
    _need(expected["sourceOutcome"] == "unknown" and _MISSING not in action["choices"]
          and last.get("kind") == "external" and last.get("id") == _MISSING and last.get("args") == []
          and last.get("outcome") == {"kind": "unknown", "reason": "missing qualified external outcome"},
          "OCR_MISSING_EXIT_REQUIRED")
    try:
        native = _observe_exit(q["text"], state, action)
    except Exception as exc:
        raise ValueError("OCR_ACQUISITION_FAILURE") from exc
    prefix = _external(expected)[:-1]
    _need(native["atHole"] == expected["afterPrefix"] and native["external"][:len(prefix)] == prefix,
          "OCR_ACQUISITION_PREFIX")
    tail = native["external"][len(prefix):]
    _need([row["id"] for row in tail] == [_MISSING, "redirect-out.exit"] and len(native["scopes"]) == 2,
          "OCR_ACQUISITION_ORDER")
    choice = tail[0]["outcome"]
    _need(choice == {"kind": "ok", "value": None} and native["streamsRestored"], "OCR_ACQUISITION_EXIT")
    completed = deepcopy(action)
    completed["choices"][_MISSING] = [choice]
    rerun = _request("step", q["text"], ir=q["ir"], state=state, action=completed)
    step = rerun.get("step")
    _need(rerun.get("irDigest") == receipt["irDigest"] and step == adapter.execute(q["ir"], _MANIFEST, state, completed)
          and step["sourceOutcome"] == "normal-live" and _same_native(step, native), "OCR_ACQUISITION_MISMATCH")
    hole = len(journal) - 1
    _need(step["journal"][:hole] == journal[:-1] and step["journal"][hole] == {**last, "outcome": choice},
          "OCR_ACQUISITION_JOURNAL")
    return {"step": step, "evidence": {"format": "sbs.feedback.ocr-acquisition/1",
            "sourceSHA": receipt["sourceSHA"], "sourceReceiptDigest": digest(receipt), "irDigest": receipt["irDigest"],
            "variant": receipt["variant"], "compiler": receipt["compiler"],
            "environment": "single isolated CPython call; stdlib contextlib; synthetic import and OCR constructor",
            "state": deepcopy(state), "action": deepcopy(action), "partialDigest": digest(partial),
            "missing": {"id": _MISSING, "journalIndex": hole, "at": deepcopy(last["at"])},
            "choice": choice, "observed": native, "stepDigest": digest(step)}}
