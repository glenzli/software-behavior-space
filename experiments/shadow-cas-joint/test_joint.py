"""Offline fixed scope controls; no runtime or current-source assertion."""
from copy import deepcopy
import unittest
from check import load, issue, adjudicate, verify
from derive import derive, assess, check_member, decorate, check_scope, C, T
from src.feedback.runtime import digest


class JointCAS(unittest.TestCase):
    def setUp(self):
        self.scope, self.cells, self.req, _ = load()

    def relation(self):
        return derive(self.scope, self.cells)

    def test_exact_oracle(self):
        a = adjudicate(issue())
        self.assertEqual((a["scheduleWords"], a["orderedCASOccurrences"], a["goalMemberClassifications"]), (6,22,42))
        self.assertEqual(a["prefixWordCounts"], [1,2,4,6,4])
        self.assertEqual(a["actualRuntime"], "UNKNOWN")
        self.assertIsNone(a["actualMethodCompletionClock"])

    def test_legitimate_intervening_write_and_same_actor_retry(self):
        r = self.relation()
        m = next(m for m in r["members"] if m["word"] == ["A1","B1","B2","A2"])
        a2 = m["orderedEvents"][-1]
        link = a2["continuation"]
        self.assertEqual(link["atomicAtRetry"], C)
        self.assertEqual(link["atomicAtResume"], T)
        self.assertEqual(link["ownRetryOccurrenceRef"], m["orderedEvents"][0]["occurrenceRef"])
        self.assertEqual(link["sameActorInvocationRef"], m["invocationRefs"]["A"])
        self.assertEqual(link["interveningOccurrenceRefs"], [e["occurrenceRef"] for e in m["orderedEvents"][1:3]])
        self.assertTrue(check_member(self.scope, self.cells, m))
        # The other actor's CAS1 observed the same C but is not A's retry.
        bad = deepcopy(m)
        bad["orderedEvents"][-1]["continuation"]["ownRetryOccurrenceRef"] = m["orderedEvents"][1]["occurrenceRef"]
        with self.assertRaises(ValueError):
            check_member(self.scope, self.cells, bad)

    def test_other_world_same_outcome_is_wrong_witness(self):
        r = self.relation()
        a = next(m for m in r["members"] if m["word"] == ["A1","B1","A2","B2"])
        b = next(m for m in r["members"] if m["word"] == ["B1","A1","A2","B2"])
        self.assertEqual(a["outcome"], b["outcome"])
        self.assertEqual(a["final"]["atomic"], b["final"]["atomic"])
        self.assertNotEqual(a["memberRef"], b["memberRef"])
        self.assertNotEqual(a["context"]["worldRef"], b["context"]["worldRef"])
        for field in ("worldRef", "ownerRef", "epochRef"):
            bad = deepcopy(a)
            bad["orderedEvents"][2]["context"][field] = b["context"][field]
            with self.assertRaises(ValueError):
                check_member(self.scope, self.cells, bad)
        # Same source CAS cell can be used in multiple worlds. Do not switch
        # concrete occurrence identity of a local proof across those worlds.
        bad = deepcopy(a)
        bad["orderedEvents"][2] = b["orderedEvents"][2]
        bad["orderedJournalRef"] = digest(bad["orderedEvents"])
        bad["memberRef"] = digest({k:v for k,v in bad.items() if k!="memberRef"})
        with self.assertRaises(ValueError):
            check_member(self.scope, self.cells, bad)

    def test_joint_support_and_microstep_horizons(self):
        r = self.relation()
        self.assertEqual(len(r["jointProjection"]), 2)
        values = {(m["outcome"]["A"],m["outcome"]["B"]) for m in r["members"]}
        self.assertEqual(values, {("Cancelled","TerminalAlreadyClaimed"),("TerminalAlreadyClaimed","Cancelled")})
        self.assertEqual(set(a for a,_ in values),set(b for _,b in values))
        self.assertNotIn(("Cancelled","Cancelled"),values)
        self.assertNotIn(("TerminalAlreadyClaimed","TerminalAlreadyClaimed"),values)
        p = r["prefix"]["atH3"]
        self.assertEqual(len(p),6)
        self.assertEqual(sum(m["bothModeledOutcomesDetermined"] for m in p),2)
        self.assertTrue(all(m["terminalSuccessCount"] == 1 for m in p))
        self.assertTrue(all(m["modelTargetClock"] is None for m in p if not m["bothModeledOutcomesDetermined"]))
        self.assertTrue(all(m["actualMethodCompletionClock"] is None for m in p))

    def test_wrong_scope_or_unfinished_word_rejects(self):
        for key, value in (("maxMicrosteps",3),("clock","CALL_COMPLETION"),("actors",["A","B","C"]),
                           ("scheduler","unbounded idle"),("actualRuntime","KNOWN")):
            b = deepcopy(self.scope); b[key] = value
            with self.assertRaises(ValueError):
                derive(b,self.cells)
        ref = check_scope(self.scope)
        for w in (["A2","B1"], ["A1","B1","A2"], ["A1","A2","A2","B1"]):
            with self.assertRaises(ValueError):
                decorate(ref,w,self.cells)
        q = deepcopy(self.req)
        q["goals"][0]["forbidden"] = ["read","choices","scheduler"]
        with self.assertRaises(ValueError):
            assess(self.relation(),q)

    def test_self_seal_is_not_qualification(self):
        p = issue()
        self.assertTrue(verify(p)["checked"])
        bad = deepcopy(p)
        bad["assessment"]["results"][0]["status"] = "UNSAT"
        bad["seal"] = digest({k:v for k,v in bad.items() if k!="seal"})
        with self.assertRaisesRegex(ValueError, "SHADOW_JOINT_PROOF_REPLAY"):
            verify(bad)


if __name__ == "__main__":
    unittest.main()
