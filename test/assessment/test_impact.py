import copy,json
from pathlib import Path
from unittest import TestCase,main
from src.assessment import impact
from src.feedback.runtime import digest

ROOT=Path(__file__).resolve().parents[2];BASE=ROOT/'experiments/assessment-impact'
def req(n):return json.loads((BASE/'requests'/f'{n}.json').read_text())
def proof(n):return json.loads((BASE/'receipts'/f'{n}-proof.json').read_text())
def report(n):
    p=impact.issue(None if n=='baseline' else req(n))
    return p['report']


class ImpactPlan(TestCase):
    def test_fixed_roster_exact_no_native_recheck(self):
        r=report('baseline')
        self.assertEqual((r['registeredProviders'],r['registeredCertificates'],r['uniqueFixedFiles']),(3,9,113))
        self.assertEqual(r['counts'],{'UNCHANGED_EXACT_PINNED_ARCHIVE':9})
        self.assertFalse(r['semanticProofReuseClaim'])
        self.assertFalse(r['nativeReverificationPerformed'])
        self.assertTrue(all(c['actualArchiveIdentityVerified'] and c['actualRequestArtifactVerified'] for c in r['cases']))
    def test_python_and_ts_scope_invalidation(self):
        for name,provider,n in [('python-source-change',impact.PROVIDERS[1],2),('typescript-extension-change',impact.PROVIDERS[2],5)]:
            r=report(name);bad=[c for c in r['cases'] if c['recordStatus']=='WITHDRAW_CURRENT_RECORD']
            self.assertEqual(len(bad),n);self.assertTrue(all(c['provider']==provider for c in bad))
            self.assertTrue(all(c['actualArchiveIdentityVerified'] and c['actualRequestArtifactVerified'] for c in bad))
            self.assertTrue(all('REQUALIFY_PROVIDER_AND_REGISTER_CURRENT_DEPENDENCIES' in c['reverificationPlan'] for c in bad))
            self.assertEqual(len(r['dagPlanOnly']['rebuilt']),n)
    def test_shared_rule_and_registry(self):
        for name in ('shared-monitor-change','registry-change'):
            r=report(name);self.assertEqual(r['counts'],{'WITHDRAW_CURRENT_RECORD':9})
            self.assertEqual(len(r['dagPlanOnly']['rebuilt']),9)
    def test_requirement_vs_candidate_proof(self):
        for name,action in [('requirement-only','REASSESS_INDEPENDENT_REQUIREMENT'),
                            ('proof-only','VERIFY_CURRENT_CANDIDATE_AGAINST_CURRENT_QUALIFIED_SOURCE')]:
            r=report(name);bad=[c for c in r['cases'] if c['recordStatus']=='WITHDRAW_CURRENT_RECORD']
            self.assertEqual(len(bad),1);self.assertIn(action,bad[0]['reverificationPlan'])
            self.assertNotIn('REQUALIFY_PROVIDER_AND_REGISTER_CURRENT_DEPENDENCIES',bad[0]['reverificationPlan'])
    def test_addition_not_admitted_and_no_path_execution(self):
        r=report('provider-addition')
        self.assertEqual(r['registeredProviders'],3)
        self.assertEqual(r['counts'],{'UNCHANGED_EXACT_PINNED_ARCHIVE':9})
        self.assertEqual(r['addedProviderCandidates'][0]['admission'],'UNREGISTERED_CANDIDATE_REQUIRES_INDEPENDENT_QUALIFICATION')
        for path in ('../../test','/etc/passwd','.','experiments/assessment-entry/providers.json'):
            q=req('provider-addition');q['changes'][0]['path']=path
            with self.assertRaises(ValueError):impact.issue(q)
    def test_forged_report_reseal_rejected(self):
        q=req('python-source-change');p=proof('python-source-change')
        self.assertTrue(impact.check(q,p)['checked'])
        p['report']['counts']={'UNCHANGED_EXACT_PINNED_ARCHIVE':9}
        p['seal']=digest({k:v for k,v in p.items() if k!='seal'})
        with self.assertRaisesRegex(ValueError,'IMPACT_REPLAY'):impact.check(q,p)


if __name__=='__main__':main()
