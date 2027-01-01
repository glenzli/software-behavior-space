"""Map scoped effects in the fixed OCR relation and reject mutated journals."""

from copy import deepcopy
from pathlib import Path
import sys
import unittest


sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from src.feedback.ocr import admit
from src.feedback.relation import Relation
from src.obligation.ocr import ACTIONS, ENV, lower, original


OPEN, LOAD, FAIL = ACTIONS
CREATES = [("create", "redirect-out", 1), ("create", "redirect-err", 2)]


class OcrObligationsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cut = cls.enterClassContext(admit(original()))
        cls.catalog = {a["id"]: a for a in cls.cut.actions}

    def setUp(self):
        self.relation = Relation("0" * 64, self.cut.initial, [self.catalog[key] for key in ACTIONS], self.cut.step,
                                 environment=ENV)

    def check(self, state_id, action_id, expected):
        state = next(s["values"] for s in self.relation.states if s["id"] == state_id)
        row = self.relation.edges[state_id, action_id]
        self.assertEqual(lower(state, self.catalog[action_id], row, self.cut.scope),
                         [{"op": op, "owner": action_id, "resource": resource, "at": at} for op, resource, at in expected])

    def test_normal_and_caught_construct_paths_close_after_both_exits(self):
        self.check("state_0", LOAD, CREATES + [("fulfil", "redirect-err", 5), ("fulfil", "redirect-out", 6), ("close", "", 8)])
        self.check("state_0", FAIL, CREATES + [("fulfil", "redirect-err", 4), ("fulfil", "redirect-out", 5), ("close", "", 6)])
        self.assertEqual(self.relation.edges["state_0", FAIL]["sourceOutcome"], "caught-exception-live")

    def test_warm_cache_never_opens_a_scope_even_with_a_failing_constructor_script(self):
        warm = self.relation.edges["state_0", LOAD]["afterStateId"]
        self.check(warm, FAIL, [("close", "", 0)])

    def test_only_the_acquired_point_changes_the_missing_exit_obligations(self):
        warm = self.relation.edges["state_0", LOAD]["afterStateId"]
        self.check("state_0", OPEN, CREATES)
        self.check(warm, OPEN, CREATES)
        missing = self.relation.edges["state_0", OPEN]["journal"][-1]
        self.relation.acquire({"stateId": "state_0", "actionId": OPEN, "eligible": True, "call": missing}, self.cut.checked_acquire)
        self.check("state_0", OPEN, CREATES + [("fulfil", "redirect-err", 5), ("fulfil", "redirect-out", 6), ("close", "", 8)])
        self.check(warm, OPEN, CREATES)
        forged = deepcopy(self.relation.edges["state_0", OPEN])
        forged["evidenceRef"] = None
        with self.assertRaisesRegex(ValueError, "OCR_OBLIGATION_JOURNAL"):
            lower(self.cut.initial, self.catalog[OPEN], forged, self.cut.scope)

    def test_forged_exit_order_extra_effect_scope_and_source_location_are_rejected(self):
        row = self.relation.edges["state_0", LOAD]
        reversed_exits = deepcopy(row)
        reversed_exits["journal"][5:7] = list(reversed(reversed_exits["journal"][5:7]))
        extra_effect = deepcopy(row)
        extra_effect["journal"].append({"kind": "external", "id": "unreviewed-io", "args": [], "outcome": {"kind": "ok", "value": None}})
        relocated = deepcopy(row)
        relocated["journal"][1]["at"]["line"] += 1
        for changed in (reversed_exits, extra_effect, relocated):
            with self.assertRaisesRegex(ValueError, "OCR_OBLIGATION_JOURNAL"):
                lower(self.cut.initial, self.catalog[LOAD], changed, self.cut.scope)
        with self.assertRaisesRegex(ValueError, "OCR_OBLIGATION_SCOPE"):
            lower(self.cut.initial, self.catalog[LOAD], row, {})


if __name__ == "__main__":
    unittest.main()
