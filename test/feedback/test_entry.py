"""Black-box tests of the bounded evaluation entry point and its evidence scope."""

import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from experiments.feedback.fixture import MUTANT, MUTANT_SHA, ORIGINAL_SHA, original


ROOT = Path(__file__).resolve().parents[2]
EXAMPLES = ROOT / "experiments/feedback"
OPEN = "D0/R0/scope-exit-unknown"
LOAD_OTHER = "D0/R1/ok"
FAIL_OTHER = "D0/R1/construct-fail"


def sha(data):
    return hashlib.sha256(data).hexdigest()


class EvaluateEntryTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.original = original()

    def invoke(self, example, *args, source="-", stdin=None, reject=False):
        completed = subprocess.run(
            [
                sys.executable, "-I", "-S", "-B", "scripts/evaluate.py",
                "--source", str(source), "--request", str(EXAMPLES / f"example-{example}.json"),
                *map(str, args),
            ],
            cwd=ROOT,
            input=self.original if source == "-" and stdin is None else stdin,
            capture_output=True,
            timeout=25,
        )
        try:
            output = json.loads(completed.stdout)
        except (ValueError, UnicodeDecodeError) as error:
            self.fail(f"{error}: {completed.stdout!r} {completed.stderr!r}")
        if reject:
            self.assertNotEqual(completed.returncode, 0, output.get("status"))
            self.assertEqual(output["status"], "UNKNOWN")
            self.assertTrue(output["reason"])
        else:
            self.assertEqual(completed.returncode, 0, (output.get("reason"), completed.stderr))
        return output

    def assert_one_local_probe(self, result, actions=(OPEN,)):
        self.assertEqual(len(result["probes"]), 1)
        self.assertEqual(result["work"]["acquired"], 1)
        probe = result["probes"][0]
        self.assertEqual(probe["stateId"], "state_0")
        self.assertIn(probe["actionId"], actions)
        self.assertEqual(probe["sourceRef"], result["sourceRef"])
        self.assertRegex(probe["evidenceRef"], "^[a-f0-9]{64}$")
        evidence = probe["evidence"]
        self.assertEqual(evidence["format"], "sbs.feedback.ocr-acquisition/1")
        self.assertEqual(evidence["sourceSHA"], ORIGINAL_SHA)
        self.assertEqual(evidence["missing"]["id"], "redirect-err.exit")
        self.assertEqual(evidence["choice"], {"kind": "ok", "value": None})
        events = evidence["observed"]["external"]
        self.assertEqual([event["id"] for event in events[-2:]], ["redirect-err.exit", "redirect-out.exit"])
        self.assertEqual(events[-2]["outcome"], evidence["choice"])
        self.assertIs(evidence["observed"]["streamsRestored"], True)
        return probe

    def test_one_exit_observation_settles_horizon_one_and_retires_old_evidence(self):
        initial = self.invoke("return-identity")
        self.assertEqual(initial["format"], "sbs.evaluation/1")
        self.assertEqual(initial["status"], "UNKNOWN")
        self.assertEqual(initial["liveRuntime"], "UNKNOWN")
        self.assertEqual(initial["probes"], [])
        self.assertEqual(len(initial["stages"]), 1)
        self.assertEqual(initial["stages"][0]["unknown"]["word"], [OPEN])
        self.assertEqual(initial["remainingTarget"]["call"]["id"], "redirect-err.exit")

        refined = self.invoke("return-identity", "--budget", 1)
        self.assertEqual(refined["status"], "PROVED_CONDITIONAL")
        self.assertEqual(refined["liveRuntime"], "UNKNOWN")
        self.assertEqual(refined["stages"][0], initial["stages"][0])
        self.assertEqual(len(refined["stages"]), 2)
        self.assertEqual(refined["stages"][1]["safeThrough"], 1)
        self.assertEqual(refined["stages"][1]["unknownRows"], 1)
        self.assertEqual([len(s["frontier"]) for s in refined["stages"]], [1, 0])
        self.assertEqual(refined["stopReason"], "BOUND_COVERED")
        self.assertIsNone(refined["remainingTarget"])
        probe = self.assert_one_local_probe(refined)

        for field in ("sourceRef", "requirementRef"):
            self.assertEqual(initial[field], refined[field])
        retired = refined["retirements"][0]
        for field in ("semanticRef", "proofRef"):
            self.assertNotEqual(initial[field], refined[field])
            self.assertIn(initial[field], retired["retired"])
            self.assertNotIn(refined[field], retired["retired"])
        for field in ("sourceRef", "requirementRef"):
            self.assertIn(initial[field], retired["retained"])
        indexed = []
        for stage in refined["stages"]:
            points = {}
            for ref in refined["relations"][stage["semanticRef"]]["rows"]:
                row = refined["rows"][ref]
                points[row["stateId"], row["actionId"]] = ref
            indexed.append(points)
        old_rows, new_rows = indexed
        row_key = ("state_0", OPEN)
        self.assertEqual({key for key, ref in old_rows.items() if new_rows[key] != ref}, {row_key})
        self.assertEqual(refined["rows"][old_rows[row_key]]["sourceOutcome"], "unknown")
        restored = refined["rows"][new_rows[row_key]]
        self.assertEqual(restored["sourceOutcome"], "normal-live")
        self.assertEqual(restored["evidenceRef"], probe["evidenceRef"])
        self.assertIn(old_rows[row_key], retired["retired"])
        self.assertTrue((set(old_rows.values()) - {old_rows[row_key]}) <= set(retired["retained"]))

        with tempfile.TemporaryDirectory(prefix="sbs-feedback-check-") as work:
            certificate = Path(work) / "certificate.json"
            certificate.write_text(json.dumps(refined), encoding="utf-8")
            checked = self.invoke("return-identity", "--budget", 1, "--check", certificate)
            self.assertIs(checked["checked"], True)
            self.assertEqual(checked["seal"], refined["seal"])
            stale = self.invoke("return-identity", "--check", certificate, reject=True)
            self.assertEqual(stale["reason"], "STALE_OR_DIFFERENT_EVIDENCE")

    def test_same_action_remains_unknown_from_the_other_reachable_state(self):
        result = self.invoke("return-identity-h2", "--budget", 1)
        self.assertEqual([row["status"] for row in result["stages"]], ["UNKNOWN", "UNKNOWN"])
        self.assertEqual(result["stages"][-1]["safeThrough"], 1)
        self.assertEqual([len(s["frontier"]) for s in result["stages"]], [2, 1])
        self.assertEqual(result["stopReason"], "BUDGET")
        self.assert_one_local_probe(result)
        target = result["remainingTarget"]
        self.assertNotEqual(target["stateId"], "state_0")
        self.assertEqual(target["actionId"], OPEN)
        self.assertEqual(target["call"]["id"], "redirect-err.exit")
        self.assertEqual(result["stages"][-1]["unknown"]["distance"], 2)
        self.assertEqual(result["stages"][-1]["unknown"]["word"], [LOAD_OTHER, OPEN])

    def test_full_alphabet_respects_budget_and_leaves_other_exits_unqualified(self):
        result = self.invoke("return-identity-full", "--budget", 1)
        self.assertEqual(result["status"], "UNKNOWN")
        candidates = {
            f"{detection}/{recognition}/scope-exit-unknown"
            for detection in ("D0", "D1") for recognition in ("R0", "R1")
        }
        probe = self.assert_one_local_probe(result, candidates)
        before, after = result["stages"]
        self.assertEqual((before["states"], before["rows"]), (5, 80))
        self.assertEqual((after["states"], after["rows"]), (5, 80))
        self.assertEqual(after["unknownRows"], before["unknownRows"] - 1)
        self.assertEqual([len(s["frontier"]) for s in result["stages"]], [4, 3])
        self.assertEqual(after["unknown"]["distance"], 1)
        self.assertIn(result["remainingTarget"]["actionId"], candidates - {probe["actionId"]})
        self.invoke("return-identity-full", "--budget", 17, reject=True)

    def test_new_failure_requirement_rebinds_and_refutes_the_private_mutation(self):
        previous = self.invoke("construct-identity", "--budget", 1)
        self.assertEqual(previous["status"], "PROVED_CONDITIONAL")
        self.assert_one_local_probe(previous)
        # Use a fresh source hash while preserving the exact controlled mutation.
        changed_source = MUTANT.read_bytes() + b"\n# Temporary black-box acceptance input.\n"
        self.assertNotIn(sha(changed_source), (ORIGINAL_SHA, MUTANT_SHA))
        with tempfile.TemporaryDirectory(prefix="sbs-feedback-source-") as work:
            original = Path(work) / "original.py.txt"
            variant = Path(work) / "variant.py.txt"
            original.write_bytes(self.original)
            variant.write_bytes(changed_source)
            certificate = Path(work) / "old-certificate.json"
            certificate.write_text(json.dumps(previous), encoding="utf-8")
            changed = self.invoke("construct-identity", "--budget", 1, "--before-source", original, source=variant)
            stale = self.invoke("construct-identity", "--budget", 1, "--check", certificate, stdin=changed_source, reject=True)
            self.assertEqual(stale["reason"], "STALE_OR_DIFFERENT_EVIDENCE")
        self.assertEqual(changed["status"], "MODEL_COUNTEREXAMPLE")
        self.assertEqual(changed["stages"][-1]["bad"]["distance"], 1)
        self.assertEqual(changed["stages"][-1]["bad"]["word"], [FAIL_OTHER])
        self.assertEqual(changed["source"]["sourceSHA"], sha(changed_source))
        self.assertNotEqual(changed["sourceRef"], previous["sourceRef"])
        self.assertIs(changed["transition"]["sharedSource"], False)
        self.assertIn(previous["sourceRef"], changed["transition"]["retired"])
        self.assertIn(previous["proofRef"], changed["transition"]["retired"])

    def test_wrong_expectation_and_an_unsupported_source_fail_closed(self):
        result = self.invoke("wrong-return-identity")
        self.assertEqual(result["status"], "MODEL_COUNTEREXAMPLE")
        self.assertEqual(result["stages"][0]["bad"]["word"], [LOAD_OTHER])
        self.assertEqual(result["probes"], [])
        missing = self.invoke("return-identity", stdin=b"# _load_engine is absent\n", reject=True)
        self.assertFalse(missing.get("proofRef"))

    def test_monitor_gap_has_no_source_probe_and_a_resigned_claim_is_rejected(self):
        result = self.invoke("missing-field", "--budget", 16)
        self.assertEqual(result["status"], "UNKNOWN")
        self.assertEqual(result["liveRuntime"], "UNKNOWN")
        self.assertEqual(result["probes"], [])
        self.assertEqual(result["work"]["acquired"], 0)
        self.assertEqual(len(result["stages"]), 1)
        self.assertEqual(result["stages"][0]["unknownRows"], 0)
        self.assertEqual(result["stages"][0]["unknown"]["word"], [LOAD_OTHER])
        self.assertEqual(result["remainingTarget"]["reason"], "MONITOR_GAP")
        self.assertEqual(result["stages"][0]["frontier"][0]["kind"], "MONITOR")
        self.assertIs(result["remainingTarget"]["eligible"], False)

        altered = {key: value for key, value in result.items() if key != "seal"}
        altered["status"] = "PROVED_CONDITIONAL"
        altered["seal"] = sha(json.dumps(
            altered, sort_keys=True, separators=(",", ":"), ensure_ascii=False
        ).encode("utf-8"))
        self.assertNotEqual(altered["seal"], result["seal"])
        with tempfile.TemporaryDirectory(prefix="sbs-feedback-resigned-") as work:
            certificate = Path(work) / "resigned.json"
            certificate.write_text(json.dumps(altered), encoding="utf-8")
            rejected = self.invoke("missing-field", "--budget", 16, "--check", certificate, reject=True)
        self.assertEqual(rejected["reason"], "STALE_OR_DIFFERENT_EVIDENCE")


if __name__ == "__main__":
    unittest.main()
