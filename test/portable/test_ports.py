"""Scope isolation and two independent checks on the minimal shared protocol."""
from copy import deepcopy
import unittest
from unittest.mock import Mock

from src.feedback.ports import Cut, adapter
from src.feedback.runtime import digest, sha
from src.feedback.solve import solve, validate


class PortsTest(unittest.TestCase):
    def test_exact_typed_membership_and_missing_coverage(self):
        relation = {"sourceReceiptDigest": "fixture", "kind": "STEP_RELATION", "environment": "fixture",
                    "states": [{"id": "start", "values": {"x": [True]}}],
                    "actions": [{"id": "a", "params": {}, "choices": {}}],
                    "rows": [{"stateId": "start", "actionId": "a", "afterStateId": "start", "journal": [],
                              "sourceOutcome": "normal-live", "outcome": {"kind": "return", "value": None},
                              "environmentId": digest({}), "afterPrefix": {"x": [True]}}]}
        req = {"initial": ["start"], "actions": ["a"], "H": 1, "role": "membership",
               "format": "sbs.evaluate/1", "unit": "action", "environment": "fixture"}

        def evaluate(predicate, env="fixture"):
            return solve(relation, dict(req, forbidden=predicate, environment=env))["status"]

        one = ["contains", ["read", "before", "x"], ["lit", 1]]
        self.assertEqual(evaluate(one), "PROVED_CONDITIONAL")
        self.assertEqual(evaluate(["not", one]), "MODEL_COUNTEREXAMPLE")
        self.assertEqual(evaluate(["contains", ["lit", "text"], ["lit", "t"]]), "UNKNOWN")
        self.assertEqual(evaluate(["not", ["read", "before", "absent"]]), "UNKNOWN")
        with self.assertRaises(ValueError):
            evaluate(one, "different")
        for bad in (["not"], ["not", ["lit", 1]], ["contains", ["lit", []]]):
            with self.assertRaises(ValueError):
                validate(bad)
        with self.assertRaisesRegex(ValueError, "UNSUPPORTED_SCOPE"):
            adapter("fixture")

    def test_acquisition_is_local_and_preserves_the_original_prefix(self):
        raw, ir = b"local", {"op": "fixture"}
        receipt = {"sourceSHA": sha(raw), "irDigest": digest(ir)}
        state, action = {"x": False}, {"id": "a", "params": {}, "choices": {}}
        hole = {"at": {"line": 8}, "kind": "external", "id": "wait", "outcome": {"kind": "unknown"}}
        partial = {"sourceOutcome": "unknown", "journal": [{"kind": "write", "value": True}, hole]}
        answer = {"kind": "ok", "value": None}
        step = {"journal": [partial["journal"][0], dict(hole, outcome=answer)], "sourceOutcome": "normal-live"}
        evidence = {"sourceSHA": sha(raw), "irDigest": digest(ir), "sourceReceiptDigest": digest(receipt),
                    "state": state, "action": action, "stepDigest": digest(step), "partialDigest": digest(partial),
                    "choice": answer, "observed": {"done": True},
                    "missing": {"id": "wait", "journalIndex": 1, "at": hole["at"]}}
        acquire = Mock(return_value={"evidence": evidence, "step": step})
        cut = Cut(ir, receipt, state, [action], {}, ("wait",), Mock(), acquire)
        with self.assertRaisesRegex(ValueError, "UNBOUND_SOURCE"):
            cut.source(b"other", "fixture", {})
        self.assertIs(cut.checked_acquire(state, action, partial)["step"], step)
        for alteration in ({"x": 0}, {"x": True}):
            with self.assertRaisesRegex(ValueError, "UNBOUND_OBSERVATION"):
                cut.checked_acquire(alteration, action, partial)
        forgery = deepcopy(step)
        forgery["journal"][0]["value"] = False
        acquire.return_value = {"step": forgery, "evidence": dict(evidence, stepDigest=digest(forgery))}
        with self.assertRaisesRegex(ValueError, "PREFIX_CHANGED"):
            cut.checked_acquire(state, action, partial)
