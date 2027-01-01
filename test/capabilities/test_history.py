"""Notification experiment checks over synthetic examples and admitted policy archives."""

from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest


ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from src.capabilities.history import analyze
from src.enforcement.storybook import _notices, views
from src.feedback.runtime import digest


def fixture():
    alphabet = ["left", "right", "step", "probe"]
    destinations = {"state_0": {"left": "state_left", "right": "state_delay"}, "state_left": {"probe": "state_left"},
                    "state_delay": {"step": "state_right"}, "state_right": {"probe": "state_right"}}
    rows = {sid: {a: {"kind": "pass", "to": selected[a]} if a in selected else {"kind": "unknown", "reason": "other-command"}
                  for a in alphabet} for sid, selected in destinations.items()}
    model = {"H": "all", "initial": "state_0", "actions": alphabet, "rows": rows, "required": {sid: [] for sid in rows}}
    rights = {sid: {a: "gate" if a in selected else "absent" for a in alphabet} for sid, selected in destinations.items()}
    reached = {"state_0": {"prefix": [], "allow": ["left", "right"]},
               "state_left": {"prefix": ["left"], "allow": ["probe"]},
               "state_delay": {"prefix": ["right"], "allow": ["step"]},
               "state_right": {"prefix": ["right", "step"], "allow": []}}
    sensor = {"state_0": "root", "state_delay": "intermediate", "state_left": "proposal", "state_right": "proposal"}

    def channel(on_left=None, on_right=None, on_step=None):
        return {"state_0": {"left": on_left, "right": on_right}, "state_left": {"probe": None},
                "state_delay": {"step": on_step}}

    return model, rights, reached, sensor, channel


def archived(relative, seal):
    data = json.loads((ROOT / relative).read_bytes())
    if data["seal"] != seal or digest({key: value for key, value in data.items() if key != "seal"}) != seal:
        raise ValueError("unexpected policy archive identity")
    return data


def subset(result, *names):
    return next(row for row in result["subsets"] if row["channels"] == list(names))


class NotificationSelectionTest(unittest.TestCase):
    def test_simultaneity_and_all_inclusion_minimal_subsets(self):
        model, rights, reached, sensor, channel = fixture()
        channels = {"x": channel("pulse", "pulse"), "y": channel("pulse", on_step="pulse"),
                    "program": channel("left-path", "right-path")}
        # Both histories emit x and y. The left emits them in one step; the right emits separately.
        result = analyze(model, rights, reached, sensor, channels)
        self.assertEqual(result["tested"], 8)
        self.assertEqual(result["minimal"], [["program"], ["x", "y"]])
        self.assertEqual(subset(result, "x", "y")["verdict"], "EXACT")
        for name in ("x", "y"):
            checked = subset(result, name)
            self.assertEqual(checked["verdict"], "CONFLICT")
            witness = checked["witness"]
            self.assertEqual(witness["notices"], [{name: "pulse"}])
            self.assertEqual(witness["proposal"], "probe")
            self.assertEqual({witness["leftAllow"], witness["rightAllow"]}, {False, True})

    def test_equal_payloads_on_different_channels_are_different_notifications(self):
        model, rights, reached, sensor, channel = fixture()
        result = analyze(model, rights, reached, sensor, {"x": channel("pulse"), "y": channel(on_right="pulse")})
        self.assertEqual(result["minimal"], [["x"], ["y"]])
        self.assertEqual(subset(result, "x", "y")["verdict"], "EXACT")
        conflict = subset(result)["witness"]
        self.assertEqual(conflict["notices"], [])
        self.assertNotEqual(len(conflict["left"]), len(conflict["right"]))

    def test_incomplete_notification_and_unqualified_reachability_fail_closed(self):
        model, rights, reached, sensor, channel = fixture()
        missing = channel()
        del missing["state_delay"]["step"]
        with self.assertRaisesRegex(ValueError, "INCOMPLETE_CHANNEL_SAMPLE"):
            analyze(model, rights, reached, sensor, {"open": missing})
        with self.assertRaisesRegex(ValueError, "NOTICE_SUBSET_LIMIT"):
            analyze(model, rights, reached, sensor, {f"c{i}": channel() for i in range(7)})
        changed = deepcopy(model)
        changed["rows"]["state_delay"]["step"] = {"kind": "unknown", "reason": "unqualified"}
        with self.assertRaisesRegex(ValueError, "HISTORY_UNQUALIFIED_EDGE"):
            analyze(changed, rights, reached, sensor, {})
        pruned = deepcopy(reached)
        del pruned["state_right"]
        pruned["state_delay"]["allow"] = []
        self.assertEqual(analyze(changed, rights, pruned, sensor, {})["minimal"], [[]])

    def test_phase31_before_accept_and_phase30_full_information_driver(self):
        predecessor = archived("experiments/environment/receipts/storybook-service.json",
                               "0ef893a6e34de5a121780c4bf2d76a248e85e596a03aa7234bc34f6aacec8a0f")
        guard = archived("experiments/enforcement/receipts/proof.json",
                         "011c153a11c31398874cd7f702db8dac84b50410e7654e279d0809b00f84a417")
        self.assertEqual(guard["prior"], predecessor["seal"])
        model, product = predecessor["arena"], predecessor["product"]
        manual = guard["boundaries"]["beforeAccept"]
        reached = manual["implementation"]["offeredFrom"]
        readings = views(product)
        writes = _notices(product, "writes")
        self.assertEqual(len(reached), 3)
        guarded = analyze(model, manual["rights"], reached, readings["busy"], {"writes": writes})
        self.assertEqual(guarded["minimal"], [[]])
        without_sensor = analyze(model, manual["rights"], reached, readings["constant"], {"writes": writes})
        self.assertEqual(without_sensor["minimal"], [["writes"]])
        self.assertEqual(subset(without_sensor)["witness"]["notices"], [])

        direct = predecessor["schedule"]["offeredFrom"]
        rights = {sid: dict.fromkeys(model["actions"], "gate") for sid in model["rows"]}
        self.assertEqual(len(direct), 9)
        driver = analyze(model, rights, direct, readings["holders"], {"writes": writes, "commands": _notices(product, "all")})
        self.assertEqual(driver["minimal"], [["commands"]])
        witness = subset(driver, "writes")["witness"]
        self.assertEqual(witness["notices"], [{"writes": "add:A"}])
        self.assertEqual({tuple(witness["left"]), tuple(witness["right"])}, {("start-A",), ("start-A", "start-A")})


if __name__ == "__main__":
    unittest.main()
