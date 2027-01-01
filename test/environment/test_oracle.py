"""Small independent language oracle for full and coarse environment policies."""

from itertools import combinations, product
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))


STATES = ("state_0", "state_1")
ACTIONS = ("a", "b")
REQUIREMENTS = (
    ((), ()),
    (("a",), ("a",)),
    (("b",), ("a", "b")),
)


def arena(table, required):
    rows = {}
    for i, sid in enumerate(STATES):
        edges = table[i * len(ACTIONS):(i + 1) * len(ACTIONS)]
        rows[sid] = {
            aid: {"kind": "bad", "reason": "fixture rejects"} if target is None
            else {"kind": "pass", "to": target}
            for aid, target in zip(ACTIONS, edges)
        }
    return {
        "initial": STATES[0], "H": "all", "actions": list(ACTIONS), "rows": rows,
        "required": {sid: list(req) for sid, req in zip(STATES, required)},
    }


def admitted_states(model, observations, policy):
    """Reject if any enabled path reaches a blocked, mandatory-missing or bad state."""
    pending = [model["initial"]]
    visited = set()
    while pending:
        sid = pending.pop()
        if sid in visited:
            continue
        visited.add(sid)
        enabled = policy[observations[sid]]
        if not enabled or any(aid not in enabled for aid in model["required"][sid]):
            return None
        for aid in enabled:
            edge = model["rows"][sid][aid]
            if edge["kind"] != "pass":
                return None
            pending.append(edge["to"])
    return visited


def short_words(model, observations, policy):
    # Shortest distinguishing words have no repeated state before the final
    # action. Both deterministic policies reach the same state on a common word.
    frontier = [(model["initial"], ())]
    words = {()}
    for _ in model["rows"]:
        frontier = [
            (model["rows"][sid][aid]["to"], prefix + (aid,))
            for sid, prefix in frontier for aid in policy[observations[sid]]
        ]
        words.update(prefix for _, prefix in frontier)
    return frozenset(words)


def mask_id(enabled):
    return tuple((label, tuple(actions)) for label, actions in sorted(enabled.items()))


def oracle(model, observations):
    """Enumerate static masks, normalize reachable observations, and maximize languages."""
    names = sorted(set(observations.values()))
    actions = model["actions"]
    subsets = [choices for size in range(len(actions) + 1) for choices in combinations(actions, size)]
    valid = {}
    for choices in product(subsets, repeat=len(names)):
        policy = dict(zip(names, choices))
        reached = admitted_states(model, observations, policy)
        if reached is None:
            continue
        used = {observations[sid] for sid in reached}
        normalized = mask_id({name: policy[name] for name in used})
        valid[normalized] = short_words(model, observations, policy)
    return {
        policy for policy, language in valid.items()
        if not any(language < other for other in valid.values())
    }


class EnvironmentOracleTest(unittest.TestCase):
    def assert_matches_oracle(self, model, observations, expected):
        from src.environment.coarse import enumerate_masks

        result = enumerate_masks(model, observations)
        self.assertEqual(result["status"], "SAT" if expected else "UNSAT")
        actual = [mask_id(item["enabled"]) for item in result["maximal"]]
        self.assertEqual(len(actual), len(set(actual)), "duplicate reachable policy")
        self.assertEqual(set(actual), expected)
        return actual

    def test_complete_observation_agrees_with_the_full_information_continuations(self):
        from src.environment.game import solve

        observations = {sid: sid for sid in STATES}
        for table, required in product(product((*STATES, None), repeat=4), REQUIREMENTS):
            with self.subTest(table=table, required=required):
                model = arena(table, required)
                expected = oracle(model, observations)
                result = solve(model)
                self.assertEqual(result["status"], "SAT" if expected else "UNSAT")
                self.assertEqual(result["lower"], result["upper"])
                if expected:
                    self.assertEqual(len(expected), 1)
                    layer = result["lower"]["layers"][-1]
                    reached = admitted_states(model, observations, {sid: layer.get(sid, []) for sid in STATES})
                    self.assertIsNotNone(reached)
                    self.assertEqual(expected, {mask_id({sid: layer[sid] for sid in reached})})
                self.assert_matches_oracle(model, observations, expected)

    def test_all_maximal_shared_observation_masks_with_common_required_actions(self):
        observations = dict.fromkeys(STATES, "shared")
        for table, required in product(product((*STATES, None), repeat=4), REQUIREMENTS[:2]):
            with self.subTest(table=table, required=required):
                model = arena(table, required)
                self.assert_matches_oracle(model, observations, oracle(model, observations))

    def test_incomparable_languages_and_unreachable_mask_components(self):
        shared = dict.fromkeys(STATES, "shared")
        forks = arena(("state_0", "state_1", None, "state_1"), REQUIREMENTS[0])
        expected = {(("shared", ("a",)),), (("shared", ("b",)),)}
        self.assertEqual(oracle(forks, shared), expected)
        self.assert_matches_oracle(forks, shared, expected)

        full = {sid: sid for sid in STATES}
        unreachable = arena(("state_0", None, "state_1", "state_1"), REQUIREMENTS[0])
        expected = {(("state_0", ("a",)),)}
        self.assertEqual(oracle(unreachable, full), expected)
        self.assert_matches_oracle(unreachable, full, expected)

        blocked = arena((None, None, "state_1", "state_1"), REQUIREMENTS[0])
        self.assertEqual(oracle(blocked, shared), set())
        self.assert_matches_oracle(blocked, shared, set())


if __name__ == "__main__":
    unittest.main()
