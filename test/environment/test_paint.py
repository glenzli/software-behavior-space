"""Offline and optional read-only checks of the conditional Paint cut."""

import argparse
from copy import deepcopy
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch


sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from experiments.environment.paint import cut
from src.feedback.runtime import digest
from src.obligation.balance import balance
from src.obligation.machine import advance
from src.obligation.product import evaluate


LIVE = False
ARCHIVE = None
REQUEST = {"format": "sbs.obligation/1", "property": "matched-close", "H": 1, "due": None}


class PaintCutTest(unittest.TestCase):
    def setUp(self):
        self.source, self.effects, self.grants, self.evidence = cut.build()
        self.rows = {(row["stateId"], row["actionId"]): row for row in self.source["rows"]}

    def test_offline_receipt_binds_eighteen_anchors_and_eight_paths(self):
        self.assertEqual(self.source["sourceReceiptDigest"], digest(self.evidence))
        self.assertEqual(self.evidence["authority"], "CONDITIONAL_STATIC_SOURCE_CUT_NOT_STAGE29_ACCEPTED_ADAPTER")
        self.assertEqual(self.evidence["liveRuntime"], "UNKNOWN")
        self.assertEqual(len(self.evidence["ast"]["anchors"]), 18)
        self.assertEqual(len(self.evidence["paths"]), 8)
        self.assertEqual(len(self.rows), 16)
        self.assertEqual(set(self.rows), set(self.effects))
        for key, row in self.rows.items():
            if key[0] != "state_0":
                self.assertEqual(row["outcome"], {"kind": "unknown", "reason": "OUTSIDE_ONE_COMMAND_CUT"})
                self.assertEqual(self.effects[key], [])

    def test_local_balance_and_missing_null_return_contract(self):
        product, stage = evaluate(self.source, self.effects, REQUEST, self.grants)
        result = stage["result"]
        self.assertEqual((result["status"], result["bad"]["distance"], result["unknown"]["distance"]), ("UNKNOWN", None, 1))
        self.assertEqual(result["unknown"]["word"], ["provider_null"])
        self.assertEqual(balance(product), {"passingEdges": 7, "operationsOnPassingEdges": {"close": 7, "create": 5,
                                                                                           "fulfil": 3, "transfer": 2}})
        witness = stage["traces"]["unknown"][0]
        self.assertEqual(witness["outcome"]["reason"], "MISSING_NULL_RETURN_CALLBACK_CONTRACT")
        self.assertEqual([item["holder"] for item in witness["remaining"]["live"]], [cut.OWNER])
        self.assertEqual([item["op"] for item in self.effects["state_0", "no_allocation"]], ["close"])
        self.assertEqual([item["op"] for item in self.effects["state_0", "provider_null"]], ["create"])

    def test_local_close_does_not_discharge_provider_or_authorize_global_quiet(self):
        for image in ("null", "nonnull"):
            action = "provider_success_image_" + image
            row = self.rows["state_0", action]
            events = self.effects["state_0", action]
            self.assertEqual([item["op"] for item in events], ["create", "transfer", "close"])
            self.assertEqual(row["journal"][events[1]["at"]]["anchor"], "provider_guard")
            result = advance([], events, site={"action": action}, grants=self.grants)
            self.assertEqual(result["status"], "pass")
            self.assertEqual([item["holder"] for item in result["live"]], [cut.PROVIDER])
            altered = deepcopy(self.grants)
            altered[events[1]["evidence"]]["subject"]["ticket"] = "different-allocation"
            unknown = advance([], events, site={"action": action}, grants=altered)
            self.assertEqual((unknown["status"], unknown["reason"]), ("unknown", "MISSING_TRANSFER_EVIDENCE"))
            quiet = {**events[-1], "op": "quiet", "at": events[-1]["at"] + 1}
            global_result = advance([], [*events, quiet], site={"action": action}, grants=self.grants)
            self.assertEqual((global_result["status"], global_result["reason"]), ("bad", "UNDISCHARGED_AT_BOUNDARY"))

    def test_manifest_cannot_be_replaced_by_edited_bytes(self):
        with TemporaryDirectory(prefix="sbs-paint-manifest-") as directory:
            edited = Path(directory) / "manifest.json"
            edited.write_bytes(cut.MANIFEST.read_bytes() + b" ")
            with patch.object(cut, "MANIFEST", edited), self.assertRaisesRegex(ValueError, "PAINT_MANIFEST_PIN"):
                cut.build()

    def test_live_git_and_sdk_revalidation_returns_the_same_model(self):
        if not LIVE:
            self.skipTest("pass --live to check the fixed sibling and on-device SDK header")
        self.assertEqual(cut.build(live=True), (self.source, self.effects, self.grants, self.evidence))

    def test_original_ast_archive_has_the_pinned_shape(self):
        if ARCHIVE is None:
            self.skipTest("pass --ast-dir with the four existing dumps and exact source copy")
        summary = cut.review_ast(ARCHIVE)
        self.assertEqual(summary, {"archives": 4, "anchors": 18, "sourceSHA": self.evidence["source"]["sha256"],
                                   "authority": "RECORDED_AST_SHAPE_ONLY"})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument("--live", action="store_true")
    parser.add_argument("--ast-dir", type=Path)
    options, rest = parser.parse_known_args()
    LIVE, ARCHIVE = options.live, options.ast_dir
    unittest.main(argv=[sys.argv[0], *rest])
