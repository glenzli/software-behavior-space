"""Explicit-record metadata grouping and failure controls on private snapshots."""
import unittest,tempfile,json
from pathlib import Path
from copy import deepcopy
from contextlib import ExitStack
from unittest.mock import patch
from src.feedback.runtime import ROOT,digest,sha
from src.assessment import current_impact_scan as scan,current_maintenance as cm,raw_ts,raw_python,raw_wave_pair
E=ROOT/'experiments/assessment-current-impact'
def read(p):return json.loads(p.read_bytes())

class ImpactScan(unittest.TestCase):
    def setUp(self):
        self.t=tempfile.TemporaryDirectory(prefix='sbs-current-scan-test-');self.addCleanup(self.t.cleanup)
        self.root=Path(self.t.name);self.ts=self.root/'ts';self.ts2=self.root/'ts2';self.py=self.root/'py';self.wave=self.root/'wave';self.wave2=self.root/'wave2'
        self.tsd=self.root/'ts-drift';self.pyd=self.root/'py-drift';self.wd=self.root/'wave-drift'
        ts=(ROOT/'experiments/typescript-qualification/archive/tools.ts.txt').read_bytes()
        py=(ROOT/'experiments/python-qualification/archive/research_dng.py.txt').read_bytes()
        h=(ROOT/'experiments/state-erasure/archive/original.hpp').read_bytes()
        t=(ROOT/'experiments/raii-release/archive/playback_session_handoff_test.cpp.txt').read_bytes()
        for w,p,b in ((self.ts,raw_ts.SOURCE,ts),(self.ts2,raw_ts.SOURCE,ts),(self.py,raw_python.SOURCE,py),
                      (self.tsd,raw_ts.SOURCE,ts+b'\n// disposable change\n'),
                      (self.pyd,raw_python.SOURCE,py+b'\n# disposable change\n')):
            self.write(w/p,b)
        for w,test in ((self.wave,t),(self.wave2,t),(self.wd,t+b'\n// disposable diagnostic change\n')):
            self.write(w/raw_wave_pair.SOURCE,h);self.write(w/raw_wave_pair.TEST,test)

    def write(self,p,b):p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b)
    def path(self,name,obj):
        p=self.root/name;p.write_text(json.dumps(obj));return p
    def manifest(self,name):
        m=read(E/'requests'/f'{name}.json')
        for e in m['entries']:
            id=e['id']
            if id.startswith('paint'):e['workspace']=str(self.tsd if name=='drift' and id=='paint-original' else self.ts)
            elif id=='shadow-batch':e['workspace']=str(self.pyd if name=='drift' else self.py)
            else:e['workspace']=str(self.wd if name=='drift' and id=='wave-g1-admitted' else self.wave)
        return m

    def test_clean_actual_source_reads_and_scope_groups(self):
        with ExitStack() as st:
            ts=st.enter_context(patch.object(raw_ts,'snapshot',wraps=raw_ts.snapshot))
            py=st.enter_context(patch.object(raw_python,'snapshot',wraps=raw_python.snapshot))
            w=st.enter_context(patch.object(raw_wave_pair,'snapshot',wraps=raw_wave_pair.snapshot))
            for o in (raw_ts,raw_python,raw_wave_pair):st.enter_context(patch.object(o,'native_call',side_effect=AssertionError('no qualifier')))
            r=scan.scan(str(self.path('clean.json',self.manifest('clean'))))
        self.assertEqual((ts.call_count,py.call_count,w.call_count),(2,1,4))
        self.assertEqual(r['counts']['metadataMatchedItems'],7)
        self.assertEqual(r['counts']['recordedSourceIdentityGroups'],4)
        self.assertEqual(sorted(len(g['recordIds']) for g in r['recordedSourceIdentityGroups']),[1,1,1,4])
        self.assertTrue(all(x['inspection']['proofRechecked'] is False for x in r['items']))
        self.assertFalse(r['sourceSnapshotsShared']);self.assertFalse(r['proofRechecked'])

    def test_drift_unavailable_and_no_false_group(self):
        with ExitStack() as st:
            for o in (raw_ts,raw_python,raw_wave_pair):st.enter_context(patch.object(o,'native_call',side_effect=AssertionError('no qualifier')))
            r=scan.scan(str(self.path('drift.json',self.manifest('drift'))))
        self.assertEqual(r['counts']['metadataMatchedItems'],3)
        self.assertEqual(r['counts']['withdrawnOrUnavailableItems'],5)
        self.assertEqual(r['counts']['recordedSourceIdentityGroups'],2)
        items={i['id']:i for i in r['items']}
        for id in ('paint-original','shadow-batch','wave-g1-admitted','wave-g1-attempt-slot0','missing-record'):
            self.assertIsNone(items[id]['sourceIdentityGroupRef'])
        self.assertEqual(items['missing-record']['status'],'METADATA_INSPECTION_UNAVAILABLE_WITHDRAW_ELIGIBILITY')
        self.assertEqual(items['wave-g1-admitted']['supportedNextActions']['originalCarrierReissue'],'CHANGED_SOURCE_REISSUE_UNAVAILABLE_FIXED_SOURCE')
        self.assertEqual(items['paint-original']['supportedNextActions']['originalCarrierReissue'],'EXPLICIT_ORIGINAL_RECORD_RECHECK_AND_REISSUE_AVAILABLE_IF_QUALIFIED')
        self.assertEqual(items['wave-g1-admitted']['inspection']['sourceIdentity'][1]['status'],'DIFFERENT')

    def test_identical_bytes_distinct_root_not_shared(self):
        m=self.manifest('clean');m['entries']=[x for x in m['entries'] if x['id'] in ('wave-g1-admitted','wave-g1-required-slot0')]
        m['entries'][1]['workspace']=str(self.wave2)
        r=scan.scan(str(self.path('roots.json',m)))
        self.assertEqual(r['counts']['recordedSourceIdentityGroups'],2)
        g,h=r['recordedSourceIdentityGroups'];self.assertEqual(g['sourceIdentity']['recordedScope'],h['sourceIdentity']['recordedScope'])
        self.assertEqual(g['sourceIdentity']['observedSourceVector'],h['sourceIdentity']['observedSourceVector'])
        self.assertNotEqual(g['sourceIdentity']['workspaceRef'],h['sourceIdentity']['workspaceRef'])

    def test_root_alias_change_during_inspect_excludes_group(self):
        m=self.manifest('clean');m['entries']=m['entries'][:1]
        alias=self.root/'approved-root';alias.symlink_to(self.ts,target_is_directory=True)
        m['entries'][0]['workspace']=str(alias)
        original=cm.inspect
        def change(workspace,*args):
            self.assertEqual(Path(workspace),self.ts.resolve())
            out=original(workspace,*args)
            alias.unlink();alias.symlink_to(self.ts2,target_is_directory=True);return out
        with patch.object(cm,'inspect',side_effect=change):
            r=scan.scan(str(self.path('root-drift.json',m)))
        item=r['items'][0]
        self.assertFalse(item['workspaceRootBinding']['stableAcrossInspection'])
        self.assertEqual(item['status'],'WITHDRAW_CURRENT_EVIDENCE_ELIGIBILITY')
        self.assertIsNone(item['sourceIdentityGroupRef'])

    def test_group_reuses_bound_root_after_inspect(self):
        m=self.manifest('clean');m['entries']=m['entries'][:1]
        bound=str(self.ts.resolve())
        original=scan.metadata_matches
        def change_after_stability(*args):
            # The final explicit-root observation has already occurred. A
            # later alias change is not promised to be observable, but must
            # never relabel the inspected bytes with a different root key.
            self.ts.rename(self.root/'old-ts')
            self.ts.symlink_to(self.ts2,target_is_directory=True)
            return original(*args)
        with patch.object(scan,'metadata_matches',side_effect=change_after_stability):
            r=scan.scan(str(self.path('late-root-drift.json',m)))
        item=r['items'][0];key=r['recordedSourceIdentityGroups'][0]['sourceIdentity']
        self.assertTrue(item['workspaceRootBinding']['stableAcrossInspection'])
        self.assertNotEqual(scan.resolved_workspace(str(self.ts)),bound)
        self.assertEqual(key['workspaceRef'],digest({'resolvedWorkspace':bound}))
        self.assertEqual(key['workspaceRef'],item['workspaceRootBinding']['resolvedRootRef'])

    def test_resealed_stale_request_matching_metadata_withdraws(self):
        m=self.manifest('clean');m['entries']=m['entries'][:1];entry=m['entries'][0]
        record=read(ROOT/entry['record']);request=read(ROOT/entry['request'])
        request['qualificationRequest']['source']['sha256']='0'*64
        rp=self.path('stale-request.json',request)
        record['qualificationRequest']=deepcopy(request['qualificationRequest'])
        record['typedScope']['sourceRequestRef']=digest(record['qualificationRequest'])
        record['inputs']['requestByteSHA']=sha(rp.read_bytes())
        record['inputs']['requestJSONRef']=digest(request)
        record['seal']=digest({k:v for k,v in record.items() if k!='seal'})
        entry['record']=str(self.path('stale-record.json',record));entry['request']=str(rp)
        with patch.object(raw_ts,'check',side_effect=AssertionError('metadata proof check')):
            r=scan.scan(str(self.path('stale.json',m)))
        item=r['items'][0];i=item['inspection']
        self.assertTrue(all(v==scan.MATCH for v in i['identity'].values()))
        self.assertTrue(i['sameSourceRequest'])
        self.assertEqual(i['plans'],['SUPPLIED_SOURCE_REQUEST_STALE'])
        self.assertEqual(item['status'],'WITHDRAW_CURRENT_EVIDENCE_ELIGIBILITY')
        self.assertIsNone(item['sourceIdentityGroupRef'])
        self.assertEqual(r['counts']['metadataMatchedItems'],0)
        self.assertFalse(r['proofRechecked'])

    def test_manifest_and_all_explicit_paths_prechecked(self):
        m=self.manifest('clean');p=self.path('m.json',m)
        alias=self.root/'linked.json';alias.symlink_to(p)
        for path in ('-',str(alias)):
            with self.assertRaisesRegex(ValueError,'CURRENT_SCAN_FILE_PATH'):scan.scan(path)
        for path in ('-',str(alias)):
            n=deepcopy(m);n['entries'][-1]['qualification']=path
            p=self.path('child.json',n)
            with patch.object(cm,'load',wraps=cm.load) as load:
                with self.assertRaisesRegex(ValueError,'CURRENT_SCAN_FILE_PATH'):scan.scan(str(p))
            self.assertEqual(load.call_count,1)
        n=deepcopy(m);n['entries'][1]['id']=n['entries'][0]['id']
        with self.assertRaisesRegex(ValueError,'CURRENT_SCAN_ENTRY'):scan.scan(str(self.path('dup.json',n)))

    def test_resealed_record_metadata_never_current_proof(self):
        m=self.manifest('clean');m['entries']=m['entries'][:1]
        record=read(ROOT/m['entries'][0]['record'])
        record['independentResults'][0]['result']['primaryStatus']='UNSAT'
        record['seal']=digest({k:v for k,v in record.items() if k!='seal'})
        p=self.path('fake-record.json',record);m['entries'][0]['record']=str(p)
        with patch.object(raw_ts,'check',side_effect=AssertionError('metadata proof check')):
            r=scan.scan(str(self.path('fake.json',m)))
        i=r['items'][0]
        self.assertEqual(i['status'],'MATCHES_RECORDED_METADATA_ONLY_EXPLICIT_REPLAY_REQUIRED')
        self.assertEqual(i['inspection']['recordStatus'],'SUPPLIED_RECORD_INTEGRITY_ONLY_NOT_PROVENANCE')
        self.assertNotIn('primaryStatus',i);self.assertFalse(r['proofRechecked'])

    def test_manifest_drift_during_inspection_bound(self):
        m=self.manifest('clean');m['entries']=m['entries'][:1];p=self.path('m.json',m)
        original=cm.inspect
        def drift(*args):
            value=original(*args);p.write_bytes(p.read_bytes()+b'\n');return value
        with patch.object(cm,'inspect',side_effect=drift):
            with self.assertRaisesRegex(ValueError,'CURRENT_SCAN_MANIFEST_DRIFT'):scan.scan(str(p))

if __name__=='__main__':unittest.main()
