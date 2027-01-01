"""Keep source-proved mandatory actions in the finite driver cost frontier."""
from copy import deepcopy
from itertools import product
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from scripts.evaluate import documents
from src.capabilities import sensors, storybook


class DriverCapacity(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        source = documents(ROOT / "experiments/environment/receipts/storybook-service.json", 8_388_608)
        front = documents(ROOT / "experiments/enforcement/receipts/proof.json", 2_097_152)
        cls.values, cuts = storybook.derive(source, front)
        cls.driver = cuts["driver"]
        cls.requests = {n: documents(ROOT / "experiments/capabilities" / (n + ".json"))
                        for n in ("requirements", "priced")}

    def report(self, name, target=929):
        model, rights, reached = self.driver
        readings = sensors.exact(model, rights, reached, self.values, ["count"], self.requests[name]["driver"])
        return sensors.capacity(model, reached, self.values, readings, target)

    def test_mandatory_empty_commands_are_preserved_by_both_frontiers(self):
        model, _, reached = self.driver
        self.assertEqual(model["required"][model["initial"]], model["actions"])
        self.assertEqual(reached[model["initial"]]["allow"], model["actions"])
        uniform = self.report("requirements")
        self.assertEqual((uniform["ceiling"], uniform["totalH4"]), (960, 1296))
        self.assertEqual(uniform["goal"]["cost"], {"lower": 2, "upper": 2})
        self.assertEqual(len(uniform["goal"]["cheapestProven"]), 3)
        priced = self.report("priced")
        self.assertEqual(priced["frontier"], [
            {"budget": 0, "lower": None, "upper": None},
            {"budget": 1, "lower": 688, "upper": 688},
            {"budget": 2, "lower": 928, "upper": 928},
            {"budget": 4, "lower": 960, "upper": 960},
        ])
        self.assertEqual(priced["goal"]["cost"], {"lower": 4, "upper": 4})
        self.assertTrue(priced["goal"]["tiesComplete"])
        for floor, price in ((688, 1), (689, 2), (928, 2), (929, 4), (960, 4)):
            with self.subTest(floor=floor):
                self.assertEqual(sensors.minimum(priced["checked"], priced["ceiling"], floor)["cost"],
                                 {"lower": price, "upper": price})
        self.assertEqual(sensors.minimum(priced["checked"], priced["ceiling"], 961)["status"],
                         "EXCEEDS_FULL_INFORMATION")

    def test_cannot_remove_mandatory_action_or_merge_unequal_rights(self):
        model, rights, reached = self.driver
        prices = self.requests["requirements"]["driver"]
        readings = sensors.exact(model, rights, reached, self.values, ["count"], prices)
        fake = deepcopy(reached)
        fake[model["initial"]]["allow"].pop()
        with self.assertRaisesRegex(ValueError, "UNQUALIFIED_DRIVER_POLICY"):
            sensors.capacity(model, fake, self.values, readings, 929)
        with self.assertRaisesRegex(ValueError, "NONUNIFORM_AUTHORITY"):
            sensors.capacity(model, reached, self.values, {**readings, "base": []}, 929)

    def test_single_policy_word_count_independent_of_census(self):
        model, _, reached = self.driver
        for features, expected in ((["count", "hasA"], 688), (["count", "hasA", "maxAge"], 928)):
            observation = sensors.read(self.values, features)
            candidates = sensors.stationary(model, self.values, features)
            self.assertEqual(candidates["status"], "SAT")
            counts = []
            for candidate in candidates["maximal"]:
                accepted = 0
                for word in product(model["actions"], repeat=4):
                    state = model["initial"]
                    for action in word:
                        allowed = candidate["enabled"][observation[state]]
                        self.assertTrue(set(model["required"][state]) <= set(allowed))
                        if action not in allowed:
                            break
                        move = model["rows"][state][action]
                        self.assertEqual(move["kind"], "pass")
                        state = move["to"]
                    else:
                        accepted += 1
                self.assertEqual(candidate["wordsH4"], accepted)
                counts.append(accepted)
            self.assertEqual(max(counts), expected)
        # Separately check the full-information ceiling by raw word traversal.
        passing = 0
        for word in product(model["actions"], repeat=4):
            state = model["initial"]
            for action in word:
                if action not in reached[state]["allow"]:
                    break
                state = model["rows"][state][action]["to"]
            else:
                passing += 1
        self.assertEqual(passing, 960)

    def test_no_available_features_and_unsettled_cheaper_candidate(self):
        model, rights, reached = self.driver
        unavailable = {k: None for k in self.requests["priced"]["driver"]}
        readings = sensors.exact(model, rights, reached, self.values, ["count"], unavailable)
        answer = sensors.capacity(model, reached, self.values, readings, 929)["goal"]
        self.assertEqual(answer["status"], "UNSAT_IN_VOCABULARY")
        self.assertEqual(answer["cost"], {"lower": None, "upper": None})
        trials = [{"features": [], "cost": 0, "status": "UNSAT"},
                  {"features": ["a"], "cost": 1, "status": "UNKNOWN"},
                  {"features": ["b"], "cost": 2, "status": "SAT", "maxWordsH4": 960}]
        answer = sensors.minimum(trials, 960, 929)
        self.assertEqual(answer["cost"], {"lower": 1, "upper": 2})
        self.assertEqual(answer["pending"], [["a"]])
        self.assertFalse(answer["tiesComplete"])
