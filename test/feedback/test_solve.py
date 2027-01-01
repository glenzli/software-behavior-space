"""Independent small action tables for the bounded monitor and proof check."""

from copy import deepcopy
import unittest
from unittest.mock import patch

from src.feedback.relation import Relation
from src.feedback.runtime import Registry, digest
from src.feedback.solve import solve, validate


FORBIDDEN = ["and", ["eq", ["read", "outcome", "kind"], ["lit", "return"]],
             ["ne", ["read", "outcome", "value", "id"],
              ["array", ["read", "params", "wanted"], ["read", "choices", "answer", 0, "value"]]]]


def requirement(horizon=2, **changes):
    return {"format": "sbs.evaluate/1", "unit": "action", "initial": ["state_0"], "H": horizon,
            "role": "mismatched synthetic return", "forbidden": FORBIDDEN,
            "actions": ["advance", "inspect"], "environment": "isolated-ocr/1", **changes}


def action_table():
    states = [{"id": f"state_{i}", "values": {"counter": i}} for i in range(3)]
    actions = [{"id": aid, "params": {"wanted": "D0"}, "choices": {"answer": [{"kind": "ok", "value": "R0"}]}}
               for aid in ["advance", "inspect"]]
    rows = []
    for i, state in enumerate(states):
        for action in actions:
            aid = action["id"]
            target = states[min(i + 1, 2)] if aid == "advance" else state
            outcome = {"kind": "return", "value": {"id": ["D0", "R0"]}}
            source = "normal-live"
            if aid == "inspect":
                if i == 0:
                    source, outcome = "unknown", {"kind": "unknown", "reason": "missing controlled reply"}
                elif i == 1:
                    outcome = {"kind": "return", "value": {"id": ["D1", "R0"]}}
                else:
                    source, outcome = "caught-exception-live", {"kind": "external-throw", "reason": "controlled throw"}
            rows.append({"stateId": state["id"], "actionId": aid, "environmentId": digest(action["choices"]),
                         "afterStateId": None if source == "unknown" else target["id"], "evidenceRef": None,
                         "sourceOutcome": source, "outcome": outcome, "afterPrefix": dict(target["values"]), "journal": []})
    return {"kind": "STEP_RELATION", "sourceReceiptDigest": "a" * 64, "environment": "isolated-ocr/1",
            "states": states, "actions": actions, "rows": rows}


class MonitorSolveTest(unittest.TestCase):
    def test_dual_distances_bind_scope_and_keep_unknown_when_bad_is_reachable(self):
        table = action_table()
        zero, short, long = [solve(table, requirement(h)) for h in range(3)]
        self.assertEqual([zero["status"], short["status"], long["status"]],
                         ["PROVED_CONDITIONAL", "UNKNOWN", "MODEL_COUNTEREXAMPLE"])
        self.assertEqual([zero["safeThrough"], short["safeThrough"], long["safeThrough"]], [0, 0, 0])
        self.assertEqual(long["bad"], {"distance": 2, "word": ["advance", "inspect"]})
        self.assertEqual(long["unknown"], {"distance": 1, "word": ["inspect"]})
        self.assertEqual(long["rankCheck"]["ranks"], {"bad": {"state_0": 2, "state_1": 1, "state_2": None},
                                                     "unknown": {"state_0": 1, "state_1": None, "state_2": None}})
        self.assertEqual(long["rankCheck"]["witnesses"]["bad"]["stateId"], "state_1")
        self.assertEqual(long["rankCheck"]["witnesses"]["unknown"]["actionId"], "inspect")
        self.assertEqual(zero["graphDigest"], long["graphDigest"])
        self.assertEqual(long["proof"]["obligation"]["H"], 2)
        dependencies = long["proof"]["proof"]["dependencies"]
        self.assertEqual(dependencies["source"], table["sourceReceiptDigest"])
        self.assertEqual(dependencies["semantic"], digest(table))
        self.assertEqual(dependencies["graph"], long["graphDigest"])

    def test_action_filter_and_multiple_initial_states_have_distinct_scopes(self):
        table = action_table()
        safe = solve(table, requirement(100, actions=["advance"]))
        self.assertEqual((safe["status"], safe["safeThrough"], safe["bad"]["distance"], safe["unknown"]["distance"]),
                         ("PROVED_CONDITIONAL", 100, None, None))
        unsafe = solve(table, requirement(1, initial=["state_2", "state_1"], actions=["inspect"]))
        self.assertEqual(unsafe["bad"], {"distance": 1, "word": ["inspect"]})
        self.assertEqual(unsafe["rankCheck"]["witnesses"]["bad"]["initial"], "state_1")

    def test_unknown_source_and_monitor_gaps_cannot_turn_into_stable_continuations(self):
        table = action_table()
        claimed_bad = solve(table, requirement(1, forbidden=["lit", True], actions=["inspect"]))
        self.assertEqual((claimed_bad["status"], claimed_bad["bad"]["distance"]), ("UNKNOWN", None))
        caught = dict(initial=["state_2"], actions=["inspect"])
        self.assertEqual(solve(table, requirement(1, **caught))["status"], "PROVED_CONDITIONAL")
        reversed_monitor = ["and", FORBIDDEN[2], FORBIDDEN[1]]
        gap = solve(table, requirement(1, forbidden=reversed_monitor, **caught))
        self.assertEqual(gap["status"], "UNKNOWN")
        self.assertEqual(gap["rankCheck"]["witnesses"]["unknown"]["reason"], "missing or unqualified monitor read")
        numeric = solve(table, requirement(1, forbidden=["read", "afterPrefix", "counter"], actions=["advance"]))
        self.assertEqual(numeric["status"], "UNKNOWN")
        exact = solve(table, requirement(1, forbidden=["eq", ["lit", True], ["lit", 1]], actions=["advance"]))
        self.assertEqual(exact["status"], "PROVED_CONDITIONAL")

    def test_invalid_ast_or_requirement_is_rejected_before_projection(self):
        cycle = ["and"]
        cycle.append(cycle)
        for expr in [["and"], ["lit", 0], ["and", ["lit", True], ["lit", 1]], ["read", "journal", 0],
                     ["read", "choices", "answer", True], ["read", "choices", "answer", -1], ["eq", ["lit", 0]],
                     ["and", ["lit", False], ["unknown-operation"]], ["lit", float("nan")], cycle]:
            with self.assertRaises(ValueError):
                validate(expr)
        for changes in [{"H": True}, {"H": 101}, {"initial": []}, {"actions": ["inspect", "inspect"]},
                        {"actions": ["unadmitted"]}, {"environment": "external"}, {"scope": {}}, {"proof": {}}]:
            with self.assertRaises(ValueError):
                solve(action_table(), requirement(**changes))

    def test_missing_monitor_field_is_a_non_probeable_monitor_gap(self):
        def live(state, action):
            return {"sourceOutcome": "normal-live", "outcome": {"kind": "return", "value": {}},
                    "afterPrefix": state, "journal": []}

        relation = Relation("a" * 64, {"counter": 0}, [{"id": "inspect", "params": {}, "choices": {}}], live,
                            environment="isolated-ocr/1")
        result = solve(relation.snapshot(), requirement(1, actions=["inspect"],
                       forbidden=["eq", ["read", "outcome", "value", "id"], ["lit", "requested"]]))
        self.assertEqual(result["status"], "UNKNOWN")
        self.assertEqual(relation.target(result, 1, ["irrelevant-capability"]),
                         {"stateId": "state_0", "actionId": "inspect", "word": ["inspect"],
                          "reason": "MONITOR_GAP", "eligible": False})

    def test_missing_duplicate_cross_environment_or_false_successor_rows_are_rejected(self):
        for alter in [lambda table: table["rows"].pop(), lambda table: table["rows"].__setitem__(1, table["rows"][0]),
                      lambda table: table["rows"][0].update(environmentId="wrong"),
                      lambda table: table["rows"][0].update(afterStateId="state_2"),
                      lambda table: table["rows"][1].update(afterStateId="state_0")]:
            table = action_table()
            alter(table)
            with self.assertRaises(ValueError):
                solve(table, requirement())

    def test_provenance_and_registry_witness_are_rechecked(self):
        table = action_table()
        baseline = solve(table, requirement())
        rebound = deepcopy(table)
        rebound["rows"][0]["evidenceRef"] = "b" * 64
        refined = solve(rebound, requirement())
        self.assertEqual(baseline["bad"], refined["bad"])
        self.assertNotEqual(baseline["graphDigest"], refined["graphDigest"])
        original = Registry.prove

        for terminal in ("bad", "unknown"):
            def corrupted(registry, query):
                result = original(registry, query)
                result["proof"]["detail"][terminal]["word"][0] = "missing-action"
                return result

            with (self.subTest(terminal=terminal), patch.object(Registry, "prove", corrupted),
                  self.assertRaisesRegex(ValueError, "cannot replay")):
                solve(table, requirement())
