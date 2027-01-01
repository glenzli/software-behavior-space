"""Local lexical and conditional-table controls for the Vox environment cut."""

import json
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from experiments.environment.vox import cut
from src.feedback.runtime import digest, sha
from src.feedback.solve import solve
from src.obligation.machine import validate_event
from src.obligation.product import evaluate


def request(source, actions, predicate, *, horizon=1):
    return {"format": "sbs.evaluate/1", "unit": "action", "environment": source["environment"],
            "initial": ["state_0"], "H": horizon, "actions": actions,
            "role": "qualified Vox reservation", "forbidden": predicate}


class VoxCutTest(unittest.TestCase):
    def test_fixed_manifest_has_redacted_source_and_separate_control(self):
        source, effects, grants, evidence = cut.build()
        receipt = evidence["sources"]
        self.assertEqual(source["sourceReceiptDigest"], digest(evidence))
        self.assertEqual(evidence, json.loads(json.dumps(evidence)))
        self.assertEqual(len(receipt["files"]), 4)
        self.assertEqual(len(receipt["anchors"]), 21)
        self.assertNotIn("needleTokens", json.dumps(receipt))
        self.assertNotIn('"/', json.dumps(receipt))
        self.assertTrue(all(not Path(pin["path"]).is_absolute() for pin in receipt["files"].values()))
        self.assertEqual({key for key, pin in receipt["files"].items() if pin["modified"]}, {"render", "store"})
        [control] = evidence["syntheticControls"]
        self.assertEqual(control["family"], "SYNTHETIC_CONTROL")
        self.assertNotIn(control["id"], evidence["auditActions"])
        self.assertEqual([action["id"] for action in source["actions"]], evidence["auditActions"])
        self.assertEqual({(row["stateId"], row["actionId"]) for row in source["rows"]}, effects.keys())
        self.assertEqual(grants, {})

    def test_branch_specific_samples_validation_locks_and_model_assumptions(self):
        source, effects, _, _ = cut.build()
        active = {row["actionId"]: row for row in source["rows"] if row["stateId"] == "state_0"}
        stale = active["wrong_initial_version"]["outcome"]
        self.assertIsNone(stale["entryCancelObserved"])
        self.assertIsNone(stale["postCancelObserved"])
        self.assertIsNone(stale["sampledCancel"])
        self.assertIsNone(active["execute_error"]["outcome"]["postCancelObserved"])
        self.assertIsNone(active["edit_before_publish"]["outcome"]["sourceMatch"])
        self.assertIsNone(active["clean"]["outcome"]["cancelBeforePublish"])
        invalid = active["validate_error_after_blob"]
        path = [entry["stage"] for entry in invalid["journal"]]
        self.assertLess(path.index("object-call-returned"), path.index("validate-segment"))
        self.assertLess(path.index("validate-segment"), path.index("failure-project-lock"))
        self.assertNotIn("publication-call", path)
        self.assertIn("failure-version-increment", path)
        self.assertEqual(invalid["outcome"]["terminalRun"], "failed")
        self.assertIs(invalid["outcome"]["blobMayPersist"], True)
        creation, fulfil, close = effects["state_0", "validate_error_after_blob"]
        self.assertEqual([creation["op"], fulfil["op"], close["op"]], ["create", "fulfil", "close"])
        self.assertEqual(creation["version"], fulfil["version"])
        self.assertEqual(creation["ticket"], fulfil["ticket"])
        self.assertEqual(path[creation["at"]], "reservation-write-returned")
        self.assertEqual(path[fulfil["at"]], "failure-write-returned")
        for event in (creation, fulfil, close):
            validate_event(event)

    def test_truncated_relation_preserves_confirmed_debt_without_guessing_terminal_write(self):
        source, effects, grants, evidence = cut.build()
        for row in source["rows"]:
            point = row["stateId"], row["actionId"]
            if row["stateId"] == "state_1":
                self.assertEqual(row["outcome"]["reason"], "OUTSIDE_ONE_COMMAND_CUT")
                self.assertIsNone(row["afterStateId"])
                self.assertEqual(effects[point], [])
            elif row["actionId"] in evidence["unknownActions"]:
                self.assertEqual(row["sourceOutcome"], "unknown")
                self.assertIsNone(row["outcome"]["terminalRun"])
                self.assertEqual([event["op"] for event in effects[point]], ["create"])
        _, report = evaluate(source, effects, {"format": "sbs.obligation/1", "property": "matched-close", "H": 1, "due": None}, grants)
        self.assertEqual(report["result"]["status"], "UNKNOWN")
        self.assertEqual(report["traces"]["unknown"][-1]["remaining"]["count"], 1)

    def test_audit_does_not_convert_opaque_cases_to_passes(self):
        source, _, _, evidence = cut.build()
        must_not = ["and", ["read", "outcome", "published"], ["read", "outcome", "stale"]]
        self.assertEqual(solve(source, request(source, evidence["knownActions"], must_not))["status"],
                         "PROVED_CONDITIONAL")
        self.assertEqual(solve(source, request(source, evidence["auditActions"], must_not))["status"], "UNKNOWN")
        past_cut = solve(source, request(source, ["clean"], must_not, horizon=2))
        self.assertEqual((past_cut["status"], past_cut["safeThrough"]), ("UNKNOWN", 1))
        self.assertEqual(past_cut["rankCheck"]["witnesses"]["unknown"]["reason"], "OUTSIDE_ONE_COMMAND_CUT")

    def test_manifest_head_and_token_drift_fail_closed(self):
        manifest = Mock()
        manifest.read_bytes.return_value = cut._MANIFEST.read_bytes() + b"\n"
        with (patch.object(cut, "_MANIFEST", manifest), self.assertRaisesRegex(ValueError, "VOX_MANIFEST_DIGEST")):
            cut.build()
        with (patch.object(cut, "_git", return_value=b"different-head"), patch.object(cut, "_worktree") as worktree,
              self.assertRaisesRegex(ValueError, "VOX_HEAD_DRIFT")):
            cut.build(live=True)
        worktree.assert_not_called()
        data = b'f("["); /* outer /* nested */ end */\n'
        cut._balanced(cut._tokens(data))
        stamp = {"file": "fixture", "lines": [1, 1], "byteRange": [0, len(data)], "sha": sha(data),
                 "tokenCount": len(cut._tokens(data)), "tokenSHA": "0" * 64}
        with self.assertRaisesRegex(ValueError, "VOX_SOURCE_TOKEN_DRIFT"):
            cut._check_span({"fixture": data}, stamp)
