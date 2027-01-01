"""Realize a freshly issued model witness on one synthetic worker instance."""

import __future__
import ast
import contextlib
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
from types import SimpleNamespace
import unittest

from experiments.feedback.fixture import original


ROOT = Path(__file__).resolve().parents[2]
MUTANT = ROOT / "experiments/observation-certificates/python-vertical-slice/py/ocr-private-mutation.py.txt"
REQUEST = ROOT / "experiments/feedback/example-return-identity.json"
MUTANT_SHA = "52025f3b202849bd0d7d365d7d003d1436e21f7b58ac75e38e1cf18b81e683e6"
ORIGINAL_SHA = "1492e0f415dc977ef28771db1495cd5cf421e64ad049834247ff4516410fd329"
OPEN, FAIL, RETRY = "D0/R0/scope-exit-unknown", "D0/R1/construct-fail", "D0/R1/ok"


class ConstructionFailed(Exception):
    pass


def engine_value(engine):
    return None if engine is None else {"ref": "engine", "id": list(engine.identity)}


def replay(source, expected_sha, word):
    if hashlib.sha256(source).hexdigest() != expected_sha:
        raise AssertionError("unexpected worker source bytes")
    module = ast.parse(source)
    functions = [stmt for stmt in module.body if isinstance(stmt, ast.FunctionDef) and stmt.name == "_load_engine"]
    if len(functions) != 1 or functions[0].decorator_list:
        raise AssertionError("expected one undecorated worker function")
    excerpt = ast.Module(body=functions, type_ignores=[])
    code = compile(excerpt, "<pinned-ocr-function>", "exec", flags=__future__.annotations.compiler_flag, dont_inherit=True)

    mode = None
    constructors = []

    def construct(*, text_detection_model_dir, text_recognition_model_dir, **_settings):
        identity = (text_detection_model_dir, text_recognition_model_dir)
        if mode == "construct-fail":
            constructors.append({"args": list(identity), "outcome": {"kind": "throw", "reason": "construct"}})
            raise ConstructionFailed("construct")
        engine = SimpleNamespace(identity=identity)
        constructors.append({"args": list(identity), "outcome": {"kind": "ok", "value": engine_value(engine)}})
        return engine

    def local_import(name, _globals, _locals, fromlist, level):
        if name != "paddleocr" or tuple(fromlist) != ("PaddleOCR",) or level != 0:
            raise AssertionError("unexpected import inside isolated function")
        return SimpleNamespace(PaddleOCR=construct)

    env = {"__builtins__": {"__import__": local_import}, "contextlib": contextlib, "io": io,
           "OCR_ENGINE": None, "OCR_MODEL_IDENTITY": None}
    exec(code, env)

    def snapshot():
        identity = env["OCR_MODEL_IDENTITY"]
        return {"OCR_ENGINE": engine_value(env["OCR_ENGINE"]),
                "OCR_MODEL_IDENTITY": None if identity is None else {"tuple": list(identity)}}

    rows = []
    for action in word:
        detection, recognition, mode = action.split("/")
        before, start = snapshot(), len(constructors)
        returned = None
        try:
            returned = env["_load_engine"](detection, recognition)
            outcome = {"kind": "return", "value": engine_value(returned)}
        except ConstructionFailed as error:
            outcome = {"kind": "external-throw", "reason": str(error)}
        rows.append({"before": before, "after": snapshot(), "outcome": outcome, "returned": returned,
                     "cached": env["OCR_ENGINE"], "constructors": constructors[start:]})
    return rows


class CounterexampleWitnessTest(unittest.TestCase):
    def assert_stale_return(self, cached):
        first, failed, stale = cached
        self.assertEqual([len(row["constructors"]) for row in cached], [1, 1, 0])
        self.assertEqual(failed["after"]["OCR_MODEL_IDENTITY"], {"tuple": ["D0", "R1"]})
        self.assertIs(first["returned"], failed["cached"])
        self.assertIs(stale["returned"], first["returned"])
        self.assertIs(stale["returned"], stale["cached"])
        self.assertEqual(stale["returned"].identity, ("D0", "R0"))

    def test_budgeted_counterexample_replays_with_real_cache_object_identity(self):
        mutant = MUTANT.read_bytes()
        self.assertEqual(hashlib.sha256(mutant).hexdigest(), MUTANT_SHA)
        request = json.loads(REQUEST.read_bytes())
        self.assertEqual(request["actions"], [OPEN, RETRY, FAIL])
        request["H"] = 3
        process = subprocess.run(
            [sys.executable, "-I", "-S", "-B", "scripts/evaluate.py", "--source", str(MUTANT),
             "--request", "-", "--budget", "1"],
            cwd=ROOT, input=json.dumps(request).encode(), capture_output=True, timeout=30,
        )
        self.assertEqual(process.returncode, 0, (process.stdout[:400], process.stderr))
        result = json.loads(process.stdout)
        self.assertEqual((result["format"], result["status"], result["liveRuntime"]),
                         ("sbs.evaluation/1", "MODEL_COUNTEREXAMPLE", "UNKNOWN"))
        self.assertEqual(result["source"]["sourceSHA"], MUTANT_SHA)
        self.assertEqual(result["requirement"], request)
        self.assertEqual(result["budget"], 1)
        self.assertEqual(result["work"]["acquired"], 1)
        [initial, refined] = result["stages"]
        self.assertEqual(initial["status"], "UNKNOWN")
        self.assertEqual(initial["unknown"], {"distance": 1, "word": [OPEN]})
        self.assertEqual(refined["status"], "MODEL_COUNTEREXAMPLE")
        word = refined["bad"]["word"]
        self.assertEqual((refined["bad"]["distance"], len(word), word[:2]), (3, 3, [OPEN, FAIL]))
        self.assertIn(word[-1], (FAIL, RETRY))
        [probe] = result["probes"]
        self.assertEqual((probe["stateId"], probe["actionId"], probe["call"]["id"]),
                         ("state_0", OPEN, "redirect-err.exit"))
        self.assertIn({"stateId": "state_0", "actionId": OPEN, "word": [OPEN], "kind": "SOURCE"}, initial["frontier"])
        self.assertTrue(refined["frontier"])
        self.assertFalse(any((point["stateId"], point["actionId"]) == ("state_0", OPEN)
                             for point in refined["frontier"]))

        modeled = result["relations"][refined["semanticRef"]]
        states = {state["id"]: state["values"] for state in modeled["states"]}
        actions = {action["id"]: action for action in modeled["actions"]}
        steps = {}
        for ref in modeled["rows"]:
            step = result["rows"][ref]
            steps[step["stateId"], step["actionId"]] = step
        cached = replay(mutant, MUTANT_SHA, word)
        [state] = request["initial"]
        for aid, observed in zip(word, cached, strict=True):
            step = steps[state, aid]
            detection, recognition, _ = aid.split("/")
            self.assertEqual(actions[aid]["params"], {"detection_model": detection, "recognition_model": recognition})
            self.assertEqual(observed["before"], states[state])
            self.assertEqual(observed["outcome"], step["outcome"])
            source_outcome = "caught-exception-live" if observed["outcome"]["kind"] == "external-throw" else "normal-live"
            self.assertEqual(step["sourceOutcome"], source_outcome)
            state = step["afterStateId"]
            self.assertEqual(observed["after"], step["afterPrefix"])
            self.assertEqual(observed["after"], states[state])
            modeled_calls = [{"args": entry["args"], "outcome": entry["outcome"]}
                             for entry in step["journal"] if entry["kind"] == "external" and entry["id"] == "construct"]
            self.assertEqual(observed["constructors"], modeled_calls)
        self.assert_stale_return(cached)

        source = original()
        clean = replay(source, ORIGINAL_SHA, word)
        if word[-1] == FAIL:
            self.assertEqual([len(row["constructors"]) for row in clean], [1, 1, 1])
            for failure in clean[1:]:
                self.assertEqual(failure["outcome"], cached[1]["outcome"])
                self.assertEqual(failure["after"], failure["before"])
                self.assertIs(failure["cached"], clean[0]["returned"])
            retry_word = [*word[:2], RETRY]
            self.assert_stale_return(replay(mutant, MUTANT_SHA, retry_word))
            clean = replay(source, ORIGINAL_SHA, retry_word)
        first_ok, failed_cleanly, retried = clean
        self.assertEqual([len(row["constructors"]) for row in clean], [1, 1, 1])
        self.assertEqual(failed_cleanly["outcome"], cached[1]["outcome"])
        self.assertEqual(failed_cleanly["after"], failed_cleanly["before"])
        self.assertIs(failed_cleanly["cached"], first_ok["returned"])
        self.assertIsNot(retried["returned"], first_ok["returned"])
        self.assertIs(retried["returned"], retried["cached"])
        self.assertEqual(retried["returned"].identity, ("D0", "R1"))
