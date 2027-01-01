import copy,json,unittest
from src.certificate_dag import ports,dag,ocr,aggregates,certificate
from src.feedback.runtime import ROOT,digest


class CertificateDAGTests(unittest.TestCase):
    def test_cold_source_and_aggregate(self):
        p=json.loads((ROOT/'experiments/certificate-dag/receipts/proof.json').read_text())
        _,o=certificate.ocr_chain(p['ocr'],with_cold=True)
        _,a=certificate.aggregates_chain(p['aggregates'],with_cold=True)
        self.assertEqual([v['closedWordCount']['value'] for v in o],[None,1,1])
        self.assertEqual([len(v['work']['reused']) for v in o],[0,3,6])
        self.assertEqual(a[5]['maxWitness']['value']['lowerWitness'],'d')
        self.assertEqual(a[6]['andWitness']['value'],{'refuting':'d'})
        # Independent simple declared-universe aggregate comparison.
        for r,ref in zip(aggregates.fixtures(),a):
            values=list(r['cells'].values())
            mx=[c[0] for c in values if c[0] is not None]
            sm=[c[1] for c in values if c[1] is not None]
            q=[c[2] for c in values]
            lo=max(mx,default=None);complete=r['complete'] and bool(values)
            self.assertEqual(ref['max']['value'],[lo,lo if complete and len(mx)==len(values) else None])
            self.assertEqual(ref['sum']['value'],[sum(sm),sum(sm) if complete and len(sm)==len(values) else None])
            self.assertIs(ref['and']['value'],False if False in q else True if complete and all(q) else None)

    def test_polarity_and_missing(self):
        s={'source':'A','clock':'a'}
        q=lambda k,v=None,known=True:ports.port(k,s,v,known=known)
        self.assertTrue(ports.entails(q('EXACT_INT',6),q('LOWER_INT',5)))
        self.assertTrue(ports.entails(q('UPPER_INT',3),q('UPPER_INT',5)))
        self.assertFalse(ports.entails(q('LOWER_INT',6),q('EXACT_INT',6)))
        self.assertFalse(ports.entails(q('UPPER_INT',3),q('UPPER_INT',2)))
        self.assertFalse(ports.entails(q('BOOL',known=False),q('BOOL',False)))
        self.assertFalse(ports.entails(ports.port('EXACT_INT',{'source':'B','clock':'a'},6),q('LOWER_INT',5)))
        self.assertEqual(ports.select(q('LOWER_INT',4),('LOWER_INT',5))['status'],'UNKNOWN')
        with self.assertRaises(ValueError):ports.port('BOOL',s,0)
        with self.assertRaises(ValueError):ports.port('BOOL',s,False,known=False)

    def test_directional_select_and_current_rebinding(self):
        s={'source':'declared','clock':'command'}
        def p(v,epoch):
            return {'p':dag.primitive({'lower':ports.port('LOWER_INT',s,v)}, {'currentEpoch':epoch})}
        rules=(dag.Rule('consumer',(('p','lower',('LOWER_INT',5)),),(('claim','LOWER_INT'),),lambda x:{'claim':x}),)
        a=dag.issue({'epoch':0},p(5,0),rules)
        b=dag.issue({'epoch':1},p(6,1),rules,a)
        self.assertEqual(b.receipt['work']['reused'],['consumer'])
        self.assertNotEqual(a.records['consumer']['ref'],b.records['consumer']['ref'])
        self.assertNotEqual(a.records['consumer']['providers'],b.records['consumer']['providers'])
        c=dag.issue({'epoch':2},p(4,2),rules,b)
        self.assertEqual(c.receipt['work']['rebuilt'],['consumer'])
        self.assertEqual(c.records['consumer']['ports']['claim']['status'],'UNKNOWN')
        # A captured side-condition of a rule is part of the rulebook.
        altered=(dag.Rule('consumer',rules[0].inputs,rules[0].outputs,rules[0].evaluate,{'clock':'changed'}),)
        with self.assertRaises(ValueError):dag.issue({'epoch':3},p(6,3),altered,b)
        cyclic=(dag.Rule('consumer',(('consumer','claim','LOWER_INT'),),(('claim','LOWER_INT'),),lambda x:{'claim':x}),)
        with self.assertRaises(ValueError):dag.issue({'epoch':3},p(6,3),cyclic)

    def test_contributor_deletion_and_universe(self):
        cases=aggregates.fixtures()
        old=aggregates.issue(cases[4]);fresh=aggregates.issue(cases[5],old)
        self.assertEqual(fresh.receipt['changedContributors'],['c'])
        bad=copy.deepcopy(fresh.receipt);bad['index']['maxBuckets']=old.receipt['index']['maxBuckets']
        with self.assertRaises(ValueError):aggregates.check(cases[5],bad,old)
        malformed=copy.deepcopy(cases[5]);malformed['universe'].append('missing')
        with self.assertRaises(ValueError):aggregates.issue(malformed,old)
        open_u=aggregates.issue(cases[-1])
        self.assertEqual(aggregates.exports(open_u)['max']['value'],[4,None])
        self.assertEqual(aggregates.exports(open_u)['and']['status'],'UNKNOWN')

    def test_full_key_glue_and_old_binding_refused(self):
        base,initial,inputs=ocr.extract()
        _,prim=inputs[1];a=ocr.complete(prim['first']['ports']['row'])['claim'];b=ocr.complete(prim['second']['ports']['row'])['claim']
        q=ocr.join(base,initial,a,b)
        self.assertEqual(q['count']['value'],1)
        wrong=copy.deepcopy(b);wrong['value']['before']['OCR_ENGINE']=None
        with self.assertRaises(ValueError):ocr.join(base,initial,a,wrong)
        wrong=copy.deepcopy(b);wrong['scope']['actor']='external responses selectable'
        with self.assertRaises(ValueError):ocr.join(base,initial,a,wrong)
        # The new qualified prefix may have equal value, old row identity
        # still cannot be asserted as active at the new stage.
        old=inputs[0][1]['first']['ports']['rowBinding']
        with self.assertRaises(ValueError):ocr.join_replay(q['count'],q['glue'],old,prim['second']['ports']['rowBinding'])

    def test_self_seal_stale_witness(self):
        p=json.loads((ROOT/'experiments/certificate-dag/receipts/proof.json').read_text())
        a,b=p['ocr'][0]['nodes']['prefixReplay'],p['ocr'][1]['nodes']['prefixReplay']
        b['ports']=copy.deepcopy(a['ports'])
        b['ref']=digest({k:v for k,v in b.items() if k!='ref'})
        p['seal']=digest({k:v for k,v in p.items() if k!='seal'})
        with self.assertRaises(ValueError):certificate.check(p)


if __name__=='__main__':unittest.main()
