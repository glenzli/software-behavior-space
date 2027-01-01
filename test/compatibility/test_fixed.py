"""Verify the projection of pinned STEP rows without calling an app or language frontend."""
from hashlib import sha256
from pathlib import Path
import unittest
from unittest.mock import patch

from experiments.compatibility.replay import HERE, PAGE, REGION, read, request
from experiments.feedback.fixture import original
from src.compatibility.certificate import check
from src.compatibility.fixed import evaluate_fixed
from src.compatibility.schema import canonical, digest


class FixedTests(unittest.TestCase):
    def verify_archive(self, name, rules):
        doc = read(HERE / "fixed" / f"{name}.json")
        self.assertEqual(doc["authority"], "FIXED_SOURCE_RELATION")
        self.assertEqual(doc["liveRuntime"], "UNKNOWN")
        self.assertEqual(doc["seal"], digest({k: v for k, v in doc.items() if k != "seal"}))
        self.assertEqual(doc["sourceRef"], digest(doc["source"]))
        self.assertEqual(doc["requirementRefs"], list(map(digest, rules)))
        self.assertEqual(doc["bridge"]["src/compatibility/fixed.py"], sha256(
            (Path(__file__).resolve().parents[2] / "src/compatibility/fixed.py").read_bytes()).hexdigest())
        if doc["sourceGaps"]:
            self.assertNotIn("compatibility", doc)
            self.assertNotIn("design", doc)
            self.assertEqual(doc["status"], "UNKNOWN")
            return doc
        design = doc["design"]
        self.assertTrue(all(not row["open"] and len(row["options"]) == len(row["options"][0]["branches"]) == 1
                            for row in design["rows"]))
        self.assertEqual(len(design["rows"]), doc["work"]["baseNativeMatches"])
        proof = doc["compatibility"]
        self.assertTrue(check(design, rules, proof)["checked"])
        self.assertEqual(proof["proof"]["guaranteed"], min(r["safeThrough"] for r in doc["perRule"]))
        return doc

    def test_implementation_selects_a_row_not_the_whole_response_family(self):
        previous = read(HERE.parent / "portable/evidence.json")
        diagrams = read(HERE / "structure.json")["archivedDiagrams"]
        for name, index in (("book0", 1), ("book1", 0), ("book2", 0)):
            doc = self.verify_archive(name, [read(PAGE), read(REGION)])
            source = previous["cases"]["region-" + name]
            for key in ("sourceRef", "semanticRef"):
                self.assertEqual(doc[key], source[key])
            self.assertEqual(doc["compatibility"]["core"]["indices"], [index])
            self.assertEqual(doc["perRule"][index]["bad"]["word"], ["start-A", "start-B"])
            self.assertEqual(doc["perRule"][1 - index]["status"], "PROVED_CONDITIONAL")
            values = {s["id"]: s["values"] for s in doc["design"]["states"]}
            expected = {canonical(s["values"]): s["actions"] for s in diagrams[name]["diagram"]}
            self.assertEqual(len(expected), len(values))
            for row in doc["design"]["rows"]:
                branch = row["options"][0]["branches"][0]
                signature = expected[canonical(values[row["stateId"]])][row["actionId"]]
                self.assertEqual(signature[0][0]["outcome"], branch["outcome"])
                self.assertEqual(signature[0][0]["to"], values[branch["to"]])

    def test_fixed_ocr_original_counterfactual_and_incomplete_source(self):
        rules = [read(request("ocr-source-" + stem)) for stem in ("return-identity", "construct-identity")]
        self.assertEqual(self.verify_archive("ocr", rules)["status"], "PROVED_CONDITIONAL")
        changed = self.verify_archive("ocr-mutant", rules)
        self.assertEqual([r["bad"]["distance"] for r in changed["perRule"]], [3, 1])
        partial = [read(HERE.parent / "feedback" / f"example-{stem}.json")
                   for stem in ("return-identity", "construct-identity")]
        self.assertEqual(len(self.verify_archive("ocr-partial", partial)["sourceGaps"]), 2)

    def test_mixed_scopes_rejected_before_loading_any_adapter(self):
        with patch("src.compatibility.fixed.evaluate", side_effect=AssertionError("unexpected execution")):
            with self.assertRaisesRegex(ValueError, "REQUIREMENT_SCOPE_MISMATCH"):
                evaluate_fixed(original(), [read(PAGE), read(request("ocr-return-identity"))])
