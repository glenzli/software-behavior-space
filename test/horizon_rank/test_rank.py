import copy
import unittest
from unittest.mock import patch

from src.environment import policy
from src.feedback.runtime import digest
from src.horizon_rank import rank,frontier,certificate,reference

ROOT="state_0"
SCOPE={"source":"synthetic closed finite arena","clock":"one command per edge","liveRuntime":"UNKNOWN"}


def arena():
    return {"H":"all","actions":["a","b"],"initial":ROOT,"required":{ROOT:[],"x":[],"y":[]},"rows":{
        ROOT:{"a":{"kind":"pass","to":"x"},"b":{"kind":"pass","to":"y"}},
        "x":{"a":{"kind":"bad","reason":"X_BAD"},"b":{"kind":"pass","to":"x"}},
        "y":{"a":{"kind":"pass","to":"y"},"b":{"kind":"pass","to":"y"}}}}


def masks():return {ROOT:["a","b"],"x":["a"],"y":[]}


class TestRank(unittest.TestCase):
    def test_exact_mixed_clock(self):
        m,k=arena(),masks(); p=rank.issue(m,k,SCOPE)
        self.assertEqual(policy._reachable(m,k)[1]["word"],["a","a"])
        self.assertEqual(policy.summarize({},dict(m,H=1),[k])["wordCounts"],{"1":"2"})
        self.assertEqual(rank.verify(m,k,SCOPE,p)["knownFailurePhase"],3)
        self.assertEqual(p["first"]["blocked"]["word"],["b"])
        self.assertEqual(p["first"]["bad"]["phase"],4)
        self.assertEqual(rank.query(p,1)["status"],"SAT")
        self.assertEqual(rank.query(p,1,True)["status"],"UNSAT")
        self.assertEqual(rank.evaluate(m,k,SCOPE,p,2)["status"],"UNSAT")

    def test_unknown_and_known_are_separate(self):
        m,k=arena(),masks();m["rows"][ROOT]["b"]={"kind":"unknown","reason":"UNKNOWN_EFFECT"}
        p=rank.issue(m,k,SCOPE)
        self.assertEqual(rank.verify(m,k,SCOPE,p)["unknownPhase"],2)
        self.assertEqual(rank.query(p,1)["status"],"UNKNOWN")
        self.assertEqual(rank.query(p,2)["status"],"UNSAT")

    def test_terminal_inadmissible(self):
        m,k=arena(),masks(); m["required"][ROOT]=["b"];k[ROOT]=["a"]
        p=rank.issue(m,k,SCOPE);self.assertIsNone(p["distance"]["x"])
        self.assertEqual(rank.query(p,0)["status"],"SAT")
        self.assertEqual(rank.query(p,0,True)["status"],"UNSAT")
        self.assertEqual(rank.query(p,1)["status"],"UNSAT")

    def test_safe_cycle_and_nonreachable_identity(self):
        m,k=arena(),{ROOT:["a"],"x":["b"],"y":["a"]}
        p=rank.issue(m,k,SCOPE)
        self.assertIsNone(rank.verify(m,k,SCOPE,p)["knownFailurePhase"])
        self.assertEqual(rank.query(p,100,True)["status"],"SAT")
        q=copy.deepcopy(p);q["distance"]["y"]=1;q["parent"]["y"]=["y","a"]
        with self.assertRaisesRegex(ValueError,"RANK_PARENT"):rank.verify(m,k,SCOPE,q)

    def test_tamper_shortest_and_carrier(self):
        m,k=arena(),masks();p=rank.issue(m,k,SCOPE)
        q=copy.deepcopy(p);q["distance"]["y"]=None;del q["parent"]["y"]
        with self.assertRaisesRegex(ValueError,"RANK_PASS_CLOSURE"):rank.verify(m,k,SCOPE,q)
        q=copy.deepcopy(p);q["first"]["blocked"]["phase"]=4
        with self.assertRaisesRegex(ValueError,"RANK_MINIMUM"):rank.verify(m,k,SCOPE,q)
        q=copy.deepcopy(p);q["first"]["blocked"]["word"]=["a"]
        with self.assertRaisesRegex(ValueError,"RANK_TERMINAL"):rank.verify(m,k,SCOPE,q)
        with self.assertRaisesRegex(ValueError,"RANK_BINDING"):rank.verify(m,k,{**SCOPE,"clock":"wall"},p)
        q=copy.deepcopy(p);q["distance"]["x"]=True
        with self.assertRaisesRegex(ValueError,"RANK_DISTANCE_RANGE"):rank.verify(m,k,SCOPE,q)

    def test_scope_diff(self):
        m,k=arena(),masks();p=rank.issue(m,k,SCOPE)
        mm=copy.deepcopy(m);mm["required"][ROOT]=["a"]
        with self.assertRaisesRegex(ValueError,"RANK_BINDING"):rank.verify(mm,k,SCOPE,p)
        with self.assertRaisesRegex(ValueError,"RANK_BINDING"):rank.verify(m,{**k,ROOT:["b"]},SCOPE,p)


class TestFrontier(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.m,cls.obs,cls.scope=certificate.admitted()
        cls.p=frontier.issue(cls.m,cls.obs,cls.scope,2)

    def test_native_archive_cover(self):
        r=frontier.verify(self.m,self.obs,self.scope,2,self.p)
        self.assertEqual(r["nodeChecks"],31)
        self.assertEqual(frontier.query(r,2,2)["maxWords"],36)
        self.assertEqual(frontier.query(r,2,2,True)["maxWords"],36)
        self.assertEqual(frontier.query(r,2,3)["status"],"UNSAT")
        self.assertEqual(frontier.query(r,2,100,True)["status"],"UNSAT")
        self.assertEqual(r["envelope"],[{"fromPhase":4,"throughPhase":5,"words":36},
                                        {"fromPhase":6,"throughPhase":None,"words":None}])

    def test_omitted_core_node(self):
        p=copy.deepcopy(self.p);p["nodes"].pop()
        with self.assertRaisesRegex(ValueError,"HORIZON_CORE_COVERAGE"):
            frontier.verify(self.m,self.obs,self.scope,2,p)

    def test_rank_and_count_tamper(self):
        p=copy.deepcopy(self.p);p["nodes"][0]["words"]+=1
        with self.assertRaisesRegex(ValueError,"HORIZON_WORD_COUNT"):
            frontier.verify(self.m,self.obs,self.scope,2,p)
        p=copy.deepcopy(self.p);p["nodes"][0]["rank"]["first"]["bad"]["phase"]+=2
        with self.assertRaisesRegex(ValueError,"RANK_MINIMUM"):
            frontier.verify(self.m,self.obs,self.scope,2,p)
        p=copy.deepcopy(self.p);p["result"]["envelope"][0]["words"]+=1
        with self.assertRaisesRegex(ValueError,"HORIZON_ENVELOPE"):
            frontier.verify(self.m,self.obs,self.scope,2,p)

    def test_unknown_budget(self):
        m=copy.deepcopy(self.m);m["rows"][ROOT][m["actions"][0]]={"kind":"unknown","reason":"MISSING"}
        with self.assertRaisesRegex(ValueError,"HORIZON_OPEN_RELATION"):
            frontier.issue(m,self.obs,self.scope,2)
        self.assertEqual(frontier.issue(self.m,self.obs,self.scope,2,budget=1)["status"],"UNKNOWN")

    def test_no_reference_routine(self):
        with patch.object(reference,"run",side_effect=AssertionError("exhaustive reference invoked")):
            p=certificate.issue()
            self.assertTrue(certificate.check(p)["checked"])

    def test_self_sealed_scope_tamper(self):
        p=certificate.issue()
        for key in ("sourceSHA","clock","mandatoryRef","stateIdentityRef","observationRef"):
            q=copy.deepcopy(p);q["scope"][key]="forged";q["seal"]=digest({k:v for k,v in q.items() if k!="seal"})
            with self.assertRaisesRegex(ValueError,"HORIZON_SCOPE_DRIFT"):certificate.check(q)

    def test_raw_source_pin(self):
        with patch.object(certificate,"PIN","0"*64):
            with self.assertRaisesRegex(ValueError,"HORIZON_STALE_SOURCE"):
                certificate.admitted()

    def test_interval_sweep(self):
        rows=[{"fromPhase":0,"throughPhase":5,"words":36},
              {"fromPhase":5,"throughPhase":8,"words":12},
              {"fromPhase":7,"throughPhase":None,"words":4},
              {"fromPhase":9,"throughPhase":9,"words":4}]
        self.assertEqual(frontier._envelope(rows,2),[
            {"fromPhase":4,"throughPhase":5,"words":36},
            {"fromPhase":6,"throughPhase":8,"words":12},
            {"fromPhase":9,"throughPhase":None,"words":4}])
