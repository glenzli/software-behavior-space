import copy,json,sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from src.monitor_histogram import certificate,storybook,support,controls
from src.feedback.runtime import ROOT,digest


class TestTerminal(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.doc,cls.arena,cls.mask,cls.obs,cls.scope,cls.classes,cls.mapping,cls.g,cls.q=certificate.admitted()
        cls.receipt=json.loads((ROOT/'experiments/monitor-histogram/receipts/proof.json').read_bytes())

    def test_actual_both_products_and_all_predicates_inverse(self):
        p=certificate.check(self.receipt)
        self.assertEqual((p['wordUniverse'],p['nativeDeterministicSafeWords'],p['unadmittedEmptySupport']),(1296,960,336))
        self.assertEqual(p['inversion']['predicates'],65536)
        self.assertEqual(p['retainedHistogram'],p['inversion']['recovered'])
        self.assertEqual(p['queries']['terminalBoth']['allNonempty'],[40,40])
        self.assertEqual(p['queries']['terminalA']['existential'],[216,216])
        self.assertEqual(p['queries']['allFourBits']['existential'],[20,20])
        self.assertEqual(p['sourceWork']['subsetCells'],p['quotientWork']['subsetCells'])
        self.assertEqual(p['distinctions']['birthViewDistinctStates'],9)
        self.assertEqual([c['endpointWordCounts'] for c in p['distinctions']['birthConflicts']],
                         [{'state_3':60,'state_8':8},{'state_6':60,'state_7':8}])

    def test_all_query_inverse_small(self):
        hist=[[0,3],[1,2],[5,4],[8,2],[15,1]];r=support.invert(hist,4)
        self.assertEqual((r['predicates'],r['recovered'],r['total']),(16,hist,12))
        for G in range(16):
            x=support.queries(hist,4,G)
            self.assertEqual(x['existential'][0],sum(n for k,n in hist if k&G))
            self.assertEqual(x['allNonempty'][0],sum(n for k,n in hist if k and k&G==k))
        self.assertEqual(support.recover([support.queries(hist,4,G)['existential'][0] for G in range(16)],4,12),hist)
        with self.assertRaises(ValueError):support.recover([0,2,2,1],2,2)
        self.assertEqual(support.queries([[0,4]],4,15),{'existential':[0,0],'allNonempty':[0,0]})

    def test_sticky_unknown_and_path_counts(self):
        r=controls.run();self.assertEqual(r['nondeterministicPathsVsWords']['sourceWord']['modelPaths'],4)
        self.assertEqual(r['nondeterministicPathsVsWords']['quotientWord']['modelPaths'],2)
        self.assertEqual(r['nondeterministicPathsVsWords']['distinctWordCount'],1)
        self.assertEqual(r['stickyBlockedBranch']['queryGood']['allNonempty'],[0,0])
        self.assertEqual(r['explicitUnknown']['queryGood'],{'existential':[1,2],'allNonempty':[0,2]})
        self.assertNotEqual(r['notCompositional']['firstAC']['support'],r['notCompositional']['secondAC']['support'])
        bad=controls.make('RETAINED_DETERMINISTIC',['a'],['s'],{'s':{'a':['x','y']},'x':{},'y':{}},
                           {'s':0,'x':0,'y':1},['good','bad'])
        with self.assertRaisesRegex(ValueError,'NONDETERMINISTIC_DROP_REFUSED'):support.run(bad,1)
        bad=controls.make('ATTEMPTED_STICKY',['a'],['s'],{'s':{'a':['u']},'u':{},'z':{'a':['z']}},
                           {'s':0,'u':1,'z':2},['good','unknown','blocked'],'z','u')
        with self.assertRaisesRegex(ValueError,'NONSTICKY_MARK'):support.run(bad,1)

    def test_quotient_observation_drift(self):
        full=storybook.model(self.arena,self.mask,self.obs)
        with self.assertRaisesRegex(ValueError,'NOT_LABELLED_CONGRUENCE'):
            storybook.quotient({**full,'view':{s:storybook._birth(v) for s,v in self.obs.items()}},self.classes)
        bad=copy.deepcopy(full);bad['rows']['state_8'].pop(next(iter(bad['rows']['state_8'])))
        with self.assertRaisesRegex(ValueError,'NOT_LABELLED_CONGRUENCE'):storybook.quotient(bad,self.classes)

    def test_false_word_and_path_recurrence(self):
        p=copy.deepcopy(self.receipt['sourceCount']);p['wordLayers'][2][0][1]+=1
        with self.assertRaisesRegex(ValueError,'WORD_MASS'):support.verify(self.g,4,p)
        p=copy.deepcopy(self.receipt['sourceCount']);p['pathLayers'][1][0][1]+=1
        with self.assertRaisesRegex(ValueError,'FALSE_PATH_RECURRENCE'):support.verify(self.g,4,p)
        p=copy.deepcopy(self.receipt['sourceCount']);p['histogram'][0][1]=0
        with self.assertRaisesRegex(ValueError,'TERMINAL_PROJECTION'):support.verify(self.g,4,p)

    def test_invalid_sealed_scope(self):
        for key,x in [('mayPromoteLive',True),('scope',{**self.receipt['scope'],'view':'runtime gate bit'})]:
            r={**self.receipt,key:x};r['seal']=digest({k:v for k,v in r.items() if k!='seal'})
            with self.assertRaisesRegex(ValueError,'SCOPE_DRIFT'):certificate.check(r)

if __name__=='__main__':unittest.main()
