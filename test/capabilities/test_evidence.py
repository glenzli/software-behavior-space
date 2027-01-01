import copy
import json
from collections import Counter
from pathlib import Path
import unittest

from src.capabilities.evidence import diff, one_step
from src.environment import game
from src.feedback.runtime import digest


RECEIPTS = Path(__file__).resolve().parents[2] / "experiments/environment/receipts"


def receipt(name):
    return json.loads((RECEIPTS / (name + ".json")).read_text())


def reseal(proof):
    proof["baseline"]["relation"] = digest(proof["product"])
    proof["seal"] = digest({k: v for k, v in proof.items() if k != "seal"})


class EvidenceTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.prior = receipt("storybook-prior")
        cls.fresh = receipt("storybook-service")
        cls.vox = receipt("vox-cut")

    def test_archived_probe_resolves_two_clock_contexts(self):
        result = diff(self.prior, self.fresh)
        self.assertEqual(result["matchedStates"], 9)
        self.assertEqual([(result[k]["lower"], result[k]["upper"]) for k in ("prior", "fresh")],
                         [(29, 31), (30, 30)])
        self.assertEqual(result["sourceCell"]["stateId"], "state_3")
        self.assertEqual(result["sourceCell"]["actionId"], "abort-A")
        self.assertEqual(result["sourceCell"]["evidenceRef"], self.fresh["origin"]["probes"][-1])
        restored, removed = result["changes"]
        self.assertEqual((restored["prior"], restored["fresh"], restored["word"]),
                         ("unknown", "pass", ["start-A", "start-B", "abort-A"]))
        self.assertEqual((removed["prior"], removed["fresh"], removed["word"], removed["reason"]),
                         ("unknown", "bad", ["start-B", "start-A", "abort-A"], "DEADLINE_EXCEEDED"))
        self.assertEqual(result["counterexample"], removed)

    def test_product_ids_are_not_semantic_state_ids(self):
        # This synthetic relabeling changes only product IDs. Original source-cell IDs stay fixed.
        fresh = copy.deepcopy(self.fresh)
        table = fresh["product"]
        remap = {r["id"]: r["id"] for r in table["states"]}
        remap["state_4"], remap["state_5"] = "state_5", "state_4"
        for state in table["states"]:
            state["id"] = remap[state["id"]]
        for row in table["rows"]:
            row["stateId"] = remap[row["stateId"]]
            row["afterStateId"] = remap.get(row["afterStateId"])
        table["states"].reverse()
        table["rows"].reverse()
        fresh["arena"] = game.arena(table, fresh["request"]["H"], fresh["request"]["always"])
        fresh["solution"] = game.solve(fresh["arena"])
        reseal(fresh)
        result = diff(self.prior, fresh)
        self.assertEqual([(r["priorStateId"], r["freshStateId"]) for r in result["changes"]],
                         [("state_4", "state_5"), ("state_5", "state_4")])
        self.assertEqual(result["counterexample"]["word"], ["start-B", "start-A", "abort-A"])

    def test_refinement_rejects_a_qualified_row_change_and_crossed_source_cell(self):
        fresh = copy.deepcopy(self.fresh)
        known = next(r for r in fresh["product"]["rows"] if r["stateId"] == "state_0")
        known["journal"][0]["sourceCell"]["row"] = "0" * 64
        reseal(fresh)
        with self.assertRaisesRegex(ValueError, "UNRELATED_PRODUCT_ROW_DRIFT"):
            diff(self.prior, fresh)
        fresh = copy.deepcopy(self.fresh)
        row = next(r for r in fresh["product"]["rows"]
                   if (r["stateId"], r["actionId"]) == ("state_4", "abort-A"))
        row["journal"][0]["sourceCell"]["stateId"] = "state_4"
        reseal(fresh)
        with self.assertRaisesRegex(ValueError, "DIFFERENT_SOURCE_CELL"):
            diff(self.prior, fresh)

    def test_refinement_rejects_clock_rule_source_and_probe_drift(self):
        def clock(proof):
            proof["request"]["due"] = 3
            proof["baseline"]["binding"]["deadline"] = 3
            proof["product"]["sourceReceiptDigest"] = digest(proof["baseline"]["binding"])

        mutations = (
            (clock, "DIFFERENT_CLOCK_RULE_OR_TOOLS"),
            (lambda p: p["baseline"]["rule"].update(role="A different rule"), "DIFFERENT_CLOCK_RULE_OR_TOOLS"),
            (lambda p: p["origin"]["source"].update(sourceSHA="0" * 64), "DIFFERENT_SOURCE_OR_LEDGER"),
            (lambda p: p["origin"]["probes"].reverse(), "NOT_ONE_ADDED_PROBE"),
        )
        for mutate, diagnostic in mutations:
            with self.subTest(diagnostic=diagnostic):
                fresh = copy.deepcopy(self.fresh)
                mutate(fresh)
                reseal(fresh)
                with self.assertRaisesRegex(ValueError, diagnostic):
                    diff(self.prior, fresh)

    def test_vox_actual_unknown_and_only_hypothetical_resolutions(self):
        original = digest(self.vox)
        result = one_step(self.vox)
        self.assertEqual(digest(self.vox), original)
        self.assertEqual((result["horizon"], result["liveRuntime"], result["actual"]["status"]),
                         (1, "UNKNOWN", "UNKNOWN"))
        self.assertEqual(result["actual"]["winningTableStates"], {"lower": 0, "upper": 2})
        self.assertEqual(len(result["mandatory"]), 11)
        self.assertEqual(len(result["actual"]["knownPass"]), 8)
        unknown = {r["actionId"] for r in result["actual"]["unknown"]}
        self.assertEqual(unknown, {"write_error_after_rename", "unqualified_external_call", "failure_cleanup_unknown"})
        controls = result["controls"]
        self.assertEqual(controls["authority"], "SYNTHETIC_CONTROL")
        self.assertEqual(controls["outsideCut"], "UNCHANGED_UNKNOWN")
        self.assertEqual(Counter(r["status"] for r in controls["passSubsets"]), {"UNKNOWN": 7, "SAT": 1})
        self.assertEqual(len({frozenset(r["assumedPass"]) for r in controls["passSubsets"]}), 8)
        self.assertTrue(all(set(r["assumedPass"]) <= unknown for r in controls["passSubsets"]))
        self.assertEqual([set(r["assumedPass"]) for r in controls["passSubsets"] if r["status"] == "SAT"], [unknown])
        self.assertEqual({r["assumedBad"]: r["status"] for r in controls["singleBad"]}, {a: "UNSAT" for a in unknown})

    def test_vox_rejects_unadmitted_action_gating_and_forged_resolution(self):
        vox = copy.deepcopy(self.vox)
        vox["request"]["always"] = []
        reseal(vox)
        with self.assertRaisesRegex(ValueError, "STATIC_ONE_STEP_ONLY"):
            one_step(vox)
        vox = copy.deepcopy(self.vox)
        vox["solution"]["status"] = "SAT"
        reseal(vox)
        with self.assertRaisesRegex(ValueError, "incorrect status"):
            one_step(vox)


if __name__ == "__main__":
    unittest.main()
