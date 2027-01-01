import contextlib
from copy import deepcopy
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from experiments.feedback.fixture import MUTANT, original
from src.feedback import ocr
from src.feedback.ocr import acquire, base_step, qualify
from src.feedback.runtime import sha


_EMPTY = {"OCR_ENGINE": None, "OCR_MODEL_IDENTITY": None}


class OcrFeedbackTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.original = original()
        cls.old, cls.changed = qualify(cls.original), qualify(MUTANT.read_bytes())
        cls.actions = {action["id"]: action for action in cls.old["actions"]}

    def test_new_bytes_rebind_source_and_ir_without_changing_reviewed_tree(self):
        raw = b"# Reviewed layout change\n\n" + self.original
        receipt = qualify(raw)["sourceReceipt"]
        old = self.old["sourceReceipt"]
        self.assertEqual(receipt["sourceSHA"], sha(raw))
        self.assertEqual(receipt["astSHA"], old["astSHA"])
        self.assertEqual(receipt["slice"]["line"], old["slice"]["line"] + 2)
        self.assertNotEqual(receipt["irDigest"], old["irDigest"])

    def test_unreviewed_module_signature_and_ambiguous_spelling_refuse(self):
        variants = (
            self.original + b"\nraise RuntimeError('unreviewed top level')\n",
            self.original.replace(b" -> Any:", b" -> str:", 1),
            self.original.replace(b"def _load_engine", b"@staticmethod\ndef _load_engine", 1),
            self.original.replace(b"def _load_engine", "def _ｌoad_engine".encode(), 1),
            self.original.replace(b'"cpu"', b'"c\\x70u"', 1),
        )
        with patch.object(ocr, "cli", side_effect=AssertionError("unreviewed source reached CLI")):
            for raw in variants:
                with self.assertRaisesRegex(ValueError, "OCR_UNREVIEWED_SOURCE"):
                    qualify(raw)
        fake_sys = SimpleNamespace(implementation=sys.implementation, version_info=sys.version_info,
                                   flags=SimpleNamespace(optimize=1))
        with patch.object(ocr, "sys", fake_sys), self.assertRaisesRegex(ValueError, "OCR_OPTIMIZED_RUNTIME"):
            qualify(self.original)

    def test_forged_ir_is_refused_even_if_receipt_hash_is_updated(self):
        bad = deepcopy(self.old)
        bad["ir"]["body"].pop(-2)
        bad["sourceReceipt"]["irDigest"] = ocr.digest(bad["ir"])
        with patch.object(ocr.fixtures, "native", side_effect=AssertionError("unqualified execution")) as native:
            with self.assertRaisesRegex(ValueError, "OCR_FRONTEND_VERIFY"):
                base_step(bad, _EMPTY, self.actions["D0/R0/ok"])
            native.assert_not_called()

    def test_base_checks_known_rows_but_never_runs_partial_row(self):
        for scenario, kind in (("ok", "normal-live"), ("construct-fail", "caught-exception-live"),
                               ("scope-inner-entry-fail", "caught-exception-live")):
            self.assertEqual(base_step(self.old, _EMPTY, self.actions["D0/R0/" + scenario])["sourceOutcome"], kind)
        with patch.object(ocr.fixtures, "native") as native:
            unknown = base_step(self.old, _EMPTY, self.actions["D0/R0/scope-exit-unknown"])
            self.assertEqual(unknown["sourceOutcome"], "unknown")
            self.assertEqual(unknown["journal"][-1]["id"], "redirect-err.exit")
            native.assert_not_called()

    def test_acquisition_observes_a_real_exit_in_each_reviewed_tree(self):
        action = deepcopy(self.actions["D0/R0/scope-exit-unknown"])
        action["params"] = dict(reversed(list(action["params"].items())))
        for q, identity in ((self.old, None), (self.changed, {"tuple": ["D0", "R0"]})):
            partial = base_step(q, _EMPTY, action)
            stdout, stderr = sys.stdout, sys.stderr
            with patch.object(ocr.fixtures, "native") as scripted:
                result = acquire(q, _EMPTY, action, partial)
                scripted.assert_not_called()
            self.assertIs(sys.stdout, stdout)
            self.assertIs(sys.stderr, stderr)
            proof = result["evidence"]
            self.assertEqual(proof["observed"]["atHole"]["OCR_MODEL_IDENTITY"], identity)
            self.assertEqual([row["capability"] for row in proof["observed"]["scopes"]], ["redirect-err", "redirect-out"])
            self.assertTrue(all(row["restored"] for row in proof["observed"]["scopes"]))
            self.assertEqual(result["step"], base_step(q, _EMPTY, self.actions["D0/R0/ok"]))
            self.assertEqual(base_step(q, _EMPTY, action), partial)

    def test_acquisition_rejects_wrong_prefix_cache_hit_and_unrestored_stream(self):
        action = self.actions["D0/R0/scope-exit-unknown"]
        partial = base_step(self.old, _EMPTY, action)
        with self.assertRaisesRegex(ValueError, "OCR_PARTIAL_MISMATCH"):
            acquire(self.changed, _EMPTY, action, partial)
        warm = base_step(self.old, _EMPTY, self.actions["D0/R0/ok"])["afterPrefix"]
        with self.assertRaisesRegex(ValueError, "OCR_MISSING_EXIT_REQUIRED"):
            acquire(self.old, warm, action, base_step(self.old, warm, action))

        class Unrestored(contextlib.redirect_stderr):
            def __exit__(self, *details):
                return None

        stderr = sys.stderr
        with patch.object(contextlib, "redirect_stderr", Unrestored), self.assertRaisesRegex(ValueError, "OCR_ACQUISITION_FAILURE"):
            acquire(self.old, _EMPTY, action, partial)
        self.assertIs(sys.stderr, stderr)
