"""Focused mathematical preimage and immutable archive certificate controls."""
from copy import deepcopy
from pathlib import Path
import sys,unittest
from unittest.mock import patch
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT))
from src.symbolic_preimages import core as a,archive as provider,certificate as c

class SymbolicPreimages(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.receipt=c.parse((ROOT/c.PROOF).read_bytes())
    def test_cold_archive(self):
        x=c.check_archive();self.assertTrue(x['checked'])
        self.assertEqual([r['formulaCount'] for r in x['comparisons']],[221,221])
        self.assertEqual([r['finitePointComparisons'] for r in x['comparisons']],[1768,4199])
        self.assertEqual([r['mismatches'] for r in x['comparisons']],[0,0])
        self.assertEqual(x['actualRuntime'],'UNKNOWN');self.assertEqual(x['newActualSourceRows'],0)
        self.assertFalse(x['sourceQualificationReplayedInThisCheck'])
    def test_finite_cofinite_exact_partition_and_witness(self):
        py,ts=provider.providers()
        for p in (py,ts):
            x,y=p.keys[:2];F=a.finite(x);G=a.finite(y);C=a.neg(a.union(F,G))
            self.assertEqual(a.meet(F,G),a.EMPTY);self.assertEqual(a.meet(C,F),a.EMPTY)
            self.assertEqual(a.union(C,a.union(F,G)),a.ALL)
            self.assertEqual(a.minus(a.neg(F),a.neg(G)),G)
            w=p.witness(C);self.assertTrue(p.in_domain(w) and C.has(w) and w not in (x,y))
            self.assertEqual(p.count(C),str(provider.N-2) if p.sort==provider.PY else 'COUNTABLY_INFINITE_ABSTRACT')
    def test_ordered_unknown_and_eager_arrays(self):
        z=self.receipt['controls']['Python'];n=provider.N
        self.assertEqual(z['false-before-missing']['counts'],{'T':'0','F':str(n),'U':'0'})
        self.assertEqual(z['missing-before-false']['counts'],{'T':'0','F':str(n-4),'U':'4'})
        self.assertEqual(z['eager-different-shape']['counts']['U'],'4')
        self.assertEqual(z['guarded-eager-shape']['verdict'],'SAT_CONDITIONAL')
        self.assertEqual(z['eager-contains-known-first']['counts']['U'],'4')
        self.assertEqual(z['same-authorized-message-reads']['counts']['U'],'4')
        t=self.receipt['controls']['TypeScript'];self.assertTrue(t['no-legacy-surrogate-bridge']['rejected'])
        self.assertTrue(t['no-legacy-cross-sort-comparator']['rejected'])
        self.assertEqual(t['type-comparator-gap']['verdict'],'UNKNOWN')
        self.assertEqual(t['gap-behind-false']['verdict'],'SAT_CONDITIONAL')
    def test_open_source_and_new_scope_no_history(self):
        self.assertEqual([r['openRows'] for r in self.receipt['openScopeControls']],[1,2,1])
        self.assertTrue(all(r['wrongScopeIngressRejected'] and not r['promotedRows'] and r['constantFalseUniversalByClosureRule']=='UNKNOWN' for r in self.receipt['openScopeControls']))
        self.assertEqual(self.receipt['unknownDiagnostics'],'AGGREGATED_U_NO_FULL_PER_READ_OCCURRENCE_OR_REASON_LEDGER')
        self.assertEqual(self.receipt['nativeMonitorBridge'],'NOT_QUALIFIED')
        self.assertTrue(all(x['scopeRef']!=x['oldScopeRef'] for x in self.receipt['comparisons']))
    def test_resealed_false_source_or_monitor_evidence(self):
        ops={
          'bad_point_label':lambda p:p['comparisons'][0]['formulaResults'][0]['oldLabels'].__setitem__(0,'U'),
          'false_wide_count':lambda p:p['comparisons'][0]['formulaResults'][0]['wideCounts'].update(T='0'),
          'wrong_scope':lambda p:p['comparisons'][1].update(scopeRef='fake'),
          'erase_unknown':lambda p:p['controls']['Python']['missing-before-false']['counts'].update(U='0'),
          'unknown_rewrite':lambda p:p.update(unknownDiagnostics='FULL_NATIVE_READ_LEDGER'),
          'promote_live':lambda p:p.update(actualRuntime='VERIFIED',mayPromoteLive=True),
          'source_open_promote':lambda p:p['openScopeControls'][0].update(promotedRows=1),
          'forge_tool_pin':lambda p:p['tools'].update({'src/symbolic_preimages/core.py':'0'*64}),
          'source_recheck_claim':lambda p:p.update(sourceQualificationReplayedInThisCheck=True),
          'cross_bridge':lambda p:p.update(nativeMonitorBridge='QUALIFIED'),
        }
        for name,op in ops.items():
            with self.subTest(name=name):
                t=deepcopy(self.receipt);op(t);t.pop('seal');t['seal']=c.digest(t)
                with self.assertRaises((ValueError,AssertionError)):c.check(t)
    def test_fail_closed_pins_parser_and_input_scope(self):
        n='experiments/safe-int/receipts/proof.json'
        with patch.dict(provider.PINS,{n:'0'*64}):
            with self.assertRaises(AssertionError):provider.pinned(n)
        for raw in (b'{"a":1,"a":2}',b'{"a":1.0}',b'{"a":NaN}'):
            with self.assertRaises(ValueError):c.parse(raw)
        q=deepcopy(self.receipt);q['seal']='0'*64
        with self.assertRaisesRegex(ValueError,'SYMBOLIC_PREIMAGE_SEAL'):c.check(q)

if __name__=='__main__':unittest.main()
