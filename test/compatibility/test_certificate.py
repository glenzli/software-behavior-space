"""Trust boundaries of the design certificate, including partial evidence."""
from copy import deepcopy
import json
from pathlib import Path
import sys
from unittest import TestCase
from unittest.mock import patch

from src.compatibility.certificate import check, issue
from src.compatibility.schema import digest


ROOT = Path(__file__).resolve().parents[2] / "experiments"


def load(path):
    return json.loads((ROOT / path).read_bytes())


def reseal(receipt):
    receipt["seal"] = digest({k: v for k, v in receipt.items() if k != "seal"})
    return receipt


class ReceiptTests(TestCase):
    def setUp(self):
        self.design = load("compatibility/models/promote-binary.json")
        self.rules = [load("portable/example-page-exclusive.json"), load("portable/example-region-independent.json")]

    def test_checker_needs_tool_bytes_but_does_not_import_solver_or_source_adapter(self):
        receipt = issue(self.design, self.rules)
        unavailable = dict.fromkeys(("src.compatibility.solve", "src.feedback.monitor", "src.feedback.flow"))
        with patch.dict(sys.modules, unavailable):
            self.assertEqual(check(self.design, self.rules, receipt)["status"], "UNSAT")

    def test_core_keeps_global_positions_and_proves_every_deletion(self):
        rules = [dict(self.rules[0], forbidden=["lit", False]), *self.rules, self.rules[1]]
        receipt = issue(self.design, rules)
        core = receipt["core"]
        self.assertEqual(core["indices"], [1, 2])
        self.assertEqual([r["drop"] for r in core["relaxations"]], [1, 2])
        self.assertEqual(core["minimality"], "INCLUSION_MINIMAL")
        for change in (lambda c: c["relaxations"].pop(),
                       lambda c: c["relaxations"].reverse(),
                       lambda c: c["relaxations"][0].update(proof=c["relaxations"][1]["proof"]),
                       lambda c: c.update(indices=[1, 3, 3]),
                       lambda c: c.update(minimality="UNRESOLVED")):
            altered = deepcopy(receipt)
            change(altered["core"])
            with self.assertRaisesRegex(ValueError, "INVALID_DESIGN_PROOF"):
                check(self.design, rules, reseal(altered))

    def test_a_refutation_can_survive_an_open_row_while_minimality_stays_unknown(self):
        # No acceptable response to the first command. The second command is entirely unspecified.
        self.design["rows"][1].update(open=True, options=[])
        rules = [dict(self.rules[0], forbidden=["lit", True])]
        receipt = issue(self.design, rules)
        self.assertEqual(receipt["status"], "UNSAT")
        self.assertEqual(receipt["core"]["minimality"], "UNRESOLVED")
        self.assertEqual(receipt["core"]["relaxations"][0]["proof"]["status"], "UNKNOWN")
        receipt["core"]["minimality"] = "INCLUSION_MINIMAL"
        with self.assertRaisesRegex(ValueError, "INVALID_DESIGN_PROOF"):
            check(self.design, rules, reseal(receipt))

    def test_unreachable_gaps_are_inventoried_but_do_not_block_a_witness(self):
        self.design["rows"][-1].update(open=True, options=[])
        rules = self.rules[:1]
        receipt = issue(self.design, rules)
        self.assertEqual(receipt["status"], "SAT")
        self.assertEqual(receipt["gaps"], [{"kind": "OPEN_RESPONSES", "stateId": "state_ab", "actionId": "start-B"}])
        receipt["gaps"] = []
        with self.assertRaisesRegex(ValueError, "INVALID_DESIGN_PROOF"):
            check(self.design, rules, reseal(receipt))

    def test_explicit_dead_end_is_safe_for_prefixes_only(self):
        self.design["states"][0]["enabled"] = []
        del self.design["rows"][:2]
        receipt = issue(self.design, self.rules)
        self.assertEqual(receipt["status"], "SAT")
        self.assertEqual(receipt["scope"]["terminalStates"], ["state_0"])
        self.design["states"][0]["enabled"] = ["start-A"]
        with self.assertRaisesRegex(ValueError, "DESIGN_ROWS"):
            issue(self.design, self.rules)

    def test_bound_initial_or_tool_change_invalidates_receipt_even_for_same_verdict(self):
        design = self.design
        rules = [dict(rule, H=100) for rule in self.rules]
        receipt = issue(design, rules)
        self.assertEqual(receipt["proof"]["possible"], 1)
        for problem, requests in ((design, self.rules), (design, rules[::-1]),
                                  (dict(design, initial=["state_a"]), [dict(r, initial=["state_a"]) for r in rules])):
            with self.assertRaisesRegex(ValueError, "STALE_DESIGN_RECEIPT"):
                check(problem, requests, receipt)
        receipt["tools"]["src/compatibility/solve.py"] = "changed"
        with self.assertRaisesRegex(ValueError, "STALE_DESIGN_RECEIPT"):
            check(design, rules, reseal(receipt))
