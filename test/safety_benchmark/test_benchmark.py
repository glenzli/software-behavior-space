import copy,json,unittest
from src.safety_benchmark import chain,cases,prefix,certificate,timing
from src.horizon_rank import rank
from src.feedback.runtime import ROOT,digest


class SafetyBenchmarkTests(unittest.TestCase):
    def test_local_context_and_frame(self):
        s=chain.spec(3);p=chain.issue(s)
        self.assertEqual(chain.verify(s,p)['localPreCases'],22)
        bad=copy.deepcopy(p);bad['rows'][0]['cases'].pop()
        with self.assertRaises(ValueError):chain.verify(s,bad)
        bad=copy.deepcopy(p);bad['rows'][0]['cases'][0]['post'][1]=1
        with self.assertRaises(ValueError):chain.verify(s,bad)
        bad=copy.deepcopy(s);bad['actions'][0]['writes']=[0,1]
        with self.assertRaises(ValueError):chain.qualify(bad)
        bad=copy.deepcopy(s);bad['actions'].pop()
        with self.assertRaises(ValueError):chain.qualify(bad)

    def test_analytic_guard(self):
        s=chain.spec(64);p=chain.issue(s)
        q=chain.verify(s,p);self.assertEqual(q['analytic']['reachableStates'],27777890035288)
        self.assertEqual(q['analytic']['fullActionRows'],3555569924516864)
        self.assertEqual(q['localPreCases'],632)
        with self.assertRaises(ValueError):chain.explicit(s)
        with self.assertRaises(ValueError):chain.direct(s,100)

    def test_shortest_and_open_prefix(self):
        a,m=cases.late(4);s=cases.synthetic_scope('test')
        p=prefix.compare(a,m,s,4)
        self.assertEqual(p['result']['safeThrough'],3)
        self.assertEqual(p['result']['firstPhases']['bad'],8)
        self.assertEqual(p['direct']['edgeChecks'],30)
        b=copy.deepcopy(p);b['nativeRank']['first']['bad']['word'][-1]='stay'
        with self.assertRaises(ValueError):prefix.compare(a,m,s,4,b)
        a,m,b=cases.open_controls()
        self.assertEqual(prefix.compare(a,m,s,1)['result']['status'],'UNKNOWN')
        self.assertEqual(prefix.compare(a,m,s,2)['result']['status'],'UNSAT')
        self.assertEqual(prefix.compare(a,b,s,0)['result']['status'],'SAT')
        self.assertEqual(prefix.compare(a,b,s,1)['result']['status'],'UNSAT')

    def test_opaque_no_unseen_row_shortcut(self):
        a,m=cases.opaque(32);qa,qm,q=cases.quotient_opaque(a,m)
        self.assertEqual(q['qualifierRows'],96)
        self.assertEqual(len(qa['rows']),1)
        bad,bm=cases.opaque(32,True)
        self.assertEqual(cases.qualify_opaque(bad,bm)['badOrUnknownCells'],[['state_31','a2','bad']])
        with self.assertRaises(ValueError):cases.quotient_opaque(bad,bm)
        s=cases.synthetic_scope('opaque-test');p=rank.issue(bad,bm,s)
        self.assertEqual(p['first']['bad']['phase'],64)

    def test_strict_break_even(self):
        self.assertEqual(timing.break_even(5,4,2),3)
        self.assertEqual(timing.break_even(4,4,2),3)
        self.assertIsNone(timing.break_even(4,2,2))
        self.assertIsNone(timing.break_even(4,2,3))

    def test_self_seal_not_authority(self):
        p=json.loads((ROOT/'experiments/safety-benchmark/receipts/proof.json').read_text())
        p['summary']['actual']['safeThrough']=100
        p['seal']=digest({k:v for k,v in p.items() if k!='seal'})
        with self.assertRaises(ValueError):certificate.check(p)


if __name__=='__main__':unittest.main()
