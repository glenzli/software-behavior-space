"""Strict CLI checks for truncated claims, source changes and contract drift."""
import json
from pathlib import Path
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
SERVICE = "experiments/environment/service.json"
STATIC = "experiments/environment/cut.json"


class CommandTest(unittest.TestCase):
    def cli(self, case, request, *args, code=0, data=None):
        argv = [sys.executable, "-I", "-S", "-B", "scripts/environment.py",
                "--case", case, "--request", request, *args]
        run = subprocess.run(argv, input=data, cwd=ROOT, capture_output=True, timeout=12)
        self.assertEqual(run.returncode, code, run.stdout[:200])
        result = json.loads(run.stdout)
        if code:
            self.assertEqual((result["checked"], result["status"]), (False, "UNKNOWN"))
        return result

    def test_scope_and_proof_drift(self):
        proof = self.cli("storybook", SERVICE, "--proof")
        raw = json.dumps(proof).encode()
        self.assertTrue(self.cli("storybook", SERVICE, "--check", "-", data=raw)["checked"])
        self.assertEqual(self.cli("storybook", SERVICE, "--stage", "0", "--check", "-", code=2, data=raw)["reason"],
                         "STALE_EVIDENCE")
        self.assertEqual(self.cli("storybook", "experiments/environment/two.json",
                                  "--check", "-", code=2, data=raw)["reason"], "STALE_CONTRACT")
        proof["solution"]["lower"]["layers"][0]["state_0"].pop()
        self.cli("storybook", SERVICE, "--check", "-", code=2, data=json.dumps(proof).encode())

    def test_static_and_malformed_contracts(self):
        self.assertEqual(self.cli("paint", STATIC)["status"], "UNKNOWN")
        self.assertEqual(self.cli("vox", SERVICE, code=2)["reason"], "STATIC_ONE_STEP_ONLY")
        self.assertEqual(self.cli("ocr", "-", data=b'{"due":2,"due":4}', code=2)["reason"], "DUPLICATE_FIELD")
        self.assertEqual(self.cli("ocr", SERVICE, "--stage=1", "--stage=2", code=2)["reason"], "AMBIGUOUS_INPUT")
