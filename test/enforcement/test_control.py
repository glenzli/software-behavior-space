"""Small distinguishing examples with independent observation and progress boundaries."""
from copy import deepcopy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from src.enforcement import control
from src.environment import check, coarse, game, policy


def fixture():
    # A stationary observer has to share a choice at x and y. A first
    # visible notice, when available, can distinguish the branches.
    actions = ["L", "R", "a", "b", "tick"]
    root = "state_0"
    graph = {root: {"L": "x", "R": "y"}, "x": {"a": "good", "b": "bad"},
             "y": {"a": "bad", "b": "good"}, "good": {"tick": "good"}, "bad": {}}
    model = {"initial": root, "H": "all", "actions": actions, "required": {s: [] for s in graph},
             "rows": {s: {a: {"kind": "pass", "to": g[a]} if a in g else {"kind": "bad", "reason": "loss"}
                          for a in actions} for s, g in graph.items()}}
    rights = {s: {a: "gate" if a in g else "absent" for a in actions} for s, g in graph.items()}
    product = {"states": [{"id": s, "values": {"live": []}} for s in graph]}
    view = {s: "pending" if s in ("x", "y") else s for s in graph}
    events = {s: {a: a for a in actions} for s in graph}
    return product, model, rights, view, events


class DecisionTest(unittest.TestCase):
    def setUp(self):
        self.product, self.model, self.rights, self.view, self.events = fixture()
        self.root = self.model["initial"]
        self.plan = game.solve(self.model)["lower"]["layers"][-1]

    def audit(self):
        return control.audit(self.product, self.model, self.rights, self.plan, {"v": self.view}, self.events)

    def test_two_incomparable_choices_and_no_union(self):
        answer = coarse.enumerate_masks(self.model, self.view)
        self.assertTrue(coarse.verify(self.model, self.view, answer))
        choices = [x["enabled"] for x in answer["maximal"]]
        self.assertEqual({(tuple(x[self.root]), tuple(x["pending"])) for x in choices},
                         {(("L",), ("a",)), (("R",), ("b",))})
        joined = {s: [a for a in self.model["actions"] if any(a in x.get(o, []) for x in choices)]
                  for s, o in self.view.items()}
        self.assertEqual(policy._reachable(self.model, joined)[1]["status"], "INCOMPATIBLE")
        observed = self.audit()["views"]["v"]
        self.assertEqual(observed["memoryless"]["status"], "CONFLICT")
        self.assertEqual(observed["withNotices"]["status"], "EXACT")

    def test_hidden_and_unmaskable_branch_even_with_memory(self):
        # Both x and y are forced possible. The two safe nonempty offer
        # families are disjoint, so a weaker nonblocking solution cannot help.
        for a in ("L", "R"):
            self.rights[self.root][a] = "external"
        self.assertFalse(set(self.plan["x"]) & set(self.plan["y"]))
        for label in ("same", None):
            for a in ("L", "R"):
                self.events[self.root][a] = label
            report = self.audit()["views"]["v"]["withNotices"]
            self.assertEqual(report["status"], "CONFLICT")
            self.assertEqual({tuple(report[k]) for k in ("left", "right")}, {("L",), ("R",)})
        self.plan[self.root] = ["L"]
        self.assertEqual(self.audit()["missing"], ["R"])

    def test_an_unreachable_disagreement_never_prevents_compilation(self):
        self.plan[self.root] = ["L"]
        self.plan.pop("y")
        result = self.audit()
        self.assertEqual(result["views"]["v"]["memoryless"]["table"]["pending"], ["a"])
        self.assertNotIn("y", result["offeredFrom"])

    def test_disjoint_local_proposals_can_share_a_sensor(self):
        self.rights["x"]["b"] = self.rights["y"]["a"] = "absent"
        observed = self.audit()["views"]["v"]["memoryless"]
        self.assertEqual(observed["table"]["pending"], ["a", "b"])

    def test_deadlock_missing_evidence_and_stale_scope(self):
        self.rights[self.root] = {a: "absent" for a in self.model["actions"]}
        arena = control.bind(self.model, self.rights)
        answer = control.synthesize(self.product, arena)
        self.assertEqual(answer["solution"]["status"], "UNSAT")
        self.assertEqual(answer["loss"][self.root]["cause"], "DEADLOCK")
        self.rights[self.root]["R"] = "external"
        self.model["rows"][self.root]["R"] = {"kind": "unknown", "reason": "not qualified"}
        arena = control.bind(self.model, self.rights)
        self.assertEqual(control.synthesize(self.product, arena)["solution"]["status"], "UNKNOWN")
        self.assertEqual(control.forced_gaps(arena)[0]["word"], ["R"])
        self.rights[self.root]["R"] = "unreviewed"
        with self.assertRaisesRegex(ValueError, "OPEN_AUTHORITY"):
            self.audit()
        self.model["H"] = 2
        with self.assertRaisesRegex(ValueError, "STATIONARY_ONLY"):
            self.audit()

    def test_safe_union_does_not_preserve_eventual_completion(self):
        # P moves from x to y then closes, Q from y to x then closes.
        model = deepcopy(self.model)
        model["rows"]["x"]["b"]["to"] = "y"
        model["rows"]["y"]["a"]["to"] = "x"
        both = game.solve(model)
        self.assertTrue(check.verify(model, both))
        for action in ("a", "b"):
            for s in ("x", "y"):
                for _ in range(2):
                    if s != "good":
                        s = model["rows"][s][action]["to"]
                self.assertEqual(s, "good")
        s = "x"
        for a in ("b", "a"):
            self.assertIn(a, both["lower"]["layers"][-1][s])
            s = model["rows"][s][a]["to"]
        self.assertEqual(s, "x")


if __name__ == "__main__":
    unittest.main()
