"""Fixed archive G evaluator: baseline proof files only, no old goal calculation."""
import unittest,json,tempfile
from pathlib import Path
from copy import deepcopy
from contextlib import ExitStack
from unittest.mock import patch
from src.feedback.runtime import ROOT,canonical,digest
from src.assessment import raw_wave_pair as source
from src.assessment.wave_goal_projection import generated as g,generated_terms as gt,core,certificate as old,joint_atoms as atoms
from src.assessment import wave_chain_roster as native

E=ROOT/'experiments/assessment-wave-generated'
O=ROOT/'experiments/assessment-wave-projection'
J=ROOT/'experiments/assessment-wave-joint'
def read(p):return json.loads(p.read_bytes())
def result_map(proof):return {x['id']:x for x in proof['requirements']}

def deny(st,owner,names):
    for k in names:st.enter_context(patch.object(owner,k,side_effect=AssertionError('forbidden legacy/current route '+k)))

class Generated(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Independently preserved prior exact results before faulting old
        # formula engines. No source qualification invocation in this test.
        cls.old={('scalar',mode):read(O/'receipts'/f'{mode}-proof.json') for mode in ('full','weighted')}
        cls.old.update({('ordered',mode):read(J/'receipts'/f'{mode}-proof.json') for mode in ('full','weighted')})
        with ExitStack() as st:
            deny(st,source,['native_call','check_qualification'])
            cls.arc=g.replay_archive()

    def guard(self):
        st=ExitStack()
        deny(st,source,['native_call','check_qualification'])
        deny(st,core,['_values','certify','_group_compiled','_decision_groups','_finalize','calculate'])
        deny(st,atoms,['calculate','certify_frame'])
        return st

    def req(self,suite='scalar',mode='full'):
        r=read(E/'requests'/f'{mode}.json')
        r['requirements']=[x for x in r['requirements'] if (x['projection']==g.BASE)==(suite=='scalar')]
        return r
    def compare(self,new,suite,mode):
        previous=self.old[(suite,mode)];baseline=result_map(previous)
        oldbase=previous['carrierCertificate' if suite=='scalar' else 'baseCarrierCertificate']
        self.assertEqual([{k:r[k] for k in ('key','weight','pointRefs')} for r in new['baseCarrierCertificate']['memberRows']],oldbase['members'])
        for x in new['requirements']:
            y=baseline[x['id']]
            if y['status']=='REFINEMENT_REQUIRED':
                self.assertEqual(x['status'],y['status'])
                self.assertEqual((x['phase'],x['unqualifiedRead']),(y['phase'],y['unqualifiedRead']))
            else:
                self.assertEqual(x['status'],'CONDITIONAL_ARCHIVED_READOUT')
                a,b=x['result'],y['result']
                self.assertEqual(x['readout']['classifications'],y['readout']['classifications'],x['id'])
                if suite=='ordered' and 'jointAtomCertificate' in y:
                    newc=x['orderedAtomCertificate'];oldc=y['jointAtomCertificate']
                    self.assertEqual([{k:t[k] for k in ('baseCell','members')} for t in newc['selectedCompletedObligations']],
                                     [{k:t[k] for k in ('baseCell','members')} for t in oldc['selectedCompletedObligations']])
                    actual=sorted([{'stateRef':v['binding']['beforeStateRef'],**{k:v[k] for k in ('beforeVectorRef','value','consumingPoints')}}
                                   for v in newc['stateMembership']],key=lambda x:x['stateRef'])
                    self.assertEqual(actual,oldc['stateMembership'])
                if mode=='full':self.assertEqual(a,b,x['id'])
                else:self.assertEqual({k:v for k,v in a.items() if k!='pointMembershipCertificateRef'},
                    {k:v for k,v in b.items() if k!='pointMembershipCertificateRef'},x['id'])

    def test_six_exact_3024_points_and_weighted_no_legacy_or_expansion(self):
        with self.guard():
            a=g.derive(self.req(),self.arc)
            self.compare(a,'scalar','full')
            # Weighted path does not call original evidence expansion (which
            # could conceal per-point work). Same source proof/roster identity.
            with patch.object(core,'expand',side_effect=AssertionError('hidden FULL expansion')):
                b=g.derive(self.req(mode='weighted'),self.arc)
            self.compare(b,'scalar','weighted')
        self.assertEqual(sum(sum(x['readout']['weightedCounts'].values()) for x in a['requirements']),3024)
        self.assertEqual(a['baseCarrierCertificate']['seal'],b['baseCarrierCertificate']['seal'])
        self.assertEqual((a['currentSourceVerifierInvocations'],a['actualRuntime']),(0,'UNKNOWN'))
        self.assertEqual(len(a['baseCarrierCertificate']['generatedRoleCells']),16)
        for x in b['requirements']:
            self.assertNotIn('classified',x['result'])
            self.assertEqual(x['result']['pointEvidence'],'NOT_EXPANDED_REQUEST_FULL_FOR_ORIGINAL_WITNESS_AND_GAP_DETAILS')

    def test_combined_goal_source_handle_same_proof_and_no_legacy(self):
        req=read(E/'requests/full.json')
        with self.guard():
            p=g.derive(req,self.arc)
        self.assertEqual(len(p['requirements']),15)
        self.assertEqual(sum(sum(x['readout']['weightedCounts'].values()) for x in p['requirements']),15*504)
        split={**p,'requirements':p['requirements'][:6]};self.compare(split,'scalar','full')
        self.compare({**p,'requirements':p['requirements'][6:]},'ordered','full')

    def test_generated_branch_residuals_and_open_continuation(self):
        with self.guard():
            x=result_map(g.derive(self.req(),self.arc))
        expected={'value':False,'reason':None}
        for id in ('g1-admitted','g1-required-slot0','g1-attempt-slot0','g2-local'):
            a=x[id]['readout']['forbidden']['generatedResiduals']
            self.assertEqual(a['allEnteredBranchesSameConstant'],expected)
            self.assertTrue(a['sourceGuardResponseFrameEvidenceStillRequired'])
            self.assertTrue(all(not z['residualRoles'] and not z['remainingSufficientValueFacts'] for z in a['rows']))
        g2=x['g2-local']['readout']['forbidden']['generatedResiduals']
        self.assertEqual({x['branch'] for x in g2['rows']},{'zero','nonzero'})
        allpos=x['g1-all-positive']['readout']['forbidden']['generatedResiduals']
        self.assertIsNone(allpos['allEnteredBranchesSameConstant'])
        self.assertEqual({z['branch']:z['constantValueAndDiagnostic']['value'] for z in allpos['rows']},{'zero':False,'nonzero':True})
        g3=x['g3-repeat'];self.assertEqual(g3['readout']['forbidden']['notEvaluated'],'NO_ENTERED_TARGET_COMPLETION')
        self.assertTrue(all(p['generatedReturn'] is True and p['knownPrefixMethodClock']==2 and p['requestedTargetCompletedClock'] is None
            for p in g3['readout']['forbidden']['parentPrefixFilter']))
        rows=[r for r in g3['result']['classified'] if r['classification']=='OPEN_CONTINUATION']
        self.assertEqual(len(rows),104);self.assertTrue(all(r['completedClock'] is None and
             r['knownCompletedPrefix']['completedClock']==2 and r['predicateEvaluated'] is False for r in rows))

    def test_stage79_all_real_goal_variants_exact_full_weighted_and_unsupported(self):
        # All fifteen previous variants, even deferred/unsupported ones.
        req=self.req('ordered')
        req['requirements']=[{'id':x['id'],'projection':x['atom'],'requirement':x['requirement']}
             for x in read(J/'requests/full.json')['requirements']]
        with self.guard():
            a=g.derive(req,self.arc);self.compare(a,'ordered','full')
            req['evidenceMode']='WEIGHTED'
            with patch.object(core,'expand',side_effect=AssertionError('hidden FULL expansion')):
                b=g.derive(req,self.arc)
            self.compare(b,'ordered','weighted')
        x=result_map(a)
        cert=x['member-B-all']['orderedAtomCertificate']
        self.assertEqual((cert['additionalIdentityStateReads'],cert['transferredMemberPointCount'],cert['constantAtomPoints']),(96,192,160))
        self.assertEqual(len({canonical(o['binding']) for o in cert['stateMembership']}),96)
        self.assertEqual(len({q['pointRef'] for o in cert['stateMembership'] for q in o['consumingPoints']}),192)
        for id in ('joint-neq-all','joint-neq-nonclear-slot0','joint-neq-clear-slot0','member-B-clear','member-typed-impossible'):
            self.assertEqual(x[id]['orderedAtomCertificate']['additionalIdentityStateReads'],0)
        for id in ('unsupported-index','unsupported-selector','unsupported-pair-shape'):
            self.assertEqual(x[id]['status'],'REFINEMENT_REQUIRED')
            self.assertTrue(x[id]['noMonitorDecision'])
        self.assertEqual(x['repeat-does-not-evaluate']['readout']['forbidden']['monitorCalls'],0)

    def test_no_completed_target_no_atom_evaluation_but_conservative_syntax_when_entered(self):
        req=deepcopy(self.req());a=req['requirements'][0]['requirement']
        a['forbidden']=['and',['lit',False],['read','afterPrefix','final','retired',0]]
        req['requirements']=req['requirements'][:1]
        with self.guard():
            x=g.derive(req,self.arc)['requirements'][0]
            self.assertEqual(x['status'],'REFINEMENT_REQUIRED')
            a['where']=['lit',False]
            x=g.derive(req,self.arc)['requirements'][0]
            self.assertEqual(x['readout']['forbidden']['notEvaluated'],'NO_ENTERED_TARGET_COMPLETION')
            self.assertEqual(x['result']['primaryStatus'],'UNKNOWN')
        # Unknown/dynamic membership operand is not assumed false even if
        # vector would be empty. Only recognized typed literal supplied.
        req=self.req('ordered');req['requirements']=req['requirements'][:1]
        req['requirements'][0]['projection']=g.MEMBER
        req['requirements'][0]['requirement']['forbidden']=['contains',['read','afterPrefix','final','retired'],['read','outcome','missing']]
        with self.guard():self.assertEqual(g.derive(req,self.arc)['requirements'][0]['status'],'REFINEMENT_REQUIRED')

    def test_mutated_generated_scope_terms_guard_and_parent_point_rejected(self):
        for mutation in ('owner','scope','ret','guard','point','literal'):
            arc=deepcopy(self.arc);p=arc.G['derivation']['composed'][0]
            if mutation=='owner':arc.G['derivation']['context']['ownerRef']='OTHER'
            elif mutation=='scope':p['proofSupport']['parentScopeRef']='OTHER'
            elif mutation=='ret':p['roleMap']['returnBool']=['lit',False]
            elif mutation=='guard':p['guard']=['lit',True]
            elif mutation=='point':arc.G['comparison']['matchedRowRefs'][0]['middleStateRef']='OTHER'
            else:p['roleMap']['methodClock']=['lit',7]
            arc.G['seal']=digest({k:v for k,v in arc.G.items() if k!='seal'})
            with self.guard(),self.assertRaises(ValueError):g.basis(arc)
        req=self.req();req['qualificationRequest']['caller']['id']='another caller'
        with self.guard(),self.assertRaisesRegex(ValueError,'GENERATED_ORIGINAL_SOURCE_REQUEST'):g.derive(req,self.arc)

    def test_same_nonempty_cannot_mix_worlds_and_member_term_cannot_use_unbound_array(self):
        b=g.basis(self.arc);assert b.identity['scopeRef']==self.arc.relation['scopeRef']
        # Symbolic tokens are not physical arrays nor unqualified aliases.
        with self.assertRaisesRegex(ValueError,'GENERATED_SCALAR_EQ'):
            gt.read(['eq',['orderedInput','retired'],['orderedInput','retired']],{'b':True})
        with self.assertRaisesRegex(ValueError,'GENERATED_ORDERED_PORT'):
            gt.read(['isEmpty',['orderedInput','otherOwnerRetired']],{'b':True})
        with self.assertRaises(gt.NeedsMember):
            gt.read(['containsLiteral',['orderedInput','retired'],['var','literal']],{'b':True},'B',True)
        self.assertFalse(gt.read(['containsLiteral',['orderedInput','retired'],['var','literal']],{'b':True},True,True))
        self.assertFalse(gt.read(['containsLiteral',['orderedEmpty'],['var','literal']],{},'B',True))
        with self.assertRaisesRegex(ValueError,'GENERATED_LITERAL_NOT_QUALIFIED'):
            gt.read(['containsLiteral',['orderedEmpty'],['var','literal']],{})

    def test_resealed_candidate_not_checked_and_bounded_fixed_archive_intake(self):
        req=self.req(mode='weighted')
        with self.guard():
            p=g.derive(req,self.arc);p['requirements'][0]['result']['primaryStatus']='UNSAT'
            p['seal']=digest({k:v for k,v in p.items() if k!='seal'})
            with self.assertRaisesRegex(ValueError,'GENERATED_PROOF_REPLAY'):g.check(req,p)
        with tempfile.TemporaryDirectory() as td:
            root=Path(td);f=root/g.G;f.parent.mkdir(parents=True)
            forged=deepcopy(self.arc.G);forged['derivation']['composed'][0]['roleMap']['returnBool']=['lit',False]
            forged['seal']=digest({k:v for k,v in forged.items() if k!='seal'})
            f.write_text(canonical(forged)+'\n')
            with patch.object(g,'ROOT',root),self.assertRaisesRegex(ValueError,'GENERATED_FIXED_DRIFT'):g.fixed(g.G)
            x=root/'x';x.write_bytes(b'0123456789');link=root/'link';link.symlink_to(x)
            with self.assertRaisesRegex(ValueError,'GENERATED_INPUT_BOUND'):g.bounded(x,4)
            with self.assertRaisesRegex(ValueError,'GENERATED_INPUT_BOUND'):g.load_doc(link,128)
            with self.assertRaisesRegex(ValueError,'GENERATED_INPUT_FILE_REQUIRED'):g.load_doc('-',128)

if __name__=='__main__':unittest.main()
