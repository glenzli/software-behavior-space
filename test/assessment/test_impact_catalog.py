import json
from pathlib import Path
from unittest import TestCase,main
from src.assessment import impact,impact_catalog as catalog
from src.feedback.runtime import digest

ROOT=Path(__file__).resolve().parents[2];BASE=ROOT/'experiments/assessment-impact-catalog'
OLD=ROOT/'experiments/assessment-impact'
def req(n):return json.loads((BASE/'requests'/f'{n}.json').read_text())
def proof(n):return json.loads((BASE/'receipts'/f'{n}-proof.json').read_text())
def report(n):return catalog.issue(None if n=='baseline' else req(n))['report']
def impacted(r):return [c for c in r['cases'] if c['recordStatus']=='WITHDRAW_CURRENT_RECORD']


class InventoryExtension(TestCase):
    def test_base_inventory_unchanged_extension_exact(self):
        a=json.loads((OLD/'receipts/baseline-proof.json').read_text())
        old=impact.check(None,a);r=report('baseline')
        self.assertEqual(old['registeredCertificates'],9)
        self.assertEqual(r['registeredCertificates'],15)
        self.assertEqual(r['registeredProviders'],4)
        self.assertEqual(r['uniqueFixedFiles'],173)
        self.assertEqual(r['cases'][:9],old['cases'])
        self.assertEqual(r['dagPlanOnly']['checkedDependencyEdges'],30)
        self.assertTrue(all(c['actualArchiveIdentityVerified'] for c in r['cases']))
        self.assertFalse(r['nativeReverificationPerformed'])
        self.assertFalse(r['semanticProofReuseClaim'])
    def test_cpp_raw_ast_and_registry_isolated(self):
        for n in ('cpp-source-change','cpp-ast-change','cpp-registry-change'):
            r=report(n);bad=impacted(r)
            self.assertEqual(len(bad),6)
            self.assertTrue(all(c['provider']==catalog.CPP for c in bad))
            self.assertTrue(all(c['typedScope']['clock']=='SERIAL_METHOD_COMPLETION' for c in bad))
            self.assertEqual(len(r['dagPlanOnly']['rebuilt']),6)
    def test_shared_bil_vs_monitor(self):
        r=report('shared-bil-change');bad=impacted(r)
        self.assertEqual(len(bad),13)
        self.assertTrue(all(c['provider']!='STORYBOOK_COMMAND_ARCHIVE' for c in bad))
        self.assertEqual(len(impacted(report('shared-monitor-change'))),15)
    def test_old_provider_changes_and_cpp_requirement(self):
        for name,n,provider in [('old-python-source-change',2,impact.PROVIDERS[1]),('old-ts-extension-change',5,impact.PROVIDERS[2]),
                                 ('cpp-requirement-only',1,catalog.CPP)]:
            bad=impacted(report(name));self.assertEqual(len(bad),n);self.assertTrue(all(c['provider']==provider for c in bad))
        bad=impacted(report('cpp-requirement-only'))[0]
        self.assertIn('REASSESS_INDEPENDENT_REQUIREMENT',bad['reverificationPlan'])
        self.assertNotIn('REQUALIFY_PROVIDER_AND_REGISTER_CURRENT_DEPENDENCIES',bad['reverificationPlan'])
    def test_rust_unregistered(self):
        r=report('rust-obligation-candidate')
        self.assertEqual(r['registeredProviders'],4);self.assertEqual(len(impacted(r)),0)
        self.assertEqual(r['addedProviderCandidates'][0]['admission'],'UNREGISTERED_CANDIDATE_REQUIRES_INDEPENDENT_QUALIFICATION')
    def test_old_proof_wrong_version_and_resealed_fake(self):
        a=json.loads((OLD/'receipts/baseline-proof.json').read_text())
        with self.assertRaisesRegex(ValueError,'IMPACT_CATALOG_PROOF_SEAL'):catalog.check(None,a)
        q=req('cpp-source-change');p=proof('cpp-source-change')
        self.assertTrue(catalog.check(q,p)['checked'])
        p['report']['counts']={'UNCHANGED_EXACT_PINNED_ARCHIVE':15};p['seal']=digest({k:v for k,v in p.items() if k!='seal'})
        with self.assertRaisesRegex(ValueError,'IMPACT_CATALOG_REPLAY'):catalog.check(q,p)


if __name__=='__main__':main()
