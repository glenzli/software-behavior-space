import copy,json
from pathlib import Path
from unittest import TestCase,main
from unittest.mock import patch
from src.assessment import entry
from src.feedback.runtime import digest

ROOT=Path(__file__).resolve().parents[2]
BASE=ROOT/'experiments/assessment-entry'


def request(name):return json.loads((BASE/'requests'/f'{name}.json').read_text())
def proof(name):return json.loads((BASE/'receipts'/f'{name}-proof.json').read_text())
def reseal(x):x['seal']=digest({k:v for k,v in x.items() if k!='seal'});return x


class EntrySelector(TestCase):
    def test_native_report_and_receipt_unchanged(self):
        pairs=[
            ('storybook-policy','experiments/assessment/receipts/demand-rebind-proof.json'),
            ('storybook-unrestricted','experiments/assessment/receipts/unrestricted-rebind-proof.json'),
            ('python-typed-exits','experiments/assessment-completion/receipts/typed-exits-proof.json'),
            ('python-open','experiments/assessment-completion/receipts/open-even-tautology-proof.json')]
        for name,file in pairs:
            p=proof(name);n=json.loads((ROOT/file).read_text())
            self.assertEqual(p['nativeProof'],n)
            self.assertEqual(p['nativeReport'],{'checked':True,'seal':n['seal'],**n['report']})
            self.assertEqual(p['nativeProofRef'],digest(n))
            self.assertEqual(entry.summary(p)['report'],p['nativeReport'])

    def test_distinct_clock_goal_and_dependency_fingerprint(self):
        a=proof('storybook-policy');b=proof('storybook-unrestricted')
        c=proof('python-typed-exits');d=proof('python-open')
        self.assertEqual(a['dependencyFingerprint'],b['dependencyFingerprint'])
        self.assertEqual(c['dependencyFingerprint'],d['dependencyFingerprint'])
        self.assertNotEqual(a['dependencyFingerprint']['ref'],c['dependencyFingerprint']['ref'])
        self.assertNotEqual(a['typedScope']['clock'],c['typedScope']['clock'])
        self.assertNotEqual(a['typedScope']['goal'],b['typedScope']['goal'])
        self.assertNotEqual(c['typedScope']['sourceRequestRef'],d['typedScope']['sourceRequestRef'])

    def test_unregistered_and_clock_quantifier_mismatch(self):
        r=request('storybook-policy');r['provider']='../../unknown-executable'
        with self.assertRaisesRegex(ValueError,'ENTRY_UNREGISTERED_PROVIDER'):entry.issue(r)
        r=request('storybook-policy');r['provider']=entry.PYTHON
        with self.assertRaisesRegex(ValueError,'ENTRY_NATIVE_FORMAT'):entry.issue(r)
        for k,v in [('clock','SERIAL_FUNCTION_CALL_COMPLETION'),('goal','ALL_DECLARED_SINGLE_INVOCATION_COMPLETIONS'),
                    ('observation','QUALIFIED_PARAMS_AND_EXIT_ONLY')]:
            r=request('storybook-policy');r['nativeRequest']['requirement'][k]=v
            with self.assertRaisesRegex(ValueError,'ENTRY_CLOCK_GOAL_OBSERVATION'):entry.issue(r)

    def test_cross_provider_and_cross_requirement_replay(self):
        a=request('storybook-policy')
        with self.assertRaisesRegex(ValueError,'ENTRY_PROOF_SCOPE'):
            entry.check(a,proof('python-typed-exits'))
        with self.assertRaisesRegex(ValueError,'ENTRY_PROOF_SCOPE'):
            entry.check(a,proof('storybook-unrestricted'))
        # Even a completely re-sealed transport graft must not dispatch native checker.
        p=proof('storybook-policy');p['nativeProof']=proof('python-typed-exits')['nativeProof']
        p['nativeProofRef']=digest(p['nativeProof']);reseal(p)
        with self.assertRaisesRegex(ValueError,'ENTRY_NATIVE_PROOF_SCOPE'):entry.check(a,p)

    def test_source_pin_and_descriptor_are_not_candidate_supplied(self):
        r=request('python-typed-exits');r['nativeRequest']['source']['receiptSHA']='0'*64
        with self.assertRaisesRegex(ValueError,'ENTRY_SOURCE_RECEIPT'):entry.issue(r)
        r=request('python-typed-exits');p=proof('python-typed-exits')
        p['dependencyFingerprint']['registeredSourceReceipt']['path']='other'
        p['dependencyFingerprint']['ref']=digest({k:v for k,v in p['dependencyFingerprint'].items() if k!='ref'})
        reseal(p)
        with self.assertRaisesRegex(ValueError,'ENTRY_PROOF_SCOPE'):entry.check(r,p)
        d=entry.descriptor(entry.PYTHON)
        # Pure negative control; real byte drift is separately tested in disposable copy.
        old=entry.files
        def drift(*paths):
            h=old(*paths)
            if d['sourceReceipt']['path'] in h:h[d['sourceReceipt']['path']]='0'*64
            return h
        with patch('src.assessment.entry.files',side_effect=drift):
            with self.assertRaisesRegex(ValueError,'ENTRY_PROVIDER_DEPENDENCY_DRIFT'):entry.dependencies(d)

    def test_resealed_native_report_is_not_checker(self):
        r=request('python-open');p=proof('python-open')
        self.assertEqual(entry.check(r,p)['report']['primaryStatus'],'UNKNOWN')
        p['nativeReport']['primaryStatus']='SAT';reseal(p)
        with self.assertRaisesRegex(ValueError,'ENTRY_PROOF_REPLAY'):entry.check(r,p)


if __name__=='__main__':main()
