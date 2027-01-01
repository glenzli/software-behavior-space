"""Check memory sizes with an independent enumeration of deterministic update functions."""
from copy import deepcopy
from itertools import product
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from scripts.evaluate import documents
from src.capabilities import memory, sensors, storybook


def binary_updates(model, reached, observation, labels):
    # No cliques, covers, pair reachability or assumption of a register naming.
    alphabet = sorted({label for record in labels.values() for label in record.values()})
    code = {a: i for i, a in enumerate(alphabet)}
    moves = {s: [(code[labels[s][a]], model["rows"][s][a]["to"]) for a in r["allow"]]
             for s, r in reached.items()}
    accepted = 0
    width = len(code)
    for update in product((0, 1), repeat=width * 2):
        # Initial register can always be renamed zero. Try every possible
        # update and infer partial output tables from all visited pairs.
        emitted, queue = {}, [(model["initial"], 0)]
        for s, bit in queue:
            token = (observation[s], bit)
            offer = reached[s]["allow"]
            if emitted.setdefault(token, offer) != offer:
                break
            for event, t in moves[s]:
                step = (t, update[event + width * bit])
                if step not in queue:
                    queue.append(step)
        else:
            accepted += 1
    return 2 ** (2 * width), accepted


class RegisterStudy(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        source = documents(ROOT / "experiments/environment/receipts/storybook-service.json", 8_388_608)
        front = documents(ROOT / "experiments/enforcement/receipts/proof.json", 2_097_152)
        cls.values, cuts = storybook.derive(source, front)
        cls.driver = cuts["driver"]
        streams = {k: storybook.channels(c, cls.values) for k, c in cuts.items()}
        cls.report = storybook.register_study(cuts, cls.values, streams)
        cls.actions = {s: {a: a for a in r["allow"]} for s, r in cls.driver[2].items()}
        cls.writes = {s: {a: streams["driver"]["write"][s][a] or "stutter" for a in row}
                      for s, row in cls.actions.items()}

    def test_binary_register_oracle(self):
        model, _, reached = self.driver
        for names in (["count"], ["hasA", "hasB"]):
            for events, tested, exists in ((self.actions, 4096, False),
                                           (self.writes, 1024, names == ["hasA", "hasB"])):
                n, yes = binary_updates(model, reached, sensors.read(self.values, names), events)
                self.assertEqual(n, tested)
                self.assertEqual(yes > 0, exists)

    def test_minima_are_proved_for_different_inputs(self):
        for what, expected in (("driver/none/command", 7), ("driver/count/command", 3),
                               ("driver/count/change", 4), ("driver/hasA+hasB/command", 3),
                               ("driver/hasA+hasB/change", 2), ("caller/none/tick", 2), ("caller/busy/tick", 1)):
            answer = self.report[what]
            self.assertEqual((answer["status"], answer["lower"], answer["upper"]), ("MINIMUM", expected, expected))
        extra = self.report["driver/hasA+hasB/command"]
        self.assertEqual(extra["excludedSizes"], [{"size": 2, "checked": 7381}])

    def test_exhausting_a_budget_does_not_prove_minimality(self):
        sensor = sensors.read(self.values, ["hasA", "hasB"])
        short = memory.analyze(*self.driver, sensor, self.actions, budget=100)
        self.assertEqual((short["status"], short["lower"], short["upper"]), ("BOUNDS", 2, 3))
        machine = deepcopy(short["machine"])
        machine["register"][machine["initial"]]["allow"] = []
        with self.assertRaisesRegex(ValueError, "REGISTER_OFFER"):
            memory.replay(*self.driver, sensor, self.actions, machine)

    def test_equal_history_conflict_and_no_invented_ticks(self):
        labels = {s: {a: None if msg == "stutter" else msg for a, msg in r.items()} for s, r in self.writes.items()}
        result = memory.analyze(*self.driver, sensors.read(self.values, ["hasA", "hasB"]), labels)
        self.assertEqual(result["status"], "IMPOSSIBLE")
        self.assertEqual(result["conflict"]["proposal"], "start-A")
        exact = sensors.read(self.values, ["count", "urgentA", "urgentB"])
        self.assertEqual(memory.analyze(*self.driver, exact, labels)["upper"], 1)


if __name__ == "__main__":
    unittest.main()
