"""Black-box checks at the shared Python CLI, without importing either adapter."""

from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest


sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "experiments/portable"))
from replay import DEFAULT_REPO, drift, encoded, example, invoke, row_index, source


class PortableEntryTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.book1 = source(DEFAULT_REPO, "book1")
        cls.book2 = source(DEFAULT_REPO, "book2")

    def test_exact_receipt_reissues_and_changed_contract_refuses_it(self):
        independent = example("region-independent")
        initial = invoke(self.book1, independent, 0)
        self.assertEqual(initial["status"], "PROVED_CONDITIONAL")
        with TemporaryDirectory(prefix="sbs-portable-test-") as directory:
            receipt = Path(directory) / "receipt.json"
            receipt.write_bytes(encoded(initial))
            verified = invoke(self.book1, independent, 0, "--check", receipt, checked=True)
            stale = invoke(self.book1, example("page-exclusive"), 0, "--check", receipt, refusal=True)
        self.assertEqual(verified["seal"], initial["seal"])
        self.assertEqual(stale["reason"], "STALE_OR_DIFFERENT_EVIDENCE")

    def test_no_budget_leaves_held_abort_open_but_idle_abort_known(self):
        result = invoke(self.book2, example("cancel-clears"), 0)
        self.assertEqual(result["status"], "UNKNOWN")
        self.assertEqual(result["stopReason"], "BUDGET")
        self.assertEqual(result["probes"], [])
        self.assertEqual(result["work"]["acquired"], 0)
        stage = result["stages"][0]
        self.assertEqual(stage["unknown"]["distance"], 2)
        self.assertEqual(len(stage["frontier"]), 4)
        _, rows = row_index(result, stage)
        self.assertEqual(rows["state_0", "abort-A"]["outcome"], {"kind": "return", "value": "idle"})
        for opening in stage["frontier"]:
            self.assertEqual(rows[opening["stateId"], opening["actionId"]]["sourceOutcome"], "unknown")

    def test_edited_guard_is_refused_before_it_has_a_certificate(self):
        rejected = invoke(drift(self.book2), example("region-independent"), 0, refusal=True)
        self.assertEqual(rejected["reason"], "TS_UNREVIEWED_SOURCE")
        self.assertNotIn("stages", rejected)


if __name__ == "__main__":
    unittest.main()
