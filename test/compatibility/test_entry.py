"""Black-box design checks without importing the production solver or checker."""

from pathlib import Path
from tempfile import TemporaryDirectory
import unittest


from experiments.compatibility.replay import PAGE, REGION, digest, encoded, invoke, model, read, request


class CompatibilityEntryTest(unittest.TestCase):
    def test_resealed_obstruction_cannot_choose_only_the_success_branch(self):
        design = model("ocr-cache-forced")
        requests = [request("ocr-return-identity"), request("ocr-preserve-identity")]
        receipt = invoke(design, requests)
        self.assertEqual(receipt["status"], "UNSAT")
        row = next(item for item in receipt["proof"]["obstruction"] if item["stateId"] == "state_0")
        self.assertEqual(row["replies"][0]["branch"], 1)
        row["replies"][0].update(branch=0, violations=[])
        receipt.pop("seal")
        with TemporaryDirectory(prefix="sbs-obstruction-") as directory:
            file = Path(directory) / "receipt.json"
            file.write_bytes(encoded({**receipt, "seal": digest(receipt)}))
            refused = invoke(design, requests, check=file, refusal="INVALID_DESIGN_PROOF")
        self.assertNotIn("proof", refused)

    def test_open_row_can_have_no_listed_response(self):
        design = read(model("promote-open"))
        for row in design["rows"]:
            if row["open"]:
                row["options"] = []
        with TemporaryDirectory(prefix="sbs-empty-open-") as directory:
            file = Path(directory) / "design.json"
            file.write_bytes(encoded(design))
            receipt = invoke(file, [PAGE, REGION])
        self.assertEqual(receipt["status"], "UNKNOWN")
        self.assertEqual((receipt["proof"]["guaranteed"], receipt["proof"]["possible"]), (1, 2))
        self.assertEqual([gap["kind"] for gap in receipt["gaps"]], ["OPEN_RESPONSES", "OPEN_RESPONSES"])

    def test_missing_enabled_row_is_invalid(self):
        design = read(model("promote-binary"))
        design["rows"].pop()
        with TemporaryDirectory(prefix="sbs-incomplete-design-") as directory:
            file = Path(directory) / "design.json"
            file.write_bytes(encoded(design))
            invoke(file, [PAGE, REGION], refusal="DESIGN_ROWS")

    def test_mismatched_horizons_are_refused(self):
        invoke(model("promote-binary"), [PAGE, request("region-independent-h1")], refusal="REQUIREMENT_SCOPE_MISMATCH")


if __name__ == "__main__":
    unittest.main()
