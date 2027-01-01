"""Bounded policy eligibility, exact quotients and negative controls."""
from copy import deepcopy
import unittest

from experiments.compatibility.replay import PAGE, REGION, model, read, request
from experiments.compatibility.structure import waiting_design
from src.compatibility.certificate import issue
from src.compatibility.projection import inspect, one_step_bound


class ProjectionTest(unittest.TestCase):
    def setUp(self):
        self.queue = read(model("promote-queue"))
        self.pair = [read(PAGE), read(REGION)]
        self.third = read(request("single-queue-reply"))

    def test_policy_and_observation_scope_change_the_smallest_machine(self):
        before = inspect(self.queue, self.pair, ["held"])
        self.assertEqual(before["status"], "DISTINGUISHED")
        chosen = issue(self.queue, self.pair)
        projected = inspect(self.queue, self.pair, ["held"], receipt=chosen)
        self.assertEqual(projected["invariant"], "ALL_FINITE_PREFIXES")
        self.assertEqual((projected["reachable"], len(projected["classes"])), (5, 3))
        expanded = waiting_design(self.queue, "AB")
        rules = [dict(r, H=3) for r in self.pair + [self.third]]
        repaired = issue(expanded, rules)
        coarse = inspect(expanded, rules, ["held"], receipt=repaired)
        self.assertEqual(coarse["status"], "DISTINGUISHED")
        refined = inspect(expanded, rules, ["held", "queued"], receipt=repaired)
        for result, size in ((projected, 3), (refined, 5)):
            bound = result["oneStepBound"]
            self.assertEqual(bound["status"], "MINIMAL_DETERMINISTIC")
            self.assertEqual(bound["states"], size)
            self.assertEqual(len(bound["witnesses"]), size * (size - 1) // 2)
            for witness in bound["witnesses"]:
                i, j = witness["classes"]
                action = witness["actionId"]
                responses = [result["quotient"][state]["actions"][action][0][0]["outcome"] for state in (i, j)]
                self.assertNotEqual(*responses)

    def test_bounded_pass_does_not_extend_the_horizon(self):
        rules = self.pair + [self.third]
        cert = issue(self.queue, rules)
        self.assertEqual(cert["status"], "SAT")
        partial = inspect(self.queue, rules, ["held", "queued"], receipt=cert)
        self.assertEqual((partial["invariant"], partial["reason"]), ("UNKNOWN", "NO_CERTIFIED_CHOICE"))
        with self.assertRaisesRegex(ValueError, "STALE_DESIGN_RECEIPT"):
            inspect(self.queue, self.pair, ["held"], receipt=cert)
        self.assertEqual(issue(self.queue, [dict(r, H=3) for r in rules])["status"], "UNSAT")

    def test_unknown_fields_and_open_rows_do_not_qualify_projection(self):
        self.assertEqual(inspect(read(model("promote-open")), self.pair, [])["reason"], "OPEN_RESPONSES")
        gap = [read(request("promote-missing-field"))]
        self.assertEqual(inspect(self.queue, gap, ["held"])["reason"], "MONITOR_GAP")
        with self.assertRaisesRegex(ValueError, "MISSING_PROJECTION_FIELD"):
            inspect(self.queue, self.pair, ["unobserved"])

    def test_action_and_response_ids_have_different_semantics(self):
        queue = deepcopy(self.queue)
        for row in queue["rows"]:
            for i, option in enumerate(row["options"]):
                option["id"] = f"arbitrary-{i}"
        fields = ["held", "queued"]
        self.assertEqual(inspect(queue, self.pair, fields), inspect(self.queue, self.pair, fields))
        # A designer choosing one of three replies differs from facing three outcomes of one reply.
        row = next(row for row in queue["rows"] if len(row["options"]) == 3)
        branches = [b for o in row["options"] for b in o["branches"]]
        row["options"] = [{"id": "uncontrolled", "branches": branches}]
        self.assertEqual(issue(queue, self.pair)["status"], "UNSAT")
        self.assertNotEqual(inspect(queue, self.pair, fields), inspect(self.queue, self.pair, fields))

    def test_no_one_step_separation_is_inconclusive(self):
        item = {"actions": {"act": [[{"outcome": {"kind": "return"}, "to": 1}]]}}
        second = deepcopy(item)
        second["actions"]["act"][0][0]["to"] = 2
        self.assertEqual(one_step_bound([item, second])["status"], "UNKNOWN")
        item["actions"]["act"][0].append({"outcome": {"kind": "source-throw"}, "to": 0})
        self.assertEqual(one_step_bound([item, second])["status"], "UNKNOWN")

    def test_state_signatures_must_distinguish_booleans_and_integers(self):
        design = read(model("promote-binary"))
        rules = [dict(self.pair[0], forbidden=["lit", False])]
        for row in design["rows"]:
            for option in row["options"]:
                # A uniform outcome until one reachable row uses a distinct JSON type.
                option["branches"][0]["outcome"] = {"kind": "return", "value": True}
        self.assertEqual(inspect(design, rules, [])["status"], "EXACT")
        design["rows"][0]["options"][0]["branches"][0]["outcome"]["value"] = 1
        self.assertEqual(inspect(design, rules, [])["status"], "DISTINGUISHED")
