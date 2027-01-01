"""Focused route/presentation controls; verified original archived owner only."""
import copy,json,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
from src.assessment import actionable,entry_catalog
from src.feedback.runtime import ROOT,digest,canonical
from scripts import sbs_current

OLD=ROOT/'experiments/assessment-entry'
STORY=ROOT/'experiments/assessment'
def load(p):return json.loads(p.read_bytes())

def legacy(name):
    req=load(STORY/'requests'/f'{name}.json')
    return {'format':'sbs.assessment-entry/1','provider':'STORYBOOK_COMMAND_ARCHIVE','nativeRequest':req}
def verify_archive(name):
    q=load(OLD/'requests'/f'{name}.json');p=load(OLD/'receipts'/f'{name}-proof.json')
    r=entry_catalog.check(q,p)
    return q,p,r
def issue(q):
    p=entry_catalog.issue(q);r=entry_catalog.summary(p)
    return q,p,r


class Actionable(unittest.TestCase):
    def view(self,q,p,r,case):
        before=canonical(r);v=actionable.present(q,p,r)
        self.assertEqual(canonical(r),before)
        self.assertEqual({k:x for k,x in v.items() if k!='actionable'},r)
        self.assertEqual(v['actionable']['parentEntrySeal'],p['seal'])
        self.assertEqual(v['actionable']['nativeProofRef'],p['nativeProofRef'])
        self.assertFalse(v['actionable']['actualProbeAuthorized'])
        frozen=load(ROOT/'experiments/assessment-actionable/receipts/views.json')
        expected=next(x for x in frozen['records'] if x['case']==case)
        self.assertEqual(expected['request'],q)
        self.assertEqual(expected['view'],v['actionable'])
        return v['actionable']

    def test_old_archive_two_stages_and_no_lookahead(self):
        for n,oldstate in [('storybook-policy',0),('storybook-unrestricted',1)]:
            with self.subTest(n=n):
                q,p,r=verify_archive(n);v=self.view(q,p,r,n);a,b=v['stages']
                self.assertEqual(a['sourceStage'],oldstate)
                self.assertEqual(a['semanticSupport']['minimumUnitCount'],1)
                self.assertEqual(a['conditionalAdmissibleSuccessUnits'],1)
                self.assertIsNone(a['minimumAdmissibleTotalUnits'])
                self.assertEqual(a['route'],'MATCHED_APPROVED_ARCHIVE_ONLY')
                self.assertEqual(a['perspective'],'HISTORICAL_PRE_ADMISSION')
                self.assertEqual(a['evidenceOutcome'],'ARCHIVED_REBIND_CHECKED_BY_OWNER')
                self.assertEqual(a['afterAcquisitionStatus'],'SAT')
                self.assertEqual(b['route'],'STOP_CONDITIONAL_PROVED')
                self.assertEqual(b['minimumAdmissibleTotalUnits'],0)
                self.assertIsNone(b['selectedTarget'])
                # Isolated prospective stage function receives no successor proof or result.
                req=q['nativeRequest'];raw=actionable._stage_view(r['report']['stages'][0],
                      p['nativeProof']['proofs'][0],req['source'],req['requirement'])
                self.assertEqual(raw['semanticSupport'],a['semanticSupport'])
                self.assertEqual(raw['evidenceOutcome'],'UNREACHED')
                self.assertIsNone(raw['afterAcquisitionStatus'])
                if n=='storybook-policy':
                    self.assertEqual(r['report']['stages'][1]['certificate']['unrestricted']['status'],'UNKNOWN')

    def test_unmatched_and_no_approved_next(self):
        for n,expect in [('unmatched-next','STOP_UNKNOWN_NEXT_NOT_MATCHED'),('no-advance','STOP_UNKNOWN_NO_APPROVED_NEXT')]:
            q,p,r=issue(legacy(n));v=self.view(q,p,r,n)['stages'][0]
            self.assertEqual(v['route'],expect)
            self.assertEqual(v['semanticSupport']['minimumUnitCount'],1)
            self.assertIsNone(v['selectedTarget'])
            self.assertIsNone(v['minimumAdmissibleTotalUnits'])
            self.assertEqual(v['evidenceOutcome'],'UNREACHED')

    def test_exact_grouped_support_both_and_early_open(self):
        q=legacy('no-advance');q['nativeRequest']['requirement']['always']=['abort-A','abort-B']
        q,p,r=issue(q);v=self.view(q,p,r,'both-h2')['stages'][0]
        self.assertEqual(v['semanticSupport']['minimumUnitCount'],2)
        self.assertEqual(len(v['semanticSupport']['families']),1)
        q=legacy('no-advance');q['nativeRequest']['requirement'].update(H=3,due=3)
        q,p,r=issue(q);v=self.view(q,p,r,'early-open')['stages'][0]
        self.assertEqual(v['primaryStatus'],'UNKNOWN')
        self.assertEqual(v['semanticSupport'],{'kind':'CANDIDATE_ONLY','reason':'EARLIER_OPEN_CONTINUATION_NOT_QUALIFIED','minimumUnitCount':None})

    def test_decisive_before_support_and_known_bad(self):
        for h,status,route in [(1,'SAT','STOP_CONDITIONAL_PROVED'),(3,'UNSAT','STOP_CONDITIONAL_REFUTED')]:
            q=legacy('no-advance');q['nativeRequest']['requirement']['H']=h
            q,p,r=issue(q)
            with patch.object(actionable,'_terminal_support',side_effect=AssertionError('must stop first')):
                v=self.view(q,p,r,'zero-need-h1' if h==1 else 'upper-loss-h3')['stages'][0]
            self.assertEqual((v['primaryStatus'],v['route']),(status,route))
            self.assertEqual(v['minimumAdmissibleTotalUnits'],0)
            self.assertIsNone(v['selectedTarget'])
            self.assertEqual(v['candidatePoints'],[])
            if status=='UNSAT':self.assertEqual(v['decisionProofPort'],'guarantee.upper.loss')

    def test_incompatible_bindings_rejected(self):
        q,p,r=verify_archive('storybook-policy')
        for field in ('sourceRequestRef','independentRequirementRef','primaryStatus'):
            fake=copy.deepcopy(r);fake['report'][field]='bad'
            with self.assertRaisesRegex(ValueError,'ACTIONABLE_VERIFIED_OWNER_BINDING'):actionable.present(q,p,fake)
        st=copy.deepcopy(r['report']['stages'][0]);nat=p['nativeProof']['proofs'][0];n=q['nativeRequest']
        for mutation in ('point','source_alias','scope','clock','primary','authorization','frontier'):
            S=copy.deepcopy(st);Q=copy.deepcopy(n['requirement']);g=S['gapPlan'];z=g['candidatePoints'][0]['point']
            if mutation=='point':g['candidatePoints'][0]['pointRef']='bad'
            elif mutation=='source_alias':z['sourceStateId']='state_2';g['candidatePoints'][0]['pointRef']=digest(z)
            elif mutation=='scope':z['semanticRef']='bad';g['candidatePoints'][0]['pointRef']=digest(z)
            elif mutation=='clock':Q['clock']='SERIAL_METHOD_COMPLETION'
            elif mutation=='primary':S['certificate']['primaryStatus']='SAT'
            elif mutation=='authorization':z['actualProbeAuthorized']=True;g['candidatePoints'][0]['pointRef']=digest(z)
            elif mutation=='frontier':g['candidatePoints'][0]['contexts'][0]['word']=['start-B','abort-B']
            with self.subTest(mutation=mutation),self.assertRaisesRegex(ValueError,'ACTIONABLE_'):
                actionable._stage_view(S,nat,n['source'],Q)

    def test_current_route_exact_once_and_scope(self):
        qpath=str(OLD/'requests'/'storybook-policy.json');ppath=str(OLD/'receipts'/'storybook-policy-proof.json')
        q=load(Path(qpath));p=load(Path(ppath))
        argv=['sbs_current.py','verify','--request',qpath,'--proof',ppath]
        with patch('sys.argv',argv),patch.object(entry_catalog,'check',wraps=entry_catalog.check) as owner:
            report=sbs_current.main();owner.assert_called_once()
        with patch('sys.argv',argv+['--actionable']),patch.object(entry_catalog,'check',wraps=entry_catalog.check) as owner:
            extra=sbs_current.main();owner.assert_called_once()
        self.assertEqual({k:v for k,v in extra.items() if k!='actionable'},report)
        with patch('sys.argv',argv+['--actionable']),patch.object(entry_catalog,'check',side_effect=ValueError('REJECTED')),patch.object(actionable,'present') as present:
            with self.assertRaisesRegex(ValueError,'REJECTED'):sbs_current.main()
            present.assert_not_called()
        argv=['sbs_current.py','assess','--request',qpath,'--actionable']
        with patch('sys.argv',argv),patch.object(entry_catalog,'issue',wraps=entry_catalog.issue) as owner,patch.object(entry_catalog,'check') as check:
            extra=sbs_current.main();owner.assert_called_once();check.assert_not_called()
        self.assertEqual(extra['actionable']['primaryStatus'],'SAT')
        with tempfile.TemporaryDirectory() as td:
            bad=Path(td)/'bad.json';bad.write_text(json.dumps({'format':'sbs.assessment-current-batch/1','provider':'PYTHON_CURRENT_RAW_CALL'}))
            with patch('sys.argv',['sbs_current.py','assess','--request',str(bad),'--actionable']),patch.object(entry_catalog,'issue') as owner:
                with self.assertRaisesRegex(ValueError,'CURRENT_ACTIONABLE_SCOPE'):sbs_current.main()
                owner.assert_not_called()


if __name__=='__main__':unittest.main()
