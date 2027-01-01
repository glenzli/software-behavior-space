"""Archived source authority and pointwise controls, no new static/native run."""
import copy,json,sys,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT))
from src.feedback.runtime import ROOT as UPSTREAM,canonical,digest,sha
from src.assessment import raw_wave_pair as source,wave_chain_roster as native
from src.assessment.wave_goal_projection import core,certificate as old,joint,joint_atoms as atoms
BASE=ROOT/'experiments/assessment-wave-joint'
SOURCE=UPSTREAM/'experiments/raii-release/receipts/proof.json'
SOURCE_SHA='707f67fb2e8bacb1cbfa82e57168480ee7609754f2fb84ec92500cb8690fc2c1'
OLD=UPSTREAM/'experiments/assessment-wave-projection/receipts'
OLD_PINS={'weighted-proof.json':'78d56bf3b6426ca2bd36efa1cf4ed8c3c5219b4f4f97cd620bc629e4306ca043',
          'full-proof.json':'b9102ea129851d8b902b75f946dad1fe4450fc29e3ce817119a7c49f45b89cd5',
          'live-weighted-verify.json':'db4a54599c2327b9ce666f628f38db443a7ef08cf4fcc65bf85e22d95020a24c'}
FIXTURE=tempfile.TemporaryDirectory(prefix='sbs-wave-joint-archive-')
WORKSPACE=FIXTURE.name
for name,src in ((source.SOURCE,'experiments/state-erasure/archive/original.hpp'),
                 (source.TEST,'experiments/raii-release/archive/playback_session_handoff_test.cpp.txt')):
    f=Path(WORKSPACE)/name;f.parent.mkdir(parents=True,exist_ok=True);f.write_bytes((UPSTREAM/src).read_bytes())
R=lambda root,*path:['read',root,*path]
L=lambda x:['lit',x]
EQ=lambda a,b:['eq',a,b]
NE=lambda a,b:['ne',a,b]
BEFORE=R('before','retired');FINAL=R('afterPrefix','final','retired');N=R('before','readers')
P=lambda n:['and',EQ(N,L(n)),NE(BEFORE,L([]))]
MEM=lambda x:['contains',FINAL,L(x)]

def read(f,h=None):
    b=f.read_bytes();assert h is None or sha(b)==h
    return source._decode(b)

def archived():
    rp,pins=joint.tools();raw=source.snapshot(WORKSPACE)
    b=SOURCE.read_bytes();assert sha(b)==SOURCE_SHA
    p=source._decode(b)
    previous={k:read(OLD/k,v) for k,v in OLD_PINS.items()};w=previous['weighted-proof.json'];f=previous['full-proof.json'];live=previous['live-weighted-verify.json']
    assert w['tools']==f['tools']==old.tool_pins()[1] and all(pins[k]==v for k,v in w['tools'].items())
    assert live['checked'] is True and live['seal']==w['seal'] and live['sourceQualificationRechecks']==1
    assert w['typedScope']['qualificationReceiptSHA']==f['typedScope']['qualificationReceiptSHA']==SOURCE_SHA
    assert w['sourceQualificationCheck']==f['sourceQualificationCheck']
    q=w['request']['qualificationRequest'];c=w['sourceQualificationCheck'];source.source_request(q,raw);r=source.bind(q,p)
    assert c['checked'] is True and c['seal']==p['seal'] and live['typedScope']['qualificationReceiptSeal']==p['seal']
    return (p,r,c,raw,b),pins,w

def requests(w):
    q=w['request']['qualificationRequest'];base=w['request']['requirements'][0]['requirement']
    def goal(name,atom,where,forbid,slots=[0,1],kind=native.ADMITTED,additional=0):
        return {'id':name,'atom':atom,'requirement':{**base,'role':name,'where':where,'forbidden':forbid,
                       'slots':slots,'goal':kind,'additionalCollects':additional}}
    goals=[
      goal('joint-neq-all',atoms.JOINT,L(True),NE(BEFORE,FINAL)),
      goal('joint-neq-nonclear-slot0',atoms.JOINT,P(2),NE(FINAL,BEFORE),[0]),
      goal('joint-neq-clear-slot0',atoms.JOINT,P(1),NE(BEFORE,FINAL),[0]),
      goal('member-B-all',atoms.MEMBER,L(True),MEM('B')),
      goal('member-B-nonclear-slot0',atoms.MEMBER,P(2),MEM('B'),[0]),
      goal('member-B-clear',atoms.MEMBER,P(1),MEM('B')),
      goal('member-typed-impossible',atoms.MEMBER,L(True),MEM(True)),
      goal('joint-required-offer',atoms.JOINT,L(True),NE(BEFORE,FINAL),kind=native.REQUIRED),
      goal('member-attempt',atoms.MEMBER,L(True),MEM('B'),kind=native.ATTEMPTS),
      goal('repeat-does-not-evaluate',atoms.JOINT,L(True),EQ(R('afterPrefix','final','retired',1),L('B')),kind=native.CONTINUE,additional=2),
      goal('unsupported-index',atoms.MEMBER,L(True),EQ(R('afterPrefix','final','retired',1),L('B'))),
      goal('unsupported-pair-shape',atoms.JOINT,L(True),EQ(BEFORE,R('afterPrefix','final','slots'))),
      goal('unsupported-selector',atoms.MEMBER,['contains',BEFORE,L('B')],MEM('B')),
      goal('no-selected-no-atom',atoms.JOINT,L(False),EQ(R('afterPrefix','final','retired',1),L('B'))),
      goal('joint-eq-reversed',atoms.JOINT,L(True),EQ(FINAL,BEFORE)),
    ]
    return {m:{'format':joint.FORMAT,'provider':source.PROVIDER,'qualificationRequest':q,
               'requirements':goals,'evidenceMode':m.upper()} for m in ('full','weighted')}

def check_all_rows(relation):
    # Independent static validation of the *actual* ordered full prior source
    # values. This audit is separate from the issuer, which never uses these
    # per-point comparisons as an input to its monitor or class computation.
    st={s['stateRef']:s for s in relation['carrier']}
    contexts={};counts={'same':0,'changed':0,'memberB':0,'open':len(relation['open'])}
    for chain in relation['known']:
        a,b=chain['release'],chain['collect']
        before=st[a['stateRef']]['state'];mid=st[a['afterStateRef']]['state'];final=st[b['afterStateRef']]['state']
        assert before['retired']==mid['retired']
        assert final['retired']==([] if before['readers']==1 else before['retired'])
        same=final['retired']==before['retired'];assert same==(not(before['readers']==1 and bool(before['retired'])))
        counts['same' if same else 'changed']+=1;counts['memberB']+=int('B' in final['retired'])
        if before['readers']==2 and before['retired']:
            contexts[st[a['stateRef']]['oldStateIndex'],a['params']['slot']]=(before['retired'],final['retired'],a['pointRef'],chain['jointRelationRef'])
    assert counts=={'same':280,'changed':72,'memberB':132,'open':152}
    controls=[]
    for i,j in ((59,61),(148,152)):
        x,y=contexts[i,0],contexts[j,0]
        assert x[0]==x[1] and y[0]==y[1] and x[0]!=y[1] and y[0]!=x[1]
        if (i,j)==(148,152):assert set(x[0])==set(y[0]) and len(x[0])==len(y[0])
        controls.append({'sourceStateIndices':[i,j],'originalContexts':[list(x),list(y)],
                        'crossProductWouldForgeUnequalJoint':True,'sameLiteralMembershipAndLength':set(x[0])==set(y[0]) and len(x[0])==len(y[0])})
    return {'actualPairedSourceComparisonCounts':counts,'counterexamples':controls,'sourceCodeExecuted':False}

def examples():
    checked,pins,w=archived();qs=requests(w)
    p={k:joint._derive(v,*checked,pins) for k,v in qs.items()}
    comparisons=[]
    for i,g in enumerate(qs['full']['requirements']):
        f=p['full']['requirements'][i];z=p['weighted']['requirements'][i]
        if f['status']=='REFINEMENT_REQUIRED':
            assert f==z and f['noMonitorDecision'] is True and 'result' not in f
            continue
        expected=native.assess(g['requirement'],checked[1])
        assert canonical(f['result'])==canonical(expected),g['id']
        for key in ('primaryStatus','counts','selectedPoints','notSelectedPoints','nonemptyDeclaredDomain','allDeclaredCompletionsQualified','qualifiedRequestedCompletionCount','witnessCount'):
            assert canonical(z['result'][key])==canonical(expected[key]),(g['id'],key)
        assert z['result']['unresolvedPointCount']==len(expected['frontier'])
        comparisons.append({'id':g['id'],'originalFullResultRef':digest(expected),'pointCount':504,'exactFullResult':True,'exactWeightedSummary':True})
    seq={g['id']:g for g in p['full']['requirements']}
    def exact(key,counts,reads,fanout,cells):
        x=seq[key];c=x['jointAtomCertificate']
        assert x['result']['counts']==counts and c['additionalIdentityStateReads']==reads and c['transferredMemberPointCount']==fanout and c['refinedCells']==cells,key
    exact('joint-neq-all',{'BAD':72,'PASS':280,'OUTSIDE_ENTERED_DOMAIN':152},0,0,16)
    exact('joint-neq-nonclear-slot0',{'PASS':96},0,0,16)
    exact('joint-neq-clear-slot0',{'BAD':36,'OUTSIDE_ENTERED_DOMAIN':36},0,0,16)
    exact('member-B-all',{'BAD':132,'PASS':220,'OUTSIDE_ENTERED_DOMAIN':152},96,192,18)
    exact('member-B-nonclear-slot0',{'BAD':66,'PASS':30},96,96,17)
    exact('member-B-clear',{'PASS':72,'OUTSIDE_ENTERED_DOMAIN':72},0,0,16)
    exact('member-typed-impossible',{'PASS':352,'OUTSIDE_ENTERED_DOMAIN':152},0,0,16)
    for key in ('repeat-does-not-evaluate','no-selected-no-atom'):
        assert seq[key]['readout']['forbidden']['monitorCalls']==0 and 'jointAtomCertificate' not in seq[key]
    # Protocol-mock only. No new actual static check on archive path.
    for mode,q in qs.items():
        with patch.object(source,'check_qualification',return_value=checked) as m:
            assert canonical(joint.issue(WORKSPACE,q,SOURCE))==canonical(p[mode]);m.assert_called_once()
        with patch.object(source,'check_qualification',return_value=checked) as m:
            assert joint.check(WORKSPACE,q,SOURCE,p[mode])['checked'];m.assert_called_once()
    report={'format':'JOINT_ARCHIVE_REPLAY_AND_PUBLIC_PROTOCOL_MOCK_ONLY',
      'oldStage76Pins':OLD_PINS,'sourceQualificationSHA':SOURCE_SHA,'orderedFrameAudit':check_all_rows(checked[1]),
      'comparisons':comparisons,'allPointComparisons':sum(x['pointCount'] for x in comparisons),
      'refinementRequiredEntries':3,'actualStaticChecksInThisRun':0,'mockCheckerCallsPerPublicIssueOrCheck':1,
      'actualRuntime':'UNKNOWN','newActualRows':0}
    return qs,p,checked,pins,report

class JointTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):cls.qs,cls.proofs,cls.checked,cls.pins,cls.report=examples()
    def test_frozen_archives(self):
        for k,q in self.qs.items():
            self.assertEqual(read(BASE/f'requests/{k}.json'),q)
            self.assertEqual(canonical(read(BASE/f'receipts/{k}-proof.json')),canonical(self.proofs[k]))
        self.assertEqual(read(BASE/'receipts/archive-check.json'),self.report)
    def test_resealed_tampering(self):
        for name,mutate in (
            ('forged diagonal context',lambda x:x['orderedFrameCertificate']['completePairedContexts']['JOINT_DIAGONAL_FRAME'][0].__setitem__('finalStateRef','other')),
            ('forged rule',lambda x:x['orderedFrameCertificate'].__setitem__('rule','both empty bits unchanged')),
            ('flipped membership',lambda x:x['requirements'][3]['jointAtomCertificate']['stateMembership'][0].__setitem__('value',False if x['requirements'][3]['jointAtomCertificate']['stateMembership'][0]['value'] else True)),
            ('missing consuming slot',lambda x:x['requirements'][3]['jointAtomCertificate']['stateMembership'][0]['consumingPoints'].pop()),
            ('forged point count',lambda x:x['requirements'][3]['jointAtomCertificate'].__setitem__('transferredMemberPointCount',96)),
            ('forged same-state weight',lambda x:x['requirements'][3]['jointAtomCertificate']['selectedCompletedObligations'][0]['members'][0].__setitem__('weight',999)),
            ('source axis changed',lambda x:x['typedScope'].__setitem__('ownerRef','bad')),
            ('fake verdict for refusal',lambda x:x['requirements'][10].__setitem__('result',{'primaryStatus':'SAT'}))):
            p=copy.deepcopy(self.proofs['weighted']);mutate(p)
            p['seal']=digest({k:v for k,v in p.items() if k!='seal'})
            with self.subTest(name=name),patch.object(source,'check_qualification',return_value=self.checked) as m:
                with self.assertRaisesRegex(ValueError,'WAVE_JOINT_PROOF_REPLAY'):joint.check(WORKSPACE,self.qs['weighted'],SOURCE,p)
                m.assert_called_once()
    def test_frame_authority_not_emptiness(self):
        r0=self.checked[1];base=core.certify(r0)
        authority=self.proofs['weighted']['orderedFrameCertificate']['sourceAuthority']
        for mutate in (
            lambda r:r['scope']['assumptions'].__setitem__('collect','only nonempty bit is preserved'),
            lambda r:r['known'][0]['release'].__setitem__('frame','only b preserved'),
            lambda r:r['known'][0]['collect'].__setitem__('frame','unknown ordered identity'),
            lambda r:r['known'][0]['bridge'].__setitem__('ownerRef','bad'),
            lambda r:r['known'][0]['collect']['journal'].__setitem__(0,{'kind':'READ','operation':'atomic load','locationRef':'wrong','observed':0})):
            r=copy.deepcopy(r0);mutate(r)
            with self.assertRaises(ValueError):
                b=core.certify(r)
                atoms.certify_frame(r,b,{**authority,'relationRef':b.certificate['relationRef']})
        with self.assertRaisesRegex(ValueError,'JOINT_SOURCE_ORDERED_FRAME'):
            atoms.certify_frame(r0,base,{**authority,'sourceRuleSHA':'unqualified'})
    def test_source_or_request_drift(self):
        q=self.qs['weighted']
        for mutate in (
            lambda x:x.__setitem__('provider','OTHER'),
            lambda x:x.__setitem__('evidenceMode','AUTO'),
            lambda x:x['requirements'].append(x['requirements'][0]),
            lambda x:x['requirements'][0].__setitem__('atom','GENERIC_DYNAMIC_READ'),
            lambda x:x['requirements'][0]['requirement'].__setitem__('clock','UNQUALIFIED_HORIZON')):
            req=copy.deepcopy(q);mutate(req)
            with patch.object(source,'check_qualification',return_value=self.checked) as m:
                with self.assertRaises(ValueError):joint.issue(WORKSPACE,req,SOURCE)
                m.assert_not_called()
        with patch.object(source,'check_qualification',return_value=self.checked),patch.object(source,'snapshot',return_value=(b'drift',b'drift')):
            with self.assertRaisesRegex(ValueError,'WAVE_JOINT_SOURCE_OR_TOOL_DRIFT'):joint.issue(WORKSPACE,q,SOURCE)

if __name__=='__main__':
    if sys.argv[1:]==['--issue-archive-fixtures']:
        qs,p,_,_,r=examples()
        for k,q in qs.items():
            (BASE/f'requests/{k}.json').write_text(canonical(q)+'\n')
            (BASE/f'receipts/{k}-proof.json').write_text(canonical(p[k])+'\n')
        (BASE/'receipts/archive-check.json').write_text(canonical(r)+'\n')
    else:unittest.main()
