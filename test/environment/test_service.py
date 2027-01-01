"""Full, clock-free and incomplete scheduling evidence on the same demand."""
from copy import deepcopy
from itertools import product
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from scripts.evaluate import documents
from src.environment import certificate, coarse, contract, game, policy
from src.feedback.relation import Relation
from src.obligation import product as monitor
from src.obligation.residence import analyze


def request(name):
    return documents(ROOT / "experiments/environment" / (name + ".json"))


class ServiceTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.full = certificate.issue("storybook", request("service"))

    def test_exhaustive_length_three(self):
        model = self.full["arena"]
        offers = self.full["schedule"]["offeredFrom"]
        good = 0
        for word in product(model["actions"], repeat=3):
            sid = model["initial"]
            for aid in word:
                edge = model["rows"][sid][aid]
                self.assertEqual(edge["kind"] == "pass", aid in offers[sid]["allow"])
                if edge["kind"] == "bad":
                    break
                sid = edge["to"]
            else:
                good += 1
        self.assertEqual(good, 184)
        schedule = self.full["schedule"]
        self.assertEqual((schedule["states"], schedule["allowed"], schedule["wordCounts"]["3"]), (9, 30, "184"))
        self.assertEqual(schedule["holders"]["status"], "DISTINGUISHED")
        self.assertEqual(schedule["holdersAndAge"], {"status": "EXACT", "classes": 7})
        self.assertEqual(len(schedule["minimal"]["classes"]), 7)
        self.assertEqual(sorted(len(w["suffix"]) for w in schedule["minimal"]["witnesses"]), [1]*16 + [2]*5)

    def test_wait_windows_are_qualified_against_full_masks(self):
        w1, w2, w3, free = self.full["windows"]
        self.assertEqual(w1["wordCounts"]["3"], "136")
        self.assertFalse(w1["matchesLower"])
        self.assertTrue(w2["matchesLower"])
        for bad in [w3, free]:
            self.assertEqual(bad["status"], "COUNTEREXAMPLE")
            self.assertEqual(bad["word"], ["start-A"] * 3)

    def test_uncontrollable_input_prevents_extension_past_two(self):
        for h, status in [(1, "SAT"), (2, "SAT"), (3, "UNSAT"), ("all", "UNSAT")]:
            req = dict(request("mandatory"), H=h, windows=[])
            proof = certificate.issue("storybook", req)
            self.assertEqual(proof["solution"]["status"], status)
            if status == "UNSAT":
                loss = proof["guarantee"]["upper"]["loss"]
                self.assertEqual(loss["state_0"]["rank"], 3)
                self.assertEqual(loss["state_0"]["cause"], "MANDATORY")
                self.assertEqual(proof["guarantee"]["lower"]["depth"], 2)
            else:
                self.assertEqual(proof["schedule"]["wordCounts"][str(h)], str(6**h))
        self.assertEqual(certificate.issue("storybook", request("mandatory"))["windows"][1]["status"], "INCOMPATIBLE")

    def test_weakest_environment_can_disappear_with_less_information(self):
        coarse_ = self.full["memoryless"]
        self.assertEqual(coarse_["count"]["status"], "UNSAT")
        holders = coarse_["holders"]
        self.assertEqual([p["wordCounts"]["3"] for p in holders["maximal"]], ["142", "142"])
        self.assertEqual(holders["union"]["word"], ["start-A", "start-B", "finish-B"])
        self.assertEqual(holders["union"]["status"], "COUNTEREXAMPLE")
        arena, observations = self.full["arena"], holders["observations"]
        self.assertTrue(coarse.verify(arena, observations, holders))
        languages = []
        for entry in holders["maximal"]:
            accepted = set()
            for word in product(arena["actions"], repeat=3):
                sid = arena["initial"]
                for aid in word:
                    if aid not in entry["enabled"][observations[sid]]:
                        break
                    sid = arena["rows"][sid][aid]["to"]
                else:
                    accepted.add(word)
            languages.append(accepted)
        left, right = languages
        self.assertEqual((len(left & right), len(left | right)), (136, 148))
        self.assertNotIn(tuple(holders["union"]["word"]), left | right)
        self.assertEqual(coarse.enumerate_masks(arena, observations, budget=1)["status"], "UNKNOWN")
        original = coarse.enumerate_masks(arena, observations)
        for field in ("maximal", "tree"):
            other = deepcopy(original)
            other[field].pop()
            with self.assertRaises(ValueError):
                coarse.verify(arena, observations, other)

    def test_early_qualification_still_supports_a_conservative_scheduler(self):
        certified = []
        for stage in range(4):
            proof = certificate.issue("storybook", request("service"), stage=stage)
            self.assertNotEqual(proof["solution"]["lower"], proof["solution"]["upper"])
            self.assertEqual(proof["memoryless"]["holders"]["status"], "UNKNOWN")
            self.assertEqual(proof["solution"]["status"], "SAT")
            certified.append(proof["schedule"]["wordCounts"]["3"])
        self.assertEqual(certified, ["156", "169", "182", "183"])
        with self.assertRaisesRegex(ValueError, "STALE_EVIDENCE"):
            certificate.verify(self.full, proof)
        self.assertEqual(certificate.issue("ocr", request("service"), stage=0)["solution"]["status"], "UNKNOWN")
        self.assertEqual(certificate.issue("ocr", request("service"))["schedule"]["wordCounts"]["3"], "27")

    def test_unqualified_scenarios_cannot_be_scheduled_away(self):
        for case, passed, open_ in [("paint", 7, 1), ("vox", 8, 3)]:
            proof = certificate.issue(case, request("cut"))
            rows = proof["firstMoves"].values()
            self.assertEqual(proof["solution"]["status"], "UNKNOWN")
            self.assertEqual(sum(x["status"] == "pass" for x in rows), passed)
            pending = [x for x in rows if x["status"] == "unknown"]
            self.assertEqual(len(pending), open_)
            self.assertTrue(all(len(x["holders"]) == 1 for x in pending))
            for change in ({"always": []}, {"H": 2}, {"due": 1}):
                with self.assertRaisesRegex(ValueError, "STATIC_ONE_STEP_ONLY"):
                    certificate.issue(case, {**request("cut"), **change})

    def test_loop_of_reliable_transfers_does_not_clear_a_generation(self):
        # Standing model contracts bind each direction, independent of call count.
        def step(s, _):
            return {"sourceOutcome": "normal-live", "journal": [], "outcome": {"kind": "return"},
                    "afterPrefix": {"position": "A" if s["position"] != "A" else "B"}}
        raw = Relation("cycle", {"position": "root"}, [{"id": "next", "params": {}, "choices": {}}],
                       step, environment="transfer-cycle").snapshot()
        create = {"op": "create", "owner": "A", "actor": "A", "version": "v", "ticket": "single", "resource": "r"}
        effects = {("state_0", "next"): [dict(create, at=0)]}
        grants = {}
        for sid, who, to in (("state_1", "A", "B"), ("state_2", "B", "A")):
            move = dict(create, op="transfer", actor=who, to=to)
            grants[who] = {"subject": move, "verdict": "allow"}
            effects[sid, "next"] = [dict(move, at=0, evidence=who)]
        untimed, _ = monitor.evaluate(raw, effects, {"format": "sbs.obligation/1", "property": "matched-close",
                                                     "H": 100, "due": None}, grants)
        self.assertEqual(analyze(untimed)["cycle"], ["next", "next"])
        timed, _ = monitor.evaluate(raw, effects, contract.validate("storybook", request("service")), grants)
        arena = game.arena(timed, "all", [])
        self.assertEqual(game.solve(arena)["status"], "UNSAT")
        self.assertEqual(policy.window(timed, arena, 2)["reason"], "DEADLOCK")
