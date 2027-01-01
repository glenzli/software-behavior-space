"""Declared schedules test the monitor independently of either front end."""
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from src.obligation.balance import balance
from src.obligation.certificate import check, issue, report
from src.obligation.product import validate
from src.obligation.protocol import compile_plan
from src.obligation.residence import verify


def load(name):
    return json.loads((ROOT / "experiments/obligation" / (name + ".json")).read_bytes())


class ProtocolTest(unittest.TestCase):
    def setUp(self):
        self.plan, self.cancel, self.rule = load("handoff"), load("cancel"), load("safety")

    def assert_path(self, plan, reason, distance, *, unknown=False):
        result = report(issue("plan", plan, self.rule))
        self.assertEqual(result["status"], "UNKNOWN" if unknown else "MODEL_COUNTEREXAMPLE")
        self.assertEqual(result["reason"], reason)
        self.assertEqual(result["unknown" if unknown else "bad"]["distance"], distance)
        self.assertEqual(result["safeThrough"], distance - 1)
        self.assertEqual(result["invariant"], "UNKNOWN")

    def test_handoff_moves_obligation_not_origin_and_delivery_is_not_fulfilment(self):
        proof = issue("plan", self.plan, self.rule)
        self.assertEqual(report(proof)["invariant"], "ALL_FINITE_PREFIXES")
        self.assertEqual(proof["authority"], "DECLARED_PROTOCOL")
        pending = [s["values"]["live"] for s in proof["finalProduct"]["states"]]
        self.assertEqual(list(map(len, pending)), [0, 1, 1, 1, 0])
        sent, moved, arrived = [x[0] for x in pending if x]
        self.assertEqual(moved, dict(sent, holder="worker"))
        self.assertEqual(arrived, dict(moved, delivery="delivered"))
        self.assertEqual(arrived["owner"], "producer")
        self.plan["steps"][2].append(self.plan["steps"][-1][-1])
        self.assert_path(self.plan, "UNDISCHARGED_AT_BOUNDARY", 3)

    def test_missing_misbound_or_denied_authority(self):
        for plan, ref, op in ((self.plan, "ack", "TRANSFER"), (self.cancel, "permit", "CANCEL")):
            with self.subTest(op):
                grant = plan["grants"][ref]
                grant["verdict"] = "deny"
                self.assert_path(plan, "FORBIDDEN_" + op, 2)
                grant["verdict"] = "allow"
                grant["subject"]["ticket"] = "unrelated"
                self.assert_path(plan, "MISSING_" + op + "_EVIDENCE", 2, unknown=True)
                plan["grants"].clear()
                self.assert_path(plan, "MISSING_" + op + "_EVIDENCE", 2, unknown=True)

    def test_permitted_cancel_does_not_retract_a_dispatched_effect(self):
        self.assertEqual(report(issue("plan", self.cancel, self.rule))["safeThrough"], 100)
        self.cancel["steps"][0].append(self.plan["steps"][0][1])
        self.assert_path(self.cancel, "OUTSTANDING_EFFECT", 2)

    def test_stale_identity_or_actor(self):
        for field in ("version", "ticket", "resource", "owner", "actor"):
            with self.subTest(field):
                other = deepcopy(self.plan)
                other["steps"][3][0][field] = "stale"
                self.assert_path(other, "WRONG_HOLDER" if field == "actor" else "UNMATCHED_OBLIGATION", 4)
        self.plan["steps"][2][0]["actor"] = "producer"
        self.assert_path(self.plan, "WRONG_HOLDER", 3)

    def test_delivery_is_linear(self):
        for op, error in [("deliver", "NO_PENDING_DELIVERY"), ("dispatch", "REPEATED_DISPATCH")]:
            other = deepcopy(self.plan)
            other["steps"][2].append({**other["steps"][2][0], "op": op})
            self.assert_path(other, error, 3)
        self.plan["steps"][2].clear()
        self.assert_path(self.plan, "OUTSTANDING_EFFECT", 4)

    def test_age_survives_transfer_and_is_checked_at_command_end(self):
        self.rule["due"] = 2
        self.assert_path(self.plan, "DEADLINE_EXCEEDED", 3)
        self.assertEqual(report(issue("plan", self.plan, dict(self.rule, due=3)))["safeThrough"], 100)
        self.rule["due"] = 0
        self.assert_path(self.cancel, "DEADLINE_EXCEEDED", 1)
        self.cancel["steps"] = [sum(self.cancel["steps"], [])]
        self.assertEqual(report(issue("plan", self.cancel, self.rule))["safeThrough"], 100)

    def test_longest_persistent_paths_and_bad_rank(self):
        for plan, due in ((self.plan, 3), (self.cancel, 1)):
            proof = issue("plan", plan, self.rule)
            bound = proof["bound"]
            self.assertEqual((bound["status"], bound["due"]), ("TIGHT_BOUND", due))
            self.assertTrue(bound["check"]["checked"])
            for n in (due - 1, due):
                explicit = report(issue("plan", plan, dict(self.rule, due=n)))
                self.assertEqual(explicit["status"] == "PROVED_CONDITIONAL", n == due)
            broken = deepcopy(bound)
            broken["ranks"][-1][-1] += 1
            with self.assertRaisesRegex(ValueError, "BOUND_EQUATION"):
                verify(proof["finalProduct"], broken)

    def test_safety_does_not_imply_progress(self):
        self.plan["steps"] = self.plan["steps"][:1]
        proof = issue("plan", self.plan, self.rule)
        self.assertEqual(report(proof)["invariant"], "ALL_FINITE_PREFIXES")
        self.assertEqual(proof["finalProduct"]["states"][-1]["values"]["count"], 1)
        self.rule["due"] = 2
        self.assert_path(self.plan, "DEADLINE_EXCEEDED", 3)

    def test_reject_ambiguous_generations_and_reused_authority(self):
        for i, reason in ((0, "REUSED_GENERATION"), (1, "REUSED_GRANT")):
            other = deepcopy(self.plan)
            other["steps"].append(other["steps"][i])
            with self.assertRaisesRegex(ValueError, reason):
                compile_plan(other)
        for invalid in (dict(H=-1), dict(H=101), dict(H=False), dict(due=True), dict(due=9), dict(extra=0)):
            with self.assertRaises(ValueError):
                validate({**self.rule, **invalid})

    def test_conservation_and_stale_bindings_are_checked(self):
        proof = issue("plan", self.plan, self.rule)
        check(proof, deepcopy(proof))
        for field, error in (("origin", "STALE_SOURCE_OR_PLAN"), ("request", "STALE_REQUIREMENT"),
                             ("tools", "STALE_TOOLS"), ("quotient", "INVALID_PROOF")):
            with self.assertRaisesRegex(ValueError, error):
                check(proof, {**proof, field: {}})
        for field, error in (("delivery", "DELIVERY_BALANCE"), ("holder", "OBLIGATION_BALANCE")):
            product = deepcopy(proof["finalProduct"])
            product["states"][2]["values"]["live"][0][field] = "none"
            with self.assertRaisesRegex(ValueError, error):
                balance(product)
