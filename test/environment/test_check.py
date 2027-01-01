"""Hand-calculated positive and negative cases for the independent checker."""

from copy import deepcopy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from src.environment.check import verify


def edge(kind, detail):
    return {"kind": kind, "to" if kind == "pass" else "reason": detail}


def arena(actions, rows, horizon, required=None):
    return {"initial": "state_0", "H": horizon, "actions": actions, "rows": rows,
            "required": {sid: [] for sid in rows} if required is None else required}


def bound(layers, stable):
    return {"layers": layers, "stable": stable}


def symmetric(layers, stable, status):
    lower = bound(layers, stable)
    return {"lower": lower, "upper": deepcopy(lower), "status": status}


def two_states(horizon):
    test = arena(["stay", "visit"], {
        "state_0": {"stay": edge("pass", "state_0"), "visit": edge("pass", "closed")},
        "closed": {"stay": edge("bad", "terminal"), "visit": edge("bad", "terminal")},
    }, horizon)
    layers = [{"state_0": ["stay", "visit"]}, {"state_0": ["stay"]}]
    return test, layers


class CheckEnvironmentTest(unittest.TestCase):
    def test_all_admissible_actions_depend_on_the_previous_state_set(self):
        test, layers = two_states("all")
        self.assertTrue(verify(test, symmetric(layers, True, "SAT")))
        self.assertEqual(set(layers[0]), set(layers[1]))
        self.assertNotEqual(layers[0]["state_0"], layers[1]["state_0"])

        omitted = symmetric(layers, True, "SAT")
        omitted["upper"]["layers"][0]["state_0"] = ["stay"]
        with self.assertRaisesRegex(ValueError, "exact admissible"):
            verify(test, omitted)
        wrong_order = symmetric(layers, True, "SAT")
        wrong_order["upper"]["layers"][0]["state_0"] = ["visit", "stay"]
        with self.assertRaisesRegex(ValueError, "exact admissible"):
            verify(test, wrong_order)
        unchanged_mask = symmetric(layers, True, "SAT")
        unchanged_mask["upper"]["layers"][1]["state_0"] = ["stay", "visit"]
        with self.assertRaisesRegex(ValueError, "exact admissible"):
            verify(test, unchanged_mask)

    def test_finite_horizon_can_end_before_stability_but_all_cannot(self):
        test, layers = two_states(1)
        self.assertTrue(verify(test, symmetric(layers[:1], False, "SAT")))
        for horizon in (2, "all"):
            with self.assertRaisesRegex(ValueError, "end before"):
                verify({**test, "H": horizon}, symmetric(layers[:1], False, "SAT"))
        with self.assertRaisesRegex(ValueError, "incorrect stability"):
            verify(test, symmetric(layers[:1], True, "SAT"))
        with self.assertRaisesRegex(ValueError, "incorrect stability"):
            verify({**test, "H": "all"}, symmetric(layers, False, "SAT"))

    def test_unknown_is_admitted_only_by_the_upper_bound(self):
        test = arena(["pending", "bad"], {
            "state_0": {"pending": edge("unknown", "no observation"), "bad": edge("bad", "terminal")},
        }, 1)
        proof = {"lower": bound([{}], False), "upper": bound([{"state_0": ["pending"]}], True),
                 "status": "UNKNOWN"}
        self.assertTrue(verify(test, proof))
        with self.assertRaisesRegex(ValueError, "non-winning"):
            verify(test, {**proof, "lower": deepcopy(proof["upper"])})
        with self.assertRaisesRegex(ValueError, "exact admissible"):
            verify(test, {**proof, "upper": bound([{"state_0": ["pending", "bad"]}], True)})
        with self.assertRaisesRegex(ValueError, "incorrect status"):
            verify(test, {**proof, "status": "SAT"})

    def test_required_bad_move_prevents_a_win_despite_a_safe_optional_move(self):
        test = arena(["hold", "release"], {
            "state_0": {"hold": edge("pass", "state_0"), "release": edge("bad", "failed")},
        }, 1, {"state_0": ["release"]})
        self.assertTrue(verify(test, symmetric([{}], False, "UNSAT")))
        with self.assertRaisesRegex(ValueError, "non-winning"):
            verify(test, symmetric([{"state_0": ["hold"]}], True, "SAT"))

    def test_all_rejected_is_not_vacuously_winning_and_first_fixed_point_ends(self):
        test = arena(["go"], {
            "state_0": {"go": edge("bad", "terminal")}, "closed": {"go": edge("bad", "terminal")},
        }, "all")
        self.assertTrue(verify(test, symmetric([{}, {}], True, "UNSAT")))
        with self.assertRaisesRegex(ValueError, "non-winning"):
            verify(test, symmetric([{"state_0": [], "closed": []}], True, "SAT"))
        with self.assertRaisesRegex(ValueError, "past first stability"):
            verify(test, symmetric([{}, {}, {}], True, "UNSAT"))

    def test_rejects_unregistered_edges_and_out_of_order_required_actions(self):
        test, layers = two_states("all")
        proof = symmetric(layers, True, "SAT")
        wrong_target = deepcopy(test)
        wrong_target["rows"]["state_0"]["visit"]["to"] = "foreign"
        with self.assertRaisesRegex(ValueError, "invalid pass target"):
            verify(wrong_target, proof)
        missing_edge = deepcopy(test)
        del missing_edge["rows"]["closed"]["visit"]
        with self.assertRaisesRegex(ValueError, "non-total"):
            verify(missing_edge, proof)
        wrong_required = {"state_0": ["visit", "stay"], "closed": []}
        with self.assertRaisesRegex(ValueError, "required actions out of order"):
            verify({**test, "required": wrong_required}, proof)

    def test_stops_at_first_layer_even_if_budget_allows_more(self):
        test = arena(["go"], {
            "state_0": {"go": edge("pass", "closed")}, "closed": {"go": edge("pass", "closed")},
        }, 100)
        layer = {"state_0": ["go"], "closed": ["go"]}
        self.assertTrue(verify(test, symmetric([layer], True, "SAT")))
        with self.assertRaisesRegex(ValueError, "past first stability"):
            verify(test, symmetric([layer, layer], True, "SAT"))
        with self.assertRaisesRegex(ValueError, "invalid horizon"):
            verify({**test, "H": True}, symmetric([layer], True, "SAT"))


if __name__ == "__main__":
    unittest.main()
