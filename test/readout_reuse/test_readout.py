import copy,json,sys,tempfile,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from src.readout_reuse import admission,case,chain,reuse,certificate
from src.feedback.runtime import ROOT,sha,digest


class TestReadout(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.old,cls.cert,cls.new,cls.L,cls.scope,cls.wave,cls.reference,cls.comp=certificate.admitted()
        cls.accepted=reuse.accept(cls.old,cls.cert)
        cls.struct=chain.factor(cls.L,cls.new)
        cls.tree=chain.tree(cls.L,cls.struct['jointOrder'])
        cls.projection=staticmethod(lambda value:value[-1])

    def test_actual_alternative_and_tight_but_mixed_original(self):
        result=reuse.verify(self.old,self.cert,self.new,self.tree,self.accepted,self.projection)
        self.assertEqual((result['candidate']['worst'],result['candidate']['total'],result['freshLowerNodes']),(9,1022,0))
        self.assertEqual(result['tightPath']['uniqueProofNodes'],19)
        prior=reuse.audit(self.new,self.cert['policy'],diagnostic=True)
        self.assertEqual(len(prior['mixedLeaves']),2)
        self.assertEqual(reuse.tight(self.old,self.cert,self.cert['policy'])['uniqueProofNodes'],19)
        # Relabel leaves of the original transcript as far as possible. One
        # arbitrary label cannot resolve the actual mixed leaves.
        adaptive,_=admission.native()
        def relabel(t,rows):
            if set(t)=={'act'}:return {'act':rows[0]['allowed'][0]}
            f=t['read']; groups={}
            for r in rows:groups.setdefault(adaptive.atom(r['obs'][f]),[]).append(r)
            return {'read':f,'if':{k:relabel(t['if'][k],v) for k,v in groups.items()}}
        with self.assertRaisesRegex(ValueError,'MIXED_JOINT_LEAF'):
            reuse.verify(self.old,self.cert,self.new,relabel(self.cert['policy'],self.new['rows']),self.accepted,self.projection)

    def test_native_token_modification_and_missing_children(self):
        with self.assertRaisesRegex(ValueError,'UNCHECKED_OR_CHANGED'):
            reuse.verify(self.old,{**self.cert,'mass_total_cost':999},self.new,self.tree,self.accepted,self.projection)
        with self.assertRaisesRegex(ValueError,'UNCHECKED_OR_CHANGED'):
            reuse.verify(self.old,self.cert,self.new,self.tree,self.accepted.game,self.projection)
        t=copy.deepcopy(self.tree);del t['if'][next(iter(t['if']))]
        with self.assertRaisesRegex(ValueError,'BRANCH_COVERAGE'):
            reuse.verify(self.old,self.cert,self.new,t,self.accepted,self.projection)

    def test_changed_common_scope(self):
        changed=[({**self.new,'cost':{**self.new['cost'],'active':2}},'PRICE_DRIFT'),
                 ({**self.new,'qualification':'changing-cut'},'CHANGING_OR_INCOMPLETE_CUT'),
                 ({**self.new,'binding':{**self.new['binding'],'domainSHA':'changed'}},'SOURCE_SCOPE_DRIFT'),
                 ({**self.new,'rows':self.new['rows'][:-1]},'SUPPORT_DRIFT')]
        for g,reason in changed:
            with self.assertRaisesRegex(ValueError,reason):reuse.bind(self.old,g,self.projection)
        with self.assertRaisesRegex(ValueError,'NOT_REFINEMENT'):reuse.bind(self.old,self.new,lambda x:x[0])
        g=copy.deepcopy(self.new);r=g['rows'][0];r['obs']['active']=0 if not r['obs']['active'] else 1
        with self.assertRaisesRegex(ValueError,'ROW_OBSERVATION_DRIFT'):reuse.bind(self.old,g,self.projection)

    def test_correlated_mass_and_nonnested_refusals(self):
        correlated={**self.new,'rows':[{**r,'mass':1+31*int(r['obs']['state_task_running'] and r['obs']['preview_running'])+16*int(r['obs']['scope_pending'])} for r in self.new['rows']]}
        with self.assertRaisesRegex(ValueError,'MASS_DRIFT'):reuse.bind(self.old,correlated,self.projection)
        with self.assertRaisesRegex(ValueError,'NONPRODUCT_MASS'):chain.factor(self.L,correlated)
        with self.assertRaisesRegex(ValueError,'NONNESTED'):chain.blocks([self.L[0],{k:v for k,v in self.L[1].items() if k!='active'}])
        with self.assertRaisesRegex(ValueError,'NONNESTED'):chain.blocks([self.L[0],{**self.L[1],'active':False}])
        d=admission.data(admission.BASE+'shadow-domain.json.gz');ir=d['cases']['shadow_scope']['ir']
        with self.assertRaisesRegex(ValueError,'NOT_PURE'):chain.literals({**ir,'effects':['hypothetical']})

    def test_price_and_cross_language_product(self):
        self.assertEqual(self.struct['jointTotal'],'1022')
        g={**self.new,'cost':{**self.new['cost'],'active':2}}; f=chain.factor(self.L,g)
        self.assertEqual((f['worst'],f['lastTotal'],f['jointTotal'],f['free']),(10,'1024','1030',False))
        wave=case.wave(self.wave)['cases'];self.assertEqual(wave['equalPrice']['factor']['mass'],2**80)
        self.assertEqual(wave['equalPrice']['factor']['deltaMean'],'32984408356843/144115188075855872')
        self.assertEqual(wave['higherExtraPrice']['factor']['deltaMean'],'0')

    def test_source_drift_and_absent_path(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td); p=root/'one';p.write_bytes(b'a');pins={'one':{'sha256':sha(b'a')},'absent':{'status':'absent'}}
            self.assertEqual(admission.source_status(root,pins)['status'],'EXACT_ARCHIVE_BYTES_ONLY')
            (root/'absent').mkdir();self.assertEqual(admission.source_status(root,pins)['status'],'UNQUALIFIED_ARCHIVE_DRIFT')
            p.write_bytes(b'b');r=admission.source_status(root,pins);self.assertFalse(r['mayPromoteLive'])
            self.assertEqual(r['status'],'UNQUALIFIED_ARCHIVE_DRIFT')

    def test_self_seal_scope_cannot_promote(self):
        receipt=json.loads((ROOT/'experiments/readout-reuse/receipts/proof.json').read_bytes())
        for k,v in [('mayPromoteLive',True),('liveRuntime','SAT'),('scope',{**receipt['scope'],'snapshot':'mutable'})]:
            p={**receipt,k:v};p['seal']=digest({k:v for k,v in p.items() if k!='seal'})
            with self.assertRaisesRegex(ValueError,'READOUT_SCOPE_DRIFT'):certificate.check(p)


if __name__=='__main__':unittest.main()
