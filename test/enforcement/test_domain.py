"""Compare word counts to direct enumeration and the fixed Stage 29 deadline archive."""

from copy import deepcopy
from itertools import product as words
import json
from pathlib import Path
import sys
import unittest


ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from src.enforcement.domain import census
from src.environment.game import arena
from src.feedback.runtime import digest, sha
from src.obligation.bridge import stages
from src.obligation.product import evaluate


TERMINALS = ("bad", "unknown", "blocked")


def model(actions, rows):
    return {"H": "all", "initial": "state_0", "actions": actions, "rows": rows,
            "required": {sid: list(actions) if sid == "state_0" else [] for sid in rows}}


def pass_to(sid):
    return {"kind": "pass", "to": sid}


def enumerate_words(arena, H, masks, *, support=None):
    """No merging or multiplicity recurrence. Inspect each complete word once."""
    alphabet = arena["actions"]
    positions = {aid: i for i, aid in enumerate(alphabet)}
    terminals = TERMINALS if support is None else (*TERMINALS, "unavailable")
    counts = dict.fromkeys(("safe", *terminals), 0)
    depths = {kind: [0] * H for kind in terminals}
    examples = dict.fromkeys(terminals)
    for word in words(alphabet, repeat=H):
        sid = arena["initial"]
        for i, aid in enumerate(word):
            if support is not None and aid not in support[sid]:
                terminal, reason = "unavailable", "OUTSIDE_PHYSICAL_SUPPORT"
            elif masks is not None and aid not in masks[sid]:
                terminal, reason = "blocked", "MASK_REJECTED"
            else:
                edge = arena["rows"][sid][aid]
                if edge["kind"] == "pass":
                    sid = edge["to"]
                    continue
                terminal, reason = edge["kind"], edge["reason"]
            counts[terminal] += 1
            depths[terminal][i] += 1
            prefix = list(word[:i + 1])
            prior = examples[terminal]
            if prior is None or (i + 1, [positions[a] for a in prefix]) < (prior["depth"], [positions[a] for a in prior["prefix"]]):
                examples[terminal] = {"depth": i + 1, "prefix": prefix, "word": list(word), "stateId": sid,
                                      "actionId": aid, "reason": reason}
            break
        else:
            counts["safe"] += 1
    return {"H": H, "total": sum(counts.values()), **counts, "firstAtDepth": depths, "first": examples}


class FixedActionDomainTest(unittest.TestCase):
    def setUp(self):
        self.graph = model(["z", "a", "g", "b"], {
            "state_0": {"z": pass_to("state_1"), "a": pass_to("state_2"), "g": {"kind": "unknown", "reason": "open-root"},
                        "b": {"kind": "bad", "reason": "bad-root"}},
            "state_1": {"z": pass_to("state_2"), "a": pass_to("state_1"), "g": {"kind": "bad", "reason": "bad-middle"},
                        "b": {"kind": "unknown", "reason": "open-middle"}},
            "state_2": {"z": pass_to("state_1"), "a": pass_to("state_2"), "g": pass_to("state_3"), "b": pass_to("state_0")},
            "state_3": {aid: pass_to("state_3") for aid in ("z", "a", "g", "b")},
        })

    def test_all_counts_depths_and_witnesses_equal_the_word_oracle(self):
        masks = {"state_0": ["a", "z", "b"], "state_1": ["a", "g", "b"], "state_2": ["z", "a", "b"]}
        for H in range(5):
            for control in (None, masks):
                with self.subTest(H=H, controlled=control is not None):
                    self.assertEqual(census(self.graph, H, control), enumerate_words(self.graph, H, control))
        readout = census(self.graph, 4, masks)
        # The denied g would otherwise be an unknown edge. Its suffix is not run.
        self.assertEqual(readout["first"]["blocked"], {"depth": 1, "prefix": ["g"], "word": ["g", "z", "z", "z"],
                                                       "stateId": "state_0", "actionId": "g", "reason": "MASK_REJECTED"})
        self.assertEqual(readout["firstAtDepth"]["blocked"][0], 4 ** 3)

    def test_coverage_has_to_follow_actual_live_prefixes_only(self):
        self.assertEqual(census(self.graph, 0, {})["safe"], 1)
        self.assertEqual(census(self.graph, 1, {"state_0": ["z"]})["safe"], 1)
        with self.assertRaisesRegex(ValueError, "UNQUALIFIED_REACHABLE_MASK"):
            census(self.graph, 2, {"state_0": ["z"]})
        stopped = census(self.graph, 4, {"state_0": []})
        self.assertEqual((stopped["blocked"], stopped["safe"], stopped["bad"], stopped["unknown"]), (256, 0, 0, 0))
        self.assertEqual(stopped["firstAtDepth"]["blocked"], [256, 0, 0, 0])

    def test_physical_support_precedes_guard_and_terminal_transition(self):
        physical = {"state_0": ["z", "b"], "state_1": ["a", "b"]}
        guard = {"state_0": ["z", "b"], "state_1": ["a", "g"]}
        for masks, expected in ((None, (1, 16, 5, 0, 42)), (guard, (1, 16, 0, 5, 42))):
            got = census(self.graph, 3, masks, support=physical)
            self.assertEqual(got, enumerate_words(self.graph, 3, masks, support=physical))
            self.assertEqual(tuple(got[key] for key in ("safe", "bad", "unknown", "blocked", "unavailable")), expected)
            self.assertEqual(got["firstAtDepth"]["unavailable"], [32, 8, 2])
            self.assertEqual(got["first"]["unavailable"], {
                "depth": 1, "prefix": ["a"], "word": ["a", "z", "z"], "stateId": "state_0",
                "actionId": "a", "reason": "OUTSIDE_PHYSICAL_SUPPORT",
            })
        self.assertEqual(census(self.graph, 3, guard), census(self.graph, 3, guard, support=None))
        self.assertNotIn("unavailable", census(self.graph, 0, support=None))

    def test_support_needs_only_visited_states_and_empty_support_never_invokes_guard(self):
        stopped = census(self.graph, 3, {}, support={"state_0": []})
        self.assertEqual((stopped["unavailable"], stopped["blocked"], stopped["unknown"]), (64, 0, 0))
        self.assertEqual(stopped["firstAtDepth"]["unavailable"], [64, 0, 0])
        self.assertEqual(census(self.graph, 1, {"state_0": ["z"]}, support={"state_0": ["z"]})["safe"], 1)
        with self.assertRaisesRegex(ValueError, "UNQUALIFIED_REACHABLE_SUPPORT"):
            census(self.graph, 2, {"state_0": ["z"]}, support={"state_0": ["z"]})
        with self.assertRaisesRegex(ValueError, "UNQUALIFIED_REACHABLE_MASK"):
            census(self.graph, 1, {}, support={"state_0": ["b"]})
        for physical in ({"not-a-state": []}, {"state_0": "z"}, {"state_0": ["z", "z"]}, {"state_0": ["missing"]}):
            with self.assertRaisesRegex(ValueError, "CENSUS_SUPPORT"):
                census(self.graph, 0, support=physical)

    def test_horizon_one_hundred_has_exact_integer_suffix_weights(self):
        one = model(["keep", "wait", "deny"], {"state_0": {key: pass_to("state_0") for key in ("keep", "wait", "deny")}})
        stats = census(one, 100, {"state_0": ["keep", "wait"]})
        self.assertEqual((stats["total"], stats["safe"], stats["blocked"]), (3 ** 100, 2 ** 100, 3 ** 100 - 2 ** 100))
        self.assertEqual(stats["firstAtDepth"]["blocked"], [2 ** i * 3 ** (99 - i) for i in range(100)])

    def test_invalid_horizons_edges_and_masks_fail_closed(self):
        for H in (-1, 101, True, "all"):
            with self.assertRaisesRegex(ValueError, "INVALID_CENSUS_HORIZON"):
                census(self.graph, H)
        for mapping in ({"not-a-state": []}, {"state_0": ["not-an-action"]}, {"state_0": ["z", "z"]}, {"state_0": ("z",)}):
            with self.assertRaises(ValueError):
                census(self.graph, 0, mapping)
        missing = deepcopy(self.graph)
        del missing["rows"]["state_3"]["a"]
        with self.assertRaisesRegex(ValueError, "non-total action table"):
            census(missing, 1)
        target = deepcopy(self.graph)
        target["rows"]["state_0"]["z"]["to"] = "missing"
        with self.assertRaisesRegex(ValueError, "invalid pass target"):
            census(target, 0)

    def test_storybook_deadline_all_five_archived_stages(self):
        receipts = ROOT / "experiments/obligation/receipts"
        source = (receipts / "storybook-source.json").read_bytes()
        proof = (receipts / "storybook-deadline.json").read_bytes()
        self.assertEqual(sha(source), "3c451e4d3d7da4a7c8e280f0b242aa80e7469dfa8fdb8dfc1e5056ab4e059cdc")
        self.assertEqual(sha(proof), "506aaef003a800cb11b57f17ff0354a668715d4d994d469bb64ee08068b4b1e5")
        source, proof = json.loads(source), json.loads(proof)
        H = 4
        snapshots = []
        for index, (relation, effects) in enumerate(stages("storybook", source)):
            lifted, _ = evaluate(relation, effects, {**proof["request"], "H": H})
            self.assertEqual(digest(lifted), proof["stages"][index]["relation"])
            graph = arena(lifted, H, [])
            stats = census(graph, H)
            self.assertEqual(stats, enumerate_words(graph, H, None))
            self.assertEqual((stats["total"], stats["blocked"]), (1296, 0))
            snapshots.append(tuple(stats[label] for label in ("safe", "bad", "unknown")))
        self.assertEqual(snapshots, [(730, 308, 258), (838, 308, 150), (948, 308, 40), (954, 322, 20), (960, 336, 0)])
        self.assertEqual(lifted, proof["finalProduct"])


if __name__ == "__main__":
    unittest.main()
