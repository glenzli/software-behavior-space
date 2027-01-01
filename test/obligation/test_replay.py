"""Offline checks on the word-to-step join, including cleanup and event order."""
from copy import deepcopy
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from experiments.obligation import replay
from scripts.evaluate import documents


class ReplayTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        folder = ROOT / "experiments/obligation/receipts"
        cls.source = documents(folder / "storybook-source.json", 1_048_576)
        cls.plan, proofs, _ = replay.plan(cls.source)
        cls.archive = documents(folder / "storybook-replay.json", 320_000)
        if proofs != cls.archive["proofs"]:
            raise ValueError("REPLAY_RECEIPTS_DRIFT")
        paths = []
        for name in cls.plan:
            stored = cls.archive["paths"][name]
            steps = stored["steps"] + stored["cleanup"]["steps"]
            paths.append({"id": name, "rows": [{k: v for k, v in row.items() if k not in ("action", "sourceRow")}
                                               for row in steps]})
        cls.response = {"qualified": cls.source["source"]["qualified"], "ir": cls.source["ir"], "paths": paths}

    def test_original_word_precedes_cleanup(self):
        paths = replay.compare(self.source, self.plan, self.response)
        self.assertEqual(paths, self.archive["paths"])
        self.assertEqual(paths["deadline"]["heldAtWordEnd"], ["A"])
        self.assertEqual(paths["deadline"]["cleanup"]["word"], ["finish-A"])
        self.assertEqual(paths["first-gap"]["heldAtWordEnd"], [])
        self.assertEqual(paths["residence-prefix"]["heldAtWordEnd"], ["A"])

    def test_reject_out_of_order_callback_and_non_boolean_guard(self):
        for name in ("first-gap", "deadline"):
            response = deepcopy(self.response)
            rows = next(item["rows"] for item in response["paths"] if item["id"] == name)
            if name == "first-gap":
                rows[1]["events"].reverse()
            else:
                rows[0]["events"][0]["present"] = 0
            with self.assertRaisesRegex(ValueError, "REPLAY_NATIVE_ROW"):
                replay.compare(self.source, self.plan, response)
