"""Cross-language acceptance and counterfactual controls on sealed inputs."""
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from src.feedback.runtime import digest
from src.obligation import bridge, product
from src.obligation.certificate import check, issue, report
from src.obligation.quotient import inspect_relation
from src.obligation.residence import analyze, verify


def load(name):
    return json.loads((ROOT / "experiments/obligation" / (name + ".json")).read_bytes())


class SourceTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.inputs = {case: load("receipts/" + case + "-source") for case in ("ocr", "storybook")}
        cls.proofs = {case: issue(case, receipt, load("safety")) for case, receipt in cls.inputs.items()}

    def test_known_prefix_is_not_a_leak_or_a_release(self):
        for case, depths, count in [("ocr", [0, 1, 100], 2), ("storybook", [1, 1, 2, 2, 100], 1)]:
            proof = self.proofs[case]
            self.assertEqual(report(proof)["safeByStage"], depths)
            self.assertEqual(proof["liveRuntime"], "UNKNOWN")
            begin = proof["stages"][0]
            self.assertEqual(begin["result"]["status"], "UNKNOWN")
            self.assertIsNone(begin["result"]["bad"]["distance"])
            self.assertEqual(begin["traces"]["unknown"][-1]["remaining"]["count"], count)
            self.assertIsNone(begin["traces"]["unknown"][-1]["remaining"]["base"])
            raw, events = next(bridge.stages(case, self.inputs[case]))
            open_product, _ = product.evaluate(raw, events, load("safety"))
            self.assertEqual(inspect_relation(open_product, begin["rule"])["status"], "UNKNOWN")
            self.assertEqual(report(proof)["invariant"], "ALL_FINITE_PREFIXES")
            self.assertEqual(report(proof)["balance"]["passingEdges"], report(proof)["rows"])

    def test_the_observable_determines_the_quotient(self):
        q = self.proofs["storybook"]["quotient"]
        self.assertTrue(q["compatibilityCheck"]["checked"])
        self.assertEqual([len(q["projections"][key]["classes"]) for key in ("live", "holders")], [8, 4])
        self.assertEqual(len(q["projections"]["holders"]["oneStepBound"]["witnesses"]), 6)
        coarse = q["projections"]["count"]
        self.assertEqual(coarse["distinction"], {"kind": "OBSERVATION", "suffix": ["abort-A"]})
        self.assertEqual([p["offers"][0][0]["outcome"]["count"] for p in coarse["witness"]], [0, 1])
        ocr = self.proofs["ocr"]["quotient"]
        self.assertEqual(ocr["projections"]["empty"]["oneStepBound"]["states"], 1)

    def test_action_renaming_and_fixed_action_merging_are_different(self):
        candidates = self.proofs["storybook"]["quotient"]["renamings"]
        good = candidates["swapJobs"]
        self.assertEqual((good["status"], len(good["pairs"]), good["checkedTransitions"]), ("ISOMORPHISM", 8, 48))
        bad = candidates["swapOnlyStart"]
        self.assertEqual((bad["word"], bad["renamed"], bad["counts"]),
                         (["start-A", "finish-A"], ["start-B", "finish-A"], [0, 1]))
        weak = self.proofs["ocr"]["quotient"]["renamings"]["swapConstructionChoices"]
        self.assertEqual((weak["status"], len(weak["pairs"])), ("OBSERVATIONAL_EQUIVALENCE", 7))
        self.assertGreater(len(weak["pairs"]), len({s for s, _ in weak["pairs"]}))

    def test_conditional_deadline_and_two_distances(self):
        doc = self.inputs["storybook"]
        for h in (0, 2, 3, 100):
            proof = issue("storybook", doc, {**load("deadline"), "H": h})
            first = proof["stages"][0]["result"]
            self.assertEqual([first[x]["distance"] for x in ("unknown", "bad")], [2, 3])
            self.assertEqual(first["safeThrough"], min(1, h))
            res = report(proof)
            self.assertEqual(res["status"], "MODEL_COUNTEREXAMPLE" if h >= 3 else "PROVED_CONDITIONAL")
            self.assertEqual(res["bad"], {"distance": 3, "word": ["start-A", "start-A", "abort-B"]})
            self.assertEqual(res["reason"], "DEADLINE_EXCEEDED" if h >= 3 else None)
            self.assertEqual(res["safeThrough"], min(2, h))
            self.assertEqual(res["invariant"], "UNKNOWN")
            self.assertFalse(res["renamings"])
        self.assertEqual(report(issue("ocr", self.inputs["ocr"], load("deadline")))["safeThrough"], 100)

    def test_no_finite_bound_requires_same_obligation_around_loop(self):
        proof = self.proofs["storybook"]
        bound = proof["bound"]
        self.assertEqual((bound["status"], bound["prefix"], bound["cycle"]),
                         ("NO_FINITE_BOUND", ["start-A"], ["start-A"]))
        self.assertEqual(bound["check"], {"checked": True, "vertices": 10, "preservingEdges": 40})
        self.assertEqual(self.proofs["ocr"]["bound"]["due"], 0)
        with self.assertRaisesRegex(ValueError, "BOUND_DISCHARGED"):
            verify(proof["finalProduct"], {**bound, "cycle": ["finish-A", "start-A"]})
        raw, events = next(bridge.stages("storybook", self.inputs["storybook"]))
        open_product, _ = product.evaluate(raw, events, load("safety"))
        with self.assertRaisesRegex(ValueError, "BOUND_NEEDS_CLOSED_SAFE_GRAPH"):
            analyze(open_product)

    def test_one_step_release_and_recreate_is_not_persistence(self):
        # Consecutive instances at the same static site have equal names.
        # Each older debt is still fulfilled before the new one opens.
        from src.feedback.relation import Relation
        raw = Relation("a" * 64, {"started": False}, [{"id": "tick", "params": {}, "choices": {}}],
                       lambda s, a: {"sourceOutcome": "normal-live", "outcome": {"kind": "return"},
                                     "afterPrefix": {"started": True}, "journal": []},
                       environment="same-site-control").snapshot()
        create = {"op": "create", "owner": "x", "resource": "r", "ticket": "linear",
                  "actor": "x", "version": "v", "at": 1}
        events = {("state_0", "tick"): [create],
                  ("state_1", "tick"): [dict(create, op="fulfil", at=0), create]}
        graph, _ = product.evaluate(raw, events, load("safety"))
        bound = analyze(graph)
        self.assertEqual((bound["status"], bound["due"]), ("TIGHT_BOUND", 1))
        self.assertEqual(bound["check"]["preservingEdges"], 0)

    def test_remove_one_fulfil_after_lowering(self):
        # A controlled fault in the monitor input, never admitted as a source observation.
        for case, cell, word in [("ocr", ("state_0", "D0/R0/scope-exit-unknown"), ["D0/R0/scope-exit-unknown"]),
                                 ("storybook", ("state_1", "finish-A"), ["start-A", "finish-A"])]:
            relation, events = list(bridge.stages(case, self.inputs[case]))[-1]
            row = events[cell]
            row.pop(next(i for i, item in enumerate(row) if item["op"] == "fulfil"))
            _, stage = product.evaluate(relation, events, load("safety"))
            self.assertEqual(stage["result"]["bad"]["word"], word)
            last = stage["traces"]["bad"][-1]
            self.assertEqual(last["outcome"]["reason"], "UNDISCHARGED_AT_BOUNDARY")
            self.assertEqual(last["remaining"]["count"], 1)
            self.assertNotEqual(stage["binding"]["effects"], self.proofs[case]["stages"][-1]["binding"]["effects"])

    def test_self_resealed_probes_and_proofs_are_rejected(self):
        for case, receipt in self.inputs.items():
            other = deepcopy(receipt)
            other["probes"][0]["evidence"]["observed"] = {}
            with self.assertRaisesRegex(ValueError, "EVALUATION_SEAL"):
                issue(case, other, load("safety"))
            other["seal"] = digest({k: v for k, v in other.items() if k != "seal"})
            with self.assertRaisesRegex(ValueError, "UNREVIEWED_SOURCE_RECEIPT"):
                issue(case, other, load("safety"))
            target = deepcopy(self.proofs[case])
            target["stages"][-1]["result"]["safeThrough"] = 99
            target["seal"] = digest({k: v for k, v in target.items() if k != "seal"})
            with self.assertRaisesRegex(ValueError, "INVALID_PROOF"):
                check(self.proofs[case], target)
