from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from src.capabilities.authority import analyze
from src.environment import check
from src.feedback.runtime import digest


def passed(to):
    return {"kind": "pass", "to": to}


def bad(reason="fixture breach"):
    return {"kind": "bad", "reason": reason}


def arena(rows, required, H="all"):
    return {"initial": "state_0", "H": H, "actions": list(rows["state_0"]), "rows": rows, "required": required}


class AuthorityTest(unittest.TestCase):
    def test_smallest_cost_and_inclusion_minima_are_distinct(self):
        model = arena({
            "state_0": {"hold": passed("state_0"), "hop": passed("state_1"), "trip": bad()},
            "state_1": {"hold": bad(), "hop": passed("state_0"), "trip": bad()},
        }, {"state_0": ["hop"], "state_1": ["hold", "trip"]})
        slots = [["state_1", "hold"], ["state_0", "hop"], ["state_1", "trip"]]
        before = deepcopy(model)
        result = analyze(model, slots)
        self.assertEqual(model, before)
        self.assertEqual(result["checked"], 8)
        self.assertEqual(result["minimumCost"], {"lower": 1, "upper": 1})
        self.assertEqual(result["countsByCost"], [
            {"cost": 0, "UNSAT": 1, "UNKNOWN": 0, "SAT": 0},
            {"cost": 1, "UNSAT": 2, "UNKNOWN": 0, "SAT": 1},
            {"cost": 2, "UNSAT": 0, "UNKNOWN": 0, "SAT": 3},
            {"cost": 3, "UNSAT": 0, "UNKNOWN": 0, "SAT": 1},
        ])
        certified = result["inclusionMinimal"]["certified"]
        self.assertEqual([(row["slots"], row["opportunities"]["lower"]) for row in certified],
                         [([slots[1]], 1), ([slots[0], slots[2]], 8)])
        self.assertEqual(result["minimum"]["certified"], certified[:1])
        self.assertEqual(certified, result["inclusionMinimal"]["optimistic"])
        self.assertEqual(result["allGranted"]["opportunities"]["lower"], 8)
        upper_loss = result["baseline"]["loss"]["upper"]
        self.assertEqual(upper_loss["rank"], 2)
        self.assertEqual(upper_loss["nodes"]["state_0"]["blocked"], {"hop": {"to": "state_1", "lostAt": 1}})
        self.assertEqual(upper_loss["nodes"]["state_1"]["blocked"], {"hold": bad()})

    def test_unknown_can_raise_opportunity_bound_without_certifying_a_policy(self):
        model = arena({
            "state_0": {"wait": passed("state_0"), "external": {"kind": "unknown", "reason": "unobserved"}}
        }, {"state_0": ["external"]})
        open_result = analyze(model, [])
        self.assertEqual(open_result["baseline"]["status"], "UNKNOWN")
        self.assertEqual(open_result["minimumCost"], {"lower": 0, "upper": None})
        open_opportunities = open_result["baseline"]["opportunities"]
        self.assertEqual([open_opportunities[key] for key in ("lower", "upper", "upperUnknown")], [0, 16, 15])
        self.assertIsNone(open_result["baseline"]["loss"]["upper"])
        self.assertEqual(open_result["minimum"]["certified"], [])
        self.assertEqual(open_result["minimum"]["optimistic"][0]["status"], "UNKNOWN")
        hypothetical = analyze(model, [["state_0", "external"]])
        self.assertEqual(hypothetical["minimumCost"], {"lower": 0, "upper": 1})
        self.assertEqual(hypothetical["allGranted"]["opportunities"]["lower"], 1)
        self.assertEqual(hypothetical["allGranted"]["opportunities"]["upper"], 16)
        self.assertEqual(model["rows"]["state_0"]["external"]["kind"], "unknown")
        self.assertEqual(hypothetical["scope"]["liveRuntime"], "UNKNOWN")

    def test_authority_cannot_remove_an_unlisted_mandatory_edge_or_cure_deadlock(self):
        model = arena({
            "state_0": {"stay": passed("state_0"), "tick": bad("uncontrollable"), "skip": bad()}
        }, {"state_0": ["tick", "skip"]})
        result = analyze(model, [["state_0", "skip"]])
        self.assertEqual(result["allGranted"]["status"], "UNSAT")
        self.assertEqual(result["minimumCost"], {"lower": None, "upper": None})
        root_loss = result["allGranted"]["loss"]["upper"]["nodes"]["state_0"]
        self.assertEqual(root_loss, {"rank": 1, "cause": "MANDATORY", "blocked": {"tick": bad("uncontrollable")}})

        dead = arena({"state_0": {"tick": bad()}}, {"state_0": ["tick"]})
        root_loss = analyze(dead, [["state_0", "tick"]])["allGranted"]["loss"]["upper"]["nodes"]["state_0"]
        self.assertEqual(root_loss, {"rank": 1, "cause": "DEADLOCK", "blocked": {"tick": bad()}})

    def test_finite_policy_can_use_its_last_step_more_freely_than_a_stationary_mask(self):
        model = arena({
            "state_0": {"advance": passed("state_1"), "hold": passed("state_0")},
            "state_1": {"advance": passed("state_2"), "hold": bad()},
            "state_2": {"advance": bad(), "hold": bad()},
        }, {"state_0": [], "state_1": [], "state_2": []}, H=2)
        result = analyze(model, [])
        self.assertEqual((result["objective"], result["requestedHorizon"], result["horizon"]), (2, 4, 2))
        self.assertEqual(result["baseline"]["opportunities"]["lower"], 3)
        self.assertEqual(analyze(model, [], horizon=1)["baseline"]["opportunities"]["lower"], 2)
        self.assertEqual(analyze(model, [], horizon=0)["baseline"]["opportunities"]["lower"], 1)
        self.assertEqual(analyze({**model, "H": 3}, [])["baseline"]["opportunities"]["lower"], 3)
        self.assertEqual(analyze({**model, "H": "all"}, [])["baseline"]["opportunities"]["lower"], 1)

    def test_slot_and_horizon_validation_refuses_invented_authority(self):
        model = arena({"state_0": {"wait": passed("state_0"), "bad": bad()}}, {"state_0": ["bad"]})
        with self.assertRaisesRegex(ValueError, "NOT_MANDATORY"):
            analyze(model, [["state_0", "wait"]])
        with self.assertRaisesRegex(ValueError, "NOT_MANDATORY"):
            analyze(model, [["state_missing", "bad"]])
        with self.assertRaisesRegex(ValueError, "DUPLICATE"):
            analyze(model, [["state_0", "bad"]] * 2)
        with self.assertRaisesRegex(ValueError, "SLOT_LIMIT"):
            analyze(model, [["state_0", "bad"]] * 9)
        with self.assertRaisesRegex(ValueError, "INVALID_AUTHORITY_SLOT"):
            analyze(model, [("state_0", "bad")])
        with self.assertRaisesRegex(ValueError, "INVALID_AUTHORITY_HORIZON"):
            analyze(model, [], horizon=True)

    def test_phase_30_mandatory_storybook_receipt(self):
        source = (ROOT / "experiments/environment/receipts/storybook-mandatory.json").read_bytes()
        self.assertEqual(sha256(source).hexdigest(), "bc04664306ee27d4111c3ceac300def61607783334a5537a99ecbd70f439745f")
        receipt = json.loads(source)
        model = receipt["arena"]
        self.assertTrue(check.verify(model, receipt["solution"]))
        slots = [[sid, "start-A"] for sid in model["rows"]
                 if sid != model["initial"] and "start-A" in model["required"][sid]]
        result = analyze(model, slots)
        self.assertEqual(result["baseline"]["proofRef"], digest(receipt["solution"]))
        self.assertEqual(result["checked"], 256)
        self.assertEqual(result["minimumCost"], {"lower": 2, "upper": 2})
        self.assertEqual(result["countsByCost"][1]["UNSAT"], 8)
        self.assertEqual(result["countsByCost"][2], {"cost": 2, "UNSAT": 26, "UNKNOWN": 0, "SAT": 2})
        self.assertEqual([(row["slots"], row["opportunities"]["lower"]) for row in result["minimum"]["certified"]], [
            ([["state_1", "start-A"], ["state_2", "start-A"]], 656),
            ([["state_2", "start-A"], ["state_3", "start-A"]], 776),
        ])
        inclusion = result["inclusionMinimal"]["certified"]
        self.assertEqual([(row["cost"], row["opportunities"]["lower"]) for row in inclusion],
                         [(2, 656), (2, 776), (3, 688), (3, 808)])
        self.assertEqual([row["slots"] for row in inclusion[2:]], [
            [["state_1", "start-A"], ["state_5", "start-A"], ["state_8", "start-A"]],
            [["state_3", "start-A"], ["state_5", "start-A"], ["state_8", "start-A"]],
        ])
        self.assertEqual(result["allGranted"]["opportunities"]["lower"], 960)
        witness = result["baseline"]["loss"]["upper"]
        self.assertEqual([(sid, row["rank"]) for sid, row in witness["nodes"].items()],
                         [("state_0", 3), ("state_1", 2), ("state_3", 1)])
        self.assertEqual(witness["nodes"]["state_3"]["blocked"],
                         {"start-A": bad("DEADLINE_EXCEEDED")})


if __name__ == "__main__":
    unittest.main()
