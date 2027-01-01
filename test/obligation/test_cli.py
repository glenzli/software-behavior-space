"""The public entry returns machine-readable refusals, including on stale evidence."""
from pathlib import Path
import json
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
PLAN = ("--plan", "experiments/obligation/handoff.json")
DUE = ("--request", "experiments/obligation/deadline.json")


class CliTest(unittest.TestCase):
    def invoke(self, *args, stdin="", code=0):
        run = subprocess.run([sys.executable, "-I", "-S", "-B", "scripts/obligation.py", *args], cwd=ROOT,
                             input=stdin.encode(), capture_output=True, timeout=10)
        self.assertEqual(run.returncode, code, run.stdout[:256])
        result = json.loads(run.stdout)
        if code:
            self.assertFalse(result["checked"])
            self.assertEqual(result["status"], "UNKNOWN")
        return result

    def test_check_and_refuse_drift(self):
        proof = self.invoke(*PLAN, "--proof")
        self.assertEqual(proof["format"], "sbs.obligation-proof/1")
        data = json.dumps(proof)
        out = self.invoke(*PLAN, "--check", "-", stdin=data)
        self.assertEqual(out["seal"], proof["seal"])
        self.assertEqual(out["liveRuntime"], "UNKNOWN")
        stale = self.invoke(*PLAN, *DUE, "--check", "-", stdin=data, code=2)
        self.assertEqual(stale["reason"], "STALE_REQUIREMENT")

    def test_strict_parsing_and_modes(self):
        for payload, reason in [('{"H":true,"H":2}', "DUPLICATE_FIELD"), ('{"H":NaN}', "NON_INTEGER_NUMBER")]:
            self.assertEqual(self.invoke(*PLAN, "--request", "-", stdin=payload, code=2)["reason"], reason)
        self.assertEqual(self.invoke(*PLAN, *DUE, *DUE, code=2)["reason"], "AMBIGUOUS_INPUT")
        self.assertEqual(self.invoke(*PLAN, "--live", code=2)["reason"], "UNSUPPORTED_MODE")

    def test_case_and_missing_transfer_evidence(self):
        source = self.invoke("--case", "storybook")
        self.assertEqual(source["authority"], "CONDITIONAL_CONTROLLED_CUT")
        plan = json.loads((ROOT / PLAN[1]).read_text())
        plan["grants"].clear()
        result = self.invoke("--plan", "-", stdin=json.dumps(plan))
        self.assertTrue(result["checked"])
        self.assertEqual(result["status"], "UNKNOWN")
        self.assertEqual(result["unknown"]["distance"], 2)
