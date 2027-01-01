"""Source-bound deployment, negative controls, and independent word classification."""
from collections import Counter
from copy import deepcopy
from itertools import product
import json
from pathlib import Path
import subprocess
import sys
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from scripts.evaluate import documents
from src.enforcement import admission, certificate, control, storybook, witness
from src.feedback.runtime import canonical, digest


class InterfaceTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.result = certificate.issue()
        cls.old = documents(ROOT / "experiments/environment/receipts/storybook-service.json", 8_388_608)
        cls.access = cls.result["boundaries"]["beforeAccept"]
        cls.arena = control.bind(cls.old["arena"], cls.access["rights"])

    def test_proposed_control_cannot_choose_a_callback(self):
        self.assertEqual(self.result["liveRuntime"], "UNKNOWN")
        self.assertEqual(self.result["boundary"]["otherWriters"], ["setIllustrationBaseline"])
        self.assertEqual(self.result["boundary"]["excludedCallers"], ["acceptRenderedAttempt", "automatic"])
        self.assertTrue(all(v["status"] == "INCOMPATIBLE"
                            for v in self.result["boundaries"]["passive"]["candidates"].values()))
        options = self.access["candidates"]
        for name, first, second in (("greatest", "A", "B"), ("holders1", "A", "B"),
                                    ("holders2", "B", "A"), ("window2", "A", "B")):
            self.assertEqual(options[name]["prefix"], ["start-" + first, "start-" + second])
            self.assertEqual(options[name]["missing"], ["finish-" + second, "abort-" + second])
            self.assertEqual({e["reason"] for e in options[name]["outsideGate"].values()}, {"DEADLINE_EXCEEDED"})
        serial = options["window1"]
        self.assertEqual(serial["originalLanguage"], "PROJECTED_ONLY")
        self.assertEqual(len(serial["absentOffers"]["state_0"]), 4)
        self.assertEqual(serial["offeredFrom"], self.access["synthesis"]["reachable"])

    def test_counterexample_and_intervention_compare_against_actual_events(self):
        witness1, retry = self.result["manual"], self.result["intervention"]
        self.assertEqual(witness1["word"], ["start-A", "start-B", "finish-B"])
        self.assertEqual(witness1["events"][2]["ages"], {"A": 2})
        self.assertEqual(witness1["terminal"]["reason"], "DEADLINE_EXCEEDED")
        self.assertTrue(all(e["outsideQuery"] for e in witness1["events"][3:]))
        self.assertEqual(retry["events"][1]["kind"], "blocked")
        self.assertFalse(retry["events"][1]["charged"])
        self.assertEqual(retry["word"], ["start-A", "finish-A", "start-B", "finish-B"])
        self.assertIsNone(retry["terminal"])
        native = admission.acquire("guarded", False, self.result["guard"])
        native["observations"][1]["after"]["jobs"][2]["status"] = "applying"
        with self.assertRaisesRegex(ValueError, "EFFECT_BEFORE_DENY"):
            witness.trace(self.old, native, self.access["rights"], self.access["synthesis"]["reachable"])

    def test_visible_history_vs_hidden_stutter(self):
        history = self.result["driverObservation"]
        self.assertEqual(history["all"]["memoryless"]["status"], "CONFLICT")
        self.assertEqual(history["all"]["withNotices"]["status"], "EXACT")
        invisible = history["writes"]["withNotices"]
        self.assertEqual(invisible["status"], "CONFLICT")
        self.assertEqual({len(invisible["left"]), len(invisible["right"])}, {1, 2})
        self.assertEqual(invisible["proposal"], "start-A")
        at_promote = self.result["boundaries"]["beforePromote"]["implementation"]
        self.assertEqual(at_promote["views"]["holders"]["memoryless"]["status"], "CONFLICT")
        self.assertEqual(self.access["implementation"]["views"]["constant"]["memoryless"]["status"], "CONFLICT")
        self.assertEqual(self.result["guard"], {"0": ["start-A", "start-B"], "1": []})
        charged = self.result["boundaries"]["chargeBusy"]["synthesis"]
        self.assertEqual(charged["solution"]["status"], "UNSAT")
        self.assertEqual(charged["depth"], {"lower": 2, "upper": 2})

    def test_renaming_must_include_completion(self):
        swaps = self.access["transport"]
        self.assertEqual(swaps["swapJobs"]["status"], "ISOMORPHISM")
        self.assertEqual(swaps["swapJobs"]["checkedTransitions"], 18)
        self.assertEqual(swaps["swapOnlyStart"]["word"], ["start-A", "finish-A"])
        self.assertEqual(swaps["swapOnlyStart"]["renamed"], ["start-B", "finish-A"])

    def test_forced_observations_become_sufficient_at_two(self):
        stages = self.result["stages"]
        self.assertEqual([s["status"] for s in stages], ["UNKNOWN", "UNKNOWN", "SAT", "SAT", "SAT"])
        self.assertEqual([len(s["forcedGaps"]) for s in stages], [2, 1, 0, 0, 0])
        self.assertEqual([s["boundsAgreeAtFixpoint"] for s in stages], [False, False, True, True, True])
        self.assertTrue(all(s["reachable"] == self.access["synthesis"]["reachable"] for s in stages[2:]))
        self.assertEqual([(s["rawDomain"]["bad"], s["rawDomain"]["unknown"]) for s in stages],
                         [(308, 258), (308, 150), (308, 40), (322, 20), (336, 0)])

    def test_unique_one_bit_filter_for_the_maximum(self):
        # Starts at empty are required. Enumerate the four remaining choices.
        choices = [[], ["start-A"], ["start-B"], ["start-A", "start-B"]]
        supported = []
        sense = storybook.views(self.old["product"])["busy"]
        for busy in choices:
            table = {"0": choices[-1], "1": busy}
            try:
                control.check_gate(self.arena, self.access["rights"], self.access["synthesis"]["solution"], sense, table)
            except ValueError:
                continue
            supported.append(table)
        self.assertEqual(supported, [self.result["guard"]])
        with self.assertRaisesRegex(ValueError, "UNREACHED_GUARD_ENTRY"):
            control.check_gate(self.arena, self.access["rights"], self.access["synthesis"]["solution"],
                               sense, {**self.result["guard"], "2": []})

    def test_four_letter_census_by_plain_timestamp_simulator(self):
        def run(word, guard):
            ages = {}
            for a in word:
                op, owner = a.split("-")
                if (op == "start") == (owner in ages):
                    return "unavailable"
                if guard and op == "start" and ages:
                    return "blocked"
                ages = {k: age + 1 for k, age in ages.items()}
                if op == "start":
                    ages[owner] = 0
                else:
                    del ages[owner]
                if 2 in ages.values():
                    return "bad"
            return "safe"

        pairs = Counter((run(w, False), run(w, True)) for w in product(self.old["arena"]["actions"], repeat=4))
        self.assertEqual(pairs, {("safe", "safe"): 16, ("safe", "blocked"): 16, ("bad", "blocked"): 28,
                                 ("unavailable", "blocked"): 36, ("unavailable", "unavailable"): 1200})
        for i, case in enumerate(("opportunities", "guarded")):
            counted = self.result["domain"]["counts"][case]
            for key in ("safe", "bad", "unknown", "blocked", "unavailable"):
                self.assertEqual(counted[key], sum(n for pair, n in pairs.items() if pair[i] == key))

    def test_resealing_cannot_change_the_scope_clock_or_proof(self):
        for path in [("evidence", "manual"), ("prior",), ("tools",), ("request", "due"),
                     ("boundary", "unit"), ("domain", "depth"), ("guard", "1"),
                     ("boundaries", "beforeAccept", "rights", "state_1", "finish-A"),
                     ("manual", "word"), ("driverObservation", "all"), ("liveRuntime",)]:
            candidate = deepcopy(self.result)
            obj = candidate
            for key in path[:-1]:
                obj = obj[key]
            obj[path[-1]] = "gate"
            candidate["seal"] = digest({k: v for k, v in candidate.items() if k != "seal"})
            with self.subTest(path=path), self.assertRaises(ValueError):
                certificate.verify(self.result, candidate)

    def test_receipts_have_external_trust_roots(self):
        fake = admission.acquire("manual", False)
        fake["scope"]["liveRuntime"] = "PROVED"
        fake["seal"] = digest({k: v for k, v in fake.items() if k != "seal"})
        with patch.object(admission, "documents", return_value=fake), self.assertRaisesRegex(ValueError, "UNREVIEWED"):
            admission.acquire("manual", False)
        with patch.object(admission, "adapters", return_value={}), self.assertRaisesRegex(ValueError, "UNREVIEWED"):
            admission.acquire("callers", False)
        with self.assertRaisesRegex(ValueError, "GUARD_OR_EVIDENCE_DRIFT"):
            admission.acquire("guarded", False, {"0": []})
        with self.assertRaisesRegex(ValueError, "STALE_PROBE_WORD"):
            admission.acquire("manual", False, word=["start-B", "start-A", "finish-A"])
        callers = admission.acquire("callers", False)
        callers["callers"][1]["priorGuard"]["onPresent"] = "unknown"
        with self.assertRaisesRegex(ValueError, "UNQUALIFIED_MANUAL_GATE"):
            admission.boundary(self.old, callers)
        scope = deepcopy(self.result["boundary"])
        scope["opportunities"]["abort"]["held"] = "unknown"
        with self.assertRaisesRegex(ValueError, "OPEN_AUTHORITY"):
            storybook.qualify(self.old, scope)

    def test_cli_rejects_ambiguous_bytes_and_changed_depth(self):
        for args, data, reason in [(["--check", "-"], '{"x":1,"x":1}', "DUPLICATE_FIELD"),
                                   (["--words", "3", "--check", "-"], canonical(self.result), "STALE_DOMAIN"),
                                   (["--words", "2"], "", "REQUEST_WORD_LENGTH"),
                                   (["--words", "4", "--words=5"], "", "AMBIGUOUS_INPUT")]:
            p = subprocess.run([sys.executable, "-I", "-S", "-B", str(ROOT / "scripts/enforcement.py"), *args],
                               input=data, text=True, capture_output=True, timeout=10)
            self.assertEqual(p.returncode, 2)
            self.assertEqual(json.loads(p.stdout), {"status": "UNKNOWN", "checked": False,
                                                    "liveRuntime": "UNKNOWN", "reason": reason})


if __name__ == "__main__":
    unittest.main()
