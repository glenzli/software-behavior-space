import copy
import json
from pathlib import Path
import sys
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from src.capability_frontier import certificate, cover, storybook
from src.feedback.runtime import ROOT,digest

POS=[7,27]; NEG=[11,19,29,30]; COSTS=certificate.COSTS; N=storybook.NAMES


def reseal(value):
    value['seal']=digest({k:v for k,v in value.items() if k!='seal'})
    return value


class TestCover(unittest.TestCase):
    def test_exact_and_reprice(self):
        tree=cover.build(N,POS,NEG)
        stats=cover.verify(N,POS,NEG,tree,COSTS)
        self.assertEqual([stats[k] for k in ('SAT','UNSAT','UNCOVERED','nodes','splits','leafChecks')],[5,27,0,11,5,6])
        self.assertEqual(stats['cost']['exactOptimum'],3)
        self.assertEqual(cover.verify(N,POS,NEG,tree,certificate.REPRICED)['cost']['minimumInclusionGenerators'],[27])
        self.assertEqual(cover.necessity(N,NEG),[['busy','memoryBit'],['busy','completeTicks'],['gB'],['gA']])

    def test_every_boundary_point_necessary(self):
        for removed in POS+NEG:
            p=[x for x in POS if x!=removed]; q=[x for x in NEG if x!=removed]
            result=cover.verify(N,p,q,cover.build(N,p,q),COSTS)
            self.assertEqual(result['status'],'INCOMPLETE')
            self.assertGreater(result['UNCOVERED'],0)
            self.assertIsNone(result['cost']['exactOptimum'])
            self.assertFalse(result['cost']['tiesComplete'])
            self.assertTrue(any(cover.subset(row['mustInclude'],removed) and cover.subset(removed,row['mayInclude'])
                                for row in result['uncovered']))

    def test_large_structural_cube_not_enumerated(self):
        # 24 variables, only one affects feasibility. Two leaves certify
        # 16,777,216 assignments. No loop over the package lattice.
        names=[f'x{i}' for i in range(24)]; costs=dict.fromkeys(names,1)
        neg=[(1<<24)-2]; pos=[1]
        stats=cover.verify(names,pos,neg,cover.build(names,pos,neg),costs)
        self.assertEqual((stats['nodes'],stats['SAT'],stats['UNSAT']),(3,1<<23,1<<23))

    def test_nonmonotone_and_false_cover(self):
        with self.assertRaisesRegex(ValueError,'NONMONOTONE'): cover.build(N,[7],[31])
        with self.assertRaisesRegex(ValueError,'NOT_ANTICHAIN'): cover.build(N,[7,31],[])
        with self.assertRaisesRegex(ValueError,'WRONG_CONE'):
            cover.verify(N,POS,NEG,{'kind':'SAT','by':7},COSTS)
        with self.assertRaisesRegex(ValueError,'HIDES_CERTIFIED'):
            cover.verify(N,POS,NEG,{'kind':'UNCOVERED'},COSTS)
        tree=cover.build(N,POS,NEG)
        tree['without']=copy.deepcopy(tree); tree['without']['bit']=tree['bit']
        with self.assertRaisesRegex(ValueError,'SPLIT_BIT'):
            cover.verify(N,POS,NEG,tree,COSTS)

    def test_zero_cost_and_infeasible(self):
        zero=dict.fromkeys(N,0); tree=cover.build(N,POS,NEG)
        stats=cover.verify(N,POS,NEG,tree,zero)
        self.assertEqual(stats['cost']['exactOptimum'],0)
        self.assertFalse(stats['cost']['tiesComplete']) # zero-cost supersets may tie
        result=cover.verify(N,[],[31],{'kind':'UNSAT','by':31},COSTS)
        self.assertTrue(result['infeasible']); self.assertIsNone(result['cost']['exactOptimum'])


class TestNative(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.proof=json.loads((ROOT/'experiments/capability-frontier/receipts/proof.json').read_bytes())
        cls.boundary,cls.scope,_=certificate.admitted()

    def test_exact_live_unknown(self):
        check=certificate.check(self.proof)
        self.assertTrue(check['checked']); self.assertEqual(check['liveRuntime'],'UNKNOWN')
        self.assertEqual(check['nativeBoundaryChecks'],6)

    def test_scope_clock_authority_self_seal(self):
        for key,value in [('clock','including denied request'),('mandatory','only idle A'),
                          ('extension',['compulsory-install']*5),('tick','possible missing ticks')]:
            p=copy.deepcopy(self.proof);p['scope'][key]=value
            with self.assertRaisesRegex(ValueError,'SCOPE_DRIFT'):certificate.check(reseal(p))
        p=copy.deepcopy(self.proof);p['liveRuntime']='SAT'
        with self.assertRaisesRegex(ValueError,'SCOPE_DRIFT'):certificate.check(reseal(p))

    def test_native_witness_mutation(self):
        p=copy.deepcopy(self.proof); first=next(x for x in p['points'] if x['mask']==7)
        first['table']={k:[] for k in first['table']}
        with self.assertRaises(ValueError):certificate.check(reseal(p))
        p=copy.deepcopy(self.proof); row=next(x for x in p['points'] if x['kind']=='indistinguishable')
        row['conflict']['right']=row['conflict']['left']
        with self.assertRaisesRegex(ValueError,'FALSE_CONFLICT'):certificate.check(reseal(p))
        p=copy.deepcopy(self.proof); row=next(x for x in p['points'] if x['mask']==30)
        row['native']['status']='SAT'
        with self.assertRaises(ValueError):certificate.check(reseal(p))

    def test_self_sealed_omission_not_full_cover(self):
        p=copy.deepcopy(self.proof);p['points']=[r for r in p['points'] if r['mask']!=7]
        with self.assertRaises(ValueError):certificate.check(reseal(p))
        # A truthful incomplete certificate is accepted but cannot claim optimum.
        p['tree']=cover.build(N,[27],NEG)
        p['result']=certificate.derive(self.scope,[27],NEG,[],p['tree'],COSTS)
        result=certificate.check(reseal(p))['coverage']
        self.assertEqual(result['status'],'INCOMPLETE');self.assertIsNone(result['cost']['exactOptimum'])
        p['result']['coverage']['cost']['exactOptimum']=4
        with self.assertRaisesRegex(ValueError,'RESULT_DIFFERS'):certificate.check(reseal(p))

    def test_archive_drift(self):
        p=copy.deepcopy(self.proof);p['inputs']=dict.fromkeys(p['inputs'],'0'*64)
        with self.assertRaisesRegex(ValueError,'SCOPE_DRIFT'):certificate.check(reseal(p))


if __name__=='__main__':unittest.main()
