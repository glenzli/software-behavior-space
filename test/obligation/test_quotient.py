"""Synthetic quotient checks over the fixed STEP_RELATION interface."""

from copy import deepcopy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from src.compatibility.schema import digest
from src.obligation.quotient import inspect_relation


def table(counts, live, successors):
    states = [{"id": f"state_{i}", "values": {"base": f"source_{i}", "count": count, "live": live[i]}}
              for i, count in enumerate(counts)]
    action = {"id": "advance", "params": {}, "choices": {}}
    rows = []
    for index, successor in enumerate(successors):
        after = states[successor]
        rows.append({"stateId": states[index]["id"], "actionId": action["id"], "afterStateId": after["id"],
                     "environmentId": digest(action["choices"]), "evidenceRef": None, "sourceOutcome": "normal-live",
                     "afterPrefix": deepcopy(after["values"]), "journal": [],
                     "outcome": {"kind": "return", "breach": False, "count": 90 + index, "sourceLabel": str(index)}})
    return {"format": "sbs.semantic-receipt/1", "kind": "STEP_RELATION", "environment": "isolated-fixture/1",
            "sourceReceiptDigest": "a" * 64, "states": states, "actions": [action], "rows": rows}


def request(horizon=1):
    return {"format": "sbs.evaluate/1", "environment": "isolated-fixture/1", "unit": "action",
            "initial": ["state_0"], "H": horizon, "role": "obligation breach", "actions": ["advance"],
            "forbidden": ["eq", ["read", "outcome", "breach"], ["lit", True]]}


class ObligationQuotientTest(unittest.TestCase):
    def test_empty_quotient_ignores_source_fields_and_labels_count_from_successor(self):
        model = table([0, 1, 1], [[], ["same"], ["same"]], [1, 2, 2])
        before = deepcopy(model)
        result = inspect_relation(model, request())
        self.assertEqual(model, before)
        self.assertEqual(result["status"], "PROVED_CONDITIONAL")
        self.assertEqual(result["invariant"], "ALL_FINITE_PREFIXES")
        self.assertEqual(result["semanticRef"], digest(model))
        self.assertEqual(result["compatibilityCheck"]["seal"], result["compatibility"]["seal"])
        self.assertTrue(result["compatibilityCheck"]["checked"])
        self.assertEqual([result["projections"][name]["status"] for name in ("empty", "count", "live")], ["EXACT"] * 3)
        empty = result["projections"]["empty"]
        self.assertEqual(empty["classes"], [["state_0", "state_1", "state_2"]])
        self.assertEqual(empty["quotient"][0]["actions"]["advance"][0][0]["outcome"], {"breach": False, "count": 1})
        self.assertEqual(result["projections"]["count"]["classes"], [["state_0"], ["state_1", "state_2"]])
        self.assertEqual(result["projections"]["holders"]["reason"], "HOLDER_FIELD_UNAVAILABLE")

    def test_count_may_fail_and_the_witness_keeps_concrete_prefixes(self):
        model = table([0, 0, 1], [[], [], ["open"]], [1, 2, 2])
        result = inspect_relation(model, request())
        count = result["projections"]["count"]
        self.assertEqual(count["status"], "DISTINGUISHED")
        self.assertEqual(count["distinction"], {"suffix": ["advance"], "kind": "OBSERVATION"})
        self.assertEqual([item["stateId"] for item in count["witness"]], ["state_0", "state_1"])
        self.assertEqual([len(item["prefix"]) for item in count["witness"]], [0, 1])
        self.assertEqual([item["offers"][0][0]["outcome"] for item in count["witness"]],
                         [{"count": 0, "breach": False}, {"count": 1, "breach": False}])
        self.assertEqual(result["projections"]["empty"]["status"], "DISTINGUISHED")
        self.assertEqual(result["projections"]["live"]["status"], "DISTINGUISHED")

    def test_a_different_live_successor_is_structural_even_when_output_agrees(self):
        model = table([0, 1, 1, 1], [[], ["A"], ["A"], ["B"]], [1, 2, 3, 3])
        result = inspect_relation(model, request())
        self.assertEqual(result["projections"]["empty"]["status"], "EXACT")
        self.assertEqual(result["projections"]["count"]["status"], "EXACT")
        live = result["projections"]["live"]
        self.assertEqual(live["status"], "DISTINGUISHED")
        self.assertEqual(live["distinction"], {"suffix": ["advance"], "kind": "PROJECTED_SUCCESSOR"})
        self.assertEqual([row["offers"][0][0]["outcome"] for row in live["witness"]], [{"count": 1, "breach": False}] * 2)

    def test_sorted_holders_merge_distinct_order_and_birth_without_modifying_the_table(self):
        live = [[], [{"holder": "B", "birth": "1"}, {"holder": "A", "birth": "2"}],
                [{"holder": "A", "birth": "3"}, {"holder": "B", "birth": "4"}]]
        model = table([0, 2, 2], live, [1, 2, 2])
        frozen = deepcopy(model)
        result = inspect_relation(model, request())
        self.assertEqual(model, frozen)
        self.assertEqual(len(result["projections"]["live"]["classes"]), 3)
        holders = result["projections"]["holders"]
        self.assertEqual(holders["status"], "EXACT")
        self.assertEqual(holders["classes"], [["state_0"], ["state_1", "state_2"]])
        self.assertEqual(holders["quotient"][1]["values"], {"holders": ["A", "B"]})
        self.assertEqual(holders["quotient"][1]["actions"]["advance"][0][0]["outcome"], {"breach": False, "count": 2})

    def test_unknown_rows_and_invalid_observations_do_not_admit_a_quotient(self):
        model = table([0, 0], [[], []], [1, 0])
        model["rows"][0].update(sourceOutcome="unknown", afterStateId=None, outcome={"kind": "unknown"})
        partial = inspect_relation(model, request())
        self.assertEqual(partial["status"], "UNKNOWN")
        self.assertEqual(partial["sourceGaps"], [{"stateId": "state_0", "actionId": "advance"}])
        self.assertTrue(all(row["status"] == "UNKNOWN" and row["invariant"] == "UNKNOWN"
                            for row in partial["projections"].values()))
        query = {**request(), "forbidden": ["eq", ["read", "outcome", "breach"], ["lit", 1]]}
        wrong = inspect_relation(table([0], [[]], [0]), query)
        self.assertEqual(wrong["detail"], "UNSUPPORTED_OBLIGATION_REQUIREMENT")
        self.assertEqual(wrong["invariant"], "UNKNOWN")
        wrong_count = inspect_relation(table([1], [[]], [0]), request())
        self.assertEqual(wrong_count["detail"], "OBLIGATION_COUNT_MISMATCH")
        self.assertEqual(wrong_count["invariant"], "UNKNOWN")

    def test_bounded_safety_without_total_policy_or_global_safety_stays_unproved(self):
        model = table([0, 1], [[], ["open"]], [0, 1])
        model["rows"][1]["outcome"]["breach"] = True
        unsafe = inspect_relation(model, request())
        self.assertEqual((unsafe["status"], unsafe["reason"]), ("NOT_PROVED", "BREACH_IN_CLOSED_RELATION"))
        self.assertEqual(unsafe["breached"], [{"stateId": "state_1", "actionId": "advance"}])
        self.assertEqual(unsafe["invariant"], "UNKNOWN")
        zero = inspect_relation(table([0], [[]], [0]), request(0))
        self.assertEqual(zero["compatibility"]["status"], "SAT")
        self.assertEqual((zero["status"], zero["reason"]), ("NOT_PROVED", "MISSING_TOTAL_SAFE_POLICY"))
        self.assertEqual(zero["invariant"], "UNKNOWN")
