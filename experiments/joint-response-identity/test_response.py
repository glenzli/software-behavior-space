"""Focused offline tests awaiting an isolated validation slot."""
import unittest
from copy import deepcopy

from check import load_model, issue, adjudicate, verify
from derive import derive, assess
from src.feedback.runtime import digest


def relation(b):
    return derive(b["CATALOGUE.json"], b["LEFT.json"], b["RIGHT.json"])


class ResponseIdentity(unittest.TestCase):
    def setUp(self):
        self.b = load_model()

    def test_oracle_full_labels(self):
        proof = issue()
        check = adjudicate(proof)
        self.assertEqual((check["memberClassifications"], check["pointClassifications"]), (64, 32))
        self.assertEqual(check["modelMemberMonitorEvaluations"], 56)
        self.assertEqual(proof["assessment"]["actualRuntime"], "UNKNOWN")
        self.assertEqual(proof["actualRminus"], [])
        self.assertEqual(proof["actualRplus"], "OPEN")
        self.assertFalse(proof["relation"]["responseControllable"])

    def test_same_public_middle_not_same_joint_identity(self):
        r = relation(self.b)
        a = assess(r, self.b["GOALS.json"])
        m = {x["memberId"]: x for x in r["members"]}
        p = {x["pointId"]: x for x in a["results"][0]["points"]}
        self.assertEqual((p["D"]["status"], p["X"]["status"]), ("SAT", "UNSAT"))
        self.assertEqual(len(p["X"]["knownBadMemberRefs"]), 2)
        self.assertEqual(m["U0"]["outcome"], m["U1"]["outcome"])
        self.assertNotEqual(m["U0"]["memberRef"], m["U1"]["memberRef"])
        self.assertNotEqual(m["U0"]["jointRelationRef"], m["U1"]["jointRelationRef"])
        self.assertNotEqual(m["U0"]["modelOrderedJournalRef"], m["U1"]["modelOrderedJournalRef"])
        # Replacing a right response with another equal-public-middle row
        # while keeping original point/member MUST fail the independent roster.
        for i, value in ((2, "wD1"), (3, "wrong-owner"), (4, 9),
                         (5, "mid:D1"), (6, "end:D1"), (7, "call:D0:1"),
                         (9, 0), (10, 1), (11, 1)):
            with self.subTest(i=i):
                b = deepcopy(self.b)
                b["RIGHT.json"]["rows"][0][i] = value
                with self.assertRaises(ValueError):
                    relation(b)
        # Same physical declaration name, different world/epoch remains wrong.
        b = deepcopy(self.b)
        b["RIGHT.json"]["rows"][5][4] = 1 # U1 expected epoch 2.
        with self.assertRaises(ValueError):
            relation(b)

    def test_open_and_upper_controls(self):
        r = relation(self.b)
        a = assess(r, self.b["GOALS.json"])
        by_goal = {g["id"]: g for g in a["results"]}
        for gid, expected in (
            ("mismatch", {"D":"SAT","X":"UNSAT","O":"UNKNOWN","B":"UNSAT","V":"UNKNOWN","A":"SAT","E":"UNKNOWN"}),
            ("bothTrue", {"V":"UNKNOWN","A":"UNKNOWN","E":"UNKNOWN"}),
            ("noForbidden", {"O":"UNKNOWN","B":"UNKNOWN","V":"UNKNOWN","A":"SAT","E":"SAT"}),
            ("noRaise", {"E":"UNSAT"})):
            values = {p["pointId"]: p["status"] for p in by_goal[gid]["points"]}
            self.assertEqual({k: values[k] for k in expected}, expected)
        m = {x["memberId"]: x for x in r["members"]}
        self.assertEqual((m["O1"]["knownPrefixClock"], m["B1"]["knownPrefixClock"]), (1, 0))
        self.assertEqual((m["O1"]["modelCompletionClock"], m["B1"]["modelCompletionClock"]), (None, None))
        self.assertIsNone(m["V0"]["knownPrefixClock"])
        self.assertEqual(m["E0"]["modelCompletionClock"], 2)
        def lab(gid, mid):
            return next(x["label"] for x in by_goal[gid]["classifiedMembers"] if x["memberId"] == mid)
        self.assertEqual((lab("mismatch","E0"), lab("mismatch","E1")), ("LG","LG"))
        self.assertEqual((lab("bothTrue","E0"), lab("bothTrue","E1")), ("LG","LP"))
        self.assertEqual(lab("mismatch","V0"), "UB")
        self.assertEqual(lab("bothTrue","A1"), "UB")
        self.assertNotIn("V0", by_goal["mismatch"]["knownBadMemberIds"])

    def test_reject_roster_loss_fake_open_and_authority(self):
        mutations = [
            lambda b: b["RIGHT.json"]["rows"].pop(8),  # O1 open sibling gone
            lambda b: b["LEFT.json"]["rows"].pop(10), # B1 first OPEN sibling gone
            lambda b: b["CATALOGUE.json"]["points"][3].__setitem__("carrierClosed", True),
            lambda b: b["LEFT.json"]["rows"][10].__setitem__(10, 1), # fake clock on B1
            lambda b: b["RIGHT.json"]["rows"][8].__setitem__(-1, {"kind":"RETURN","q":False}),
            lambda b: b["RIGHT.json"]["rows"][10].__setitem__(8, "L"), # V0 upper-only to lower
            lambda b: b["CATALOGUE.json"]["points"][5].__setitem__("nonemptyWitness", "V0"),
            lambda b: b["RIGHT.json"]["rows"][-1][-1].__setitem__("q", False), # RAISE fake field
            lambda b: b["LEFT.json"]["rows"][0][-1].__setitem__("p", 1), # bool/int confusion
            lambda b: b["RIGHT.json"]["rows"].append(deepcopy(b["RIGHT.json"]["rows"][0])),
        ]
        for i, mutate in enumerate(mutations):
            with self.subTest(i=i):
                b = deepcopy(self.b)
                mutate(b)
                with self.assertRaises(ValueError):
                    relation(b)

    def test_no_hidden_response_read_or_selectable_action(self):
        r = relation(self.b)
        for expr in (["read","params","member"], ["read","outcome","world"], ["read","choices","response"]):
            q = deepcopy(self.b["GOALS.json"])
            q["goals"][0]["forbidden"] = expr
            with self.assertRaises(ValueError):
                assess(r, q)
        # Actual declared public point can be observed; member/world cannot.
        q = deepcopy(self.b["GOALS.json"])
        q["goals"] = [{"id":"publicPoint", "forbidden":["eq",["read","params","point"],["lit","D"]]}]
        a = assess(r, q)["results"][0]
        self.assertEqual(a["knownBadMemberIds"], ["D0","D1"])
        self.assertEqual(len(a["classifiedMembers"]), 16)

    def test_recompute_rejects_self_sealed_wrong_witness(self):
        proof = issue()
        self.assertTrue(verify(proof)["checked"])
        changed = deepcopy(proof)
        changed["assessment"]["results"][0]["knownBadMemberIds"].append("V0")
        changed["seal"] = digest({k:v for k,v in changed.items() if k!="seal"})
        with self.assertRaisesRegex(ValueError, "RESPONSE_PROOF_REPLAY"):
            verify(changed)


if __name__ == "__main__":
    unittest.main()
