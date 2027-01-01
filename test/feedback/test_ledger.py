"""Rebuild exported evidence identities and active sets without the evaluator's ledger."""
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
import unittest

from experiments.feedback.fixture import original


ROOT = Path(__file__).resolve().parents[2]
CASES = ROOT / "experiments/feedback"


def digest(value):
    return sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def run_case(request, *args):
    command = [sys.executable, "-I", "-S", "-B", "scripts/evaluate.py",
               "--source", "-", "--request", CASES / request, "--budget", "2", *args]
    completed = subprocess.run(command, input=original(), cwd=ROOT, capture_output=True, check=True, timeout=15)
    return json.loads(completed.stdout)


class SupportTest(unittest.TestCase):
    def test_reconstruct_closures_and_check_horizon_only_change(self):
        first = "example-return-identity.json"
        old = run_case(first)
        doc = run_case("example-return-identity-h2.json", "--before-request", CASES / first)
        self.assertEqual(doc["transition"]["beforeDigest"], old["seal"])
        self.assertEqual(doc["work"]["baseInterpreted"], 0)
        self.assertEqual(doc["work"]["acquired"], 1)
        self.assertEqual(doc["work"]["reusedProbes"], 1)
        self.assertEqual(doc["stages"][1]["semanticRef"], old["semanticRef"])
        self.assertEqual(doc["stages"][1]["graphDigest"], old["stages"][-1]["graphDigest"])
        self.assertNotEqual(doc["stages"][1]["proofRef"], old["proofRef"])
        self.assertIn(old["proofRef"], doc["transition"]["retired"])
        self.assertIn(old["probes"][0]["evidenceRef"], doc["transition"]["retained"])
        self.assertEqual([len(s["frontier"]) for s in doc["stages"]], [2, 1, 0])
        self.assertEqual([s["safeThrough"] for s in doc["stages"]], [0, 1, 2])
        self.assertEqual(doc["seal"], digest({k: v for k, v in doc.items() if k != "seal"}))

        expected = {}

        def check(ref, kind, payload, requires=()):
            self.assertEqual(ref, digest(payload), kind)
            item = {"kind": kind, "requires": sorted(set(requires))}
            self.assertEqual(expected.setdefault(ref, item), item)

        src, req = doc["sourceRef"], doc["requirementRef"]
        check(src, "SOURCE", doc["source"])
        check(req, "OBLIGATION", doc["requirement"])
        self.assertEqual(digest(doc["ir"]), doc["source"]["irDigest"])
        active = set()
        for i, stage in enumerate(doc["stages"]):
            if i:
                event = doc["probes"][i - 1]
                self.assertEqual(event["selectedBy"], doc["stages"][i - 1]["proofRef"])
                payload = {k: event[k] for k in ("sourceRef", "before", "action", "missing",
                                                 "prefixDigest", "evidence", "stepDigest")}
                check(event["evidenceRef"], "PROBE", payload, [src])
            sem = stage["semanticRef"]
            relation = doc["relations"][sem]
            states = {s["id"]: s["values"] for s in relation["states"]}
            actions = {a["id"]: a for a in relation["actions"]}
            refs = relation["rows"]
            rows = [doc["rows"][ref] for ref in refs]
            self.assertEqual(len(set(refs)), len(states) * len(actions))
            for ref, row in zip(refs, rows):
                before, action = states[row["stateId"]], actions[row["actionId"]]
                evidence = row["evidenceRef"]
                check(ref, "STEP", {"source": src, "before": before, "action": action, "row": row},
                      [src, evidence] if evidence else [src])
            check(sem, "STEP_RELATION", {**relation, "rows": rows}, [src, *refs])
            monitor = stage["monitorRef"]
            check(monitor, "MONITOR", {"relation": sem, "requirement": req, "graph": stage["graphDigest"],
                                       "checker": doc["checker"]}, [sem, req])
            metadata = {"semanticRef", "monitorRef", "proofRef", "states", "rows", "unknownRows"}
            result = {k: v for k, v in stage.items() if k not in metadata}
            proof = stage["proofRef"]
            check(proof, "PROOF", {"monitor": monitor, "result": result}, [monitor])
            now = {proof, monitor, req, sem, src, *refs, *(p["evidenceRef"] for p in doc["probes"][:i])}
            self.assertTrue(all(set(expected[ref]["requires"]) <= now for ref in now))
            if i:
                self.assertEqual(doc["retirements"][i-1], {
                    "retired": sorted(active - now), "retained": sorted(active & now), "added": sorted(now - active)})
            active = now
        self.assertEqual(doc["nodes"], expected)
        self.assertEqual(doc["active"], sorted(active))
