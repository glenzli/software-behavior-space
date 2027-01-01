from copy import deepcopy
import unittest

from check import track_report


def bundle(track, examples):
    revision = "f" * 40
    definitions, selective, cold = [], [], []
    for label, data in examples.items():
        common = {"id": label, "input": {"fixture": label}}
        outcome = {"facts": data, "events": []}
        definitions.append({**common, "predicted": outcome})
        selective.append({**common, "predicted": deepcopy(outcome), "observed": None, "status": "unmeasured"})
        cold.append({**common, "observed": deepcopy(outcome)})
    return {"plan": {"seal": "plan", "track": track, "versions": [
                {"revision": revision, "cases": definitions, "sources": []}]},
            "run": {"seal": "selective", "plan": "plan", "stages": [{"revision": revision, "rows": selective}]},
            "audit": {"seal": "cold", "plan": "plan", "run": "selective", "stages": [{"revision": revision, "rows": cold}]}}


def history():
    facts = {"push": "throw", "beforeCanRedo": True, "cursorAfterPush": 1, "noticeCount": 1}
    return bundle("history", {
        "lost": {**facts, "canRedoAfterPush": False, "lengthAfterPush": 2, "redoValue": "none"},
        "preserved": {**facts, "canRedoAfterPush": True, "lengthAfterPush": 3, "redoValue": "future"},
    })


def writer():
    facts = {"reply": "actor-unavailable", "received": True, "acknowledged": False}
    return bundle("writer", {
        "aborted": {**facts, "head": "old", "targetCommits": 0},
        "committed": {**facts, "head": "target", "targetCommits": 1},
        "rival": {**facts, "head": "rival", "targetCommits": 0},
    })


def queries(track, saved):
    return {name: entry["result"] for name, entry in track_report(track, saved)["revisions"][0]["queries"].items()}


class CheckTest(unittest.TestCase):
    def test_history_uses_future_as_answer_only(self):
        checked = queries("history", history())
        self.assertEqual(checked["cursor-and-notice"]["status"], "ADMITTED_OBSERVATIONS_INSUFFICIENT")
        self.assertEqual(checked["all"]["independent_small_subset_oracle"]["ties"],
                         [["canRedoAfterPush"], ["lengthAfterPush"]])

    def test_writer_receipt_does_not_establish_durable_write(self):
        checked = queries("writer", writer())
        self.assertEqual(checked["receipt-only"]["status"], "ADMITTED_OBSERVATIONS_INSUFFICIENT")
        self.assertEqual(checked["with-head"]["independent_small_subset_oracle"]["ties"], [["head"]])
        self.assertEqual(checked["all"]["independent_small_subset_oracle"]["ties"], [["head"], ["targetCommits"]])
        # A subsequent overwrite can conceal a prior write from the current head.
        saved = writer()
        for phase, stage_key, outcome_key in (("plan", "versions", "predicted"), ("run", "stages", "predicted"),
                                               ("audit", "stages", "observed")):
            prefix = "cases" if phase == "plan" else "rows"
            saved[phase][stage_key][0][prefix][1][outcome_key]["facts"]["head"] = "rival"
        checked = queries("writer", saved)
        self.assertEqual(checked["with-head"]["status"], "ADMITTED_OBSERVATIONS_INSUFFICIENT")
        self.assertEqual(checked["all"]["independent_small_subset_oracle"]["ties"], [["targetCommits"]])

    def test_missing_cold_row_rejected(self):
        saved = history()
        saved["audit"]["stages"][0]["rows"].pop()
        with self.assertRaisesRegex(ValueError, "cold IDs differ"):
            queries("history", saved)

    def test_duplicate_cold_row_rejected(self):
        saved = history()
        rows = saved["audit"]["stages"][0]["rows"]
        rows.append(deepcopy(rows[0]))
        with self.assertRaisesRegex(ValueError, "duplicate key"):
            queries("history", saved)

    def test_different_cold_event_rejected_even_if_query_facts_match(self):
        saved = history()
        saved["audit"]["stages"][0]["rows"][0]["observed"]["events"].append("extra")
        with self.assertRaisesRegex(ValueError, "lacks matching prediction and cold observation"):
            queries("history", saved)

    def test_inapplicable_cut_rejected(self):
        saved = history()
        for stage, outcome in ((saved["plan"]["versions"][0]["cases"], "predicted"),
                               (saved["run"]["stages"][0]["rows"], "predicted"),
                               (saved["audit"]["stages"][0]["rows"], "observed")):
            for row in stage:
                row[outcome]["facts"]["beforeCanRedo"] = False
        with self.assertRaisesRegex(ValueError, "cut must contain both outcomes"):
            queries("history", saved)


if __name__ == "__main__":
    unittest.main()
