"""One fixed archive-only generated call roster; existing typed exits and monitor."""
from pathlib import Path
import json,subprocess
from ..feedback.runtime import ROOT,canonical,digest,sha
from ..obligation.machine import need
from scripts.evaluate import unique
from . import roster,qualified_calls as py,typescript_calls as ts

FORMAT='sbs.archived-generated-call-request/1'
PROOF='sbs.archived-generated-call-proof/1'
AUTH='FIXED_ARCHIVE_CONDITIONAL_NOT_CURRENT_SOURCE'
SYMBOLIC='experiments/symbolic-roster/receipts/proof.json'
BRIDGE='scripts/archived_call_readout_basis.mjs'
LIMIT=4_194_304
SOURCE_LIMIT=8_388_608
REQUEST_LIMIT=262_144
CASE_IDS=('shadow-orientation','shadow-matrix-unsupported','paint-selection','paint-mixed-carrier','paint-dom-unsupported')
OWN=('src/assessment/archived_generated_calls.py',BRIDGE,'scripts/archived_call_readout.py')
IDENTITY=('sourceRef','scopeRef','semanticRef','qualificationRef','actorRef','actionRef')
FIXED={
 'experiments/compile/evidence/audit.json':'c7ba3fb25612a6d8ae94416ac08611e4800c755a5cbdf5a058036b992d92ccab',
 'experiments/compile/evidence/freeze.json':'64bfd1040cd301b26cbde0ccf83fb31877ddcd30c4b9824d847589de073216bb',
 'experiments/compile/evidence/plan.json':'18f48543a899bc2c7dfbd6a9a0a432d9fac31919e5b84fcb91e06d55efbcd600',
 'experiments/compile/evidence/run.json':'40fcc2f287e9793c638804aa064ac44137a9f9e6156455422ec3adff635c9819',
 'experiments/compile/projection/control-plan.json':'a3f0c9af53c487f1660a52a31d6bb54a211d40c86c91d93877902ea3d867ea60',
 'experiments/compile/projection/python-boundary.json':'f5d351e7aec0b11685ac9d8e857b1f1ac7c491d5b81e44904424c3e373887b1b',
 'experiments/compile/python/adapter.mjs':'77cfef3943ea5b87b59116ba97aa0189d831447e6226c05c813477e2b9bc64f8',
 'experiments/compile/python/frontend.py':'5f459b2c20337cb51826d0747824f2bd3c305874fbe6f3692b747ffa9b983c60',
 'experiments/compile/ts/adapter.mjs':'05c6ef99344528e82b40fc69622082121142f35d51f966de3ed476c0a6c997c9',
 'experiments/observation-certificates/python-vertical-slice/theory/SHA256SUMS':'6afa7934b6605b31c57475669bf39153e47744c1aa57ebc684dee7bfaa6df0a5',
 'experiments/observation-certificates/python-vertical-slice/theory/pins.py':'2e077edcbf8d9f2302e3fd37b42ab627edd121bad3a90d115836135722be3372',
 'experiments/observation-certificates/python-vertical-slice/theory/registry.py':'a01f0362c9982648b9cdef99b13090606eab0af6f7d42c87f8ebb2404cdde741',
 'experiments/python-qualification/archive/research_dng.py.txt':'19cfee436df2a68f8acf497e06f0a4ef5c43dc02ed84ab346c9505a0386d3ed4',
 'experiments/python-qualification/receipts/proof.json':'76c36fbf1bb2d8a6be2264dcb8cc71a9dc0daa56dc8cc9eee37112fab1252efc',
 'experiments/python-qualification/request.json':'dc95e756378005671bbdc76ed9f8d8a0dc85a88d9dbaf59f023f40affa3bb09f',
 'experiments/symbolic-roster/monitor-request.json':'dad70f80399edc175d67e2ffcc6a4d6afb895a86bed7e47d031bd841c3df36c0',
 'experiments/symbolic-roster/receipts/proof.json':'a325ae1b2d8df60e2f1aa312c1ecabde1bf15edf01cdf308f9244c54d0a9a959',
 'experiments/typescript-qualification/archive/tools.ts.txt':'414a3f1e5a298022df530d62b6e4bdc1a9f643305f96ff317fa8c1003715afae',
 'experiments/typescript-qualification/receipts/proof.json':'e7a018673ec2d13f1cfa445a77ad3aa70606ab8cd07a12ee05a42fd16b9d0124',
 'experiments/typescript-qualification/request.json':'e8a344f19ea88b7c64597852a268f90859dac4ba602f9cc68fd33d18450de903',
 'scripts/evaluate.py':'aae729bb933b4723fb1a361092d8c99d68798624869c17a640fe7d630cbd0727',
 'scripts/python_qualification.mjs':'8bdbfa7495595181327ae5dd7c0655fbc94ab6c9c1714e924b97cdfa2f324b8d',
 'scripts/symbolic_roster.mjs':'9f34fddc613487832404616465cca8936ceabef1d84cc20fc4e9968d8864568d',
 'scripts/typescript_qualification.mjs':'c807e10036a4419f610b1775658cd392a19896a1f0e1022b5b1f29cdc141f6d9',
 'src/assessment/__init__.py':'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
 'src/assessment/qualified_calls.py':'4d655c7bcba2bf23fbe774054a62f40f2c379213c3ed8f2fcda1a459506e9aa5',
 'src/assessment/roster.py':'0a3ff5383fbb534ca5e8ab3eeca749c36102b1393b908b59f72385cdf36300db',
 'src/assessment/typescript_calls.py':'c00edf2f61e7fb4381325c9205016e08455634997bf374c77bbb19100674a213',
 'src/compile/ir.mjs':'88579aa37087e1ddd178ef6465496ffebe90e9cfb517ac8fd57b8c456d7624b6',
 'src/feedback/__init__.py':'059215aa1c61d232425e9ccd4b34b5640a523320d45d04cccf49a6d67b1db5f1',
 'src/feedback/monitor.py':'ac763722f4f174e20f053c9e573d0e6dbc7b97c082aef0e62c1df82bfabc1ff4',
 'src/feedback/runtime.py':'6ebf85f70c3b16df2cd40b2a7059ba7c05a412b85ea19e7a4a03efc00a9a4d27',
 'src/obligation/__init__.py':'b036ab0626eb719c1fcf3da342bfe59a5ef1aca7779c399f103d74f7f95ca1d8',
 'src/obligation/machine.py':'509cb547ca5281ca3bda3315533ccd0f3929f9365d9c0ca85541ab1092a855e8',
 'src/python_qualification/admission.mjs':'d67a74b50cf7605dfd757a180d2936dba0572e21c511eac9c87a78ec839f18d0',
 'src/python_qualification/archive.mjs':'2386595060a7c82cb2b8b3d391a80404dedb571a65f9fb35e17a337ead227738',
 'src/python_qualification/certificate.mjs':'bdf0abc6c4784687c485de3c2726b9041e2ef87489c86407374fe9a156b5e5ce',
 'src/python_qualification/compile.mjs':'04a10bc05aa5b1c9b7ea16915d8dd338d4b599256bdd5a5c4669db68719ea21a',
 'src/python_qualification/frontend.py':'1f85012618deb7ab54e5b5af009cb6f9a4ae832bf82d6eb3c7daab524d23f2bb',
 'src/qualified_cut/admission.mjs':'c6047cfbe870872c1b6d304313508a853f24bab76eefcd940e6b23611748bb8c',
 'src/symbolic_roster/admission.mjs':'1abd3534c6458d15aeaa2fd2e0d411cb67734f16a8c982344c426073d71ca034',
 'src/symbolic_roster/certificate.mjs':'61a5184c37c676489b3b3a8205b1ac4e0f244e8a33c8b9cabfcf405fc7b08435',
 'src/symbolic_roster/monitor.mjs':'2cc2a7329471899abaa5e4bb60db24eed46bb67c141d68011c850177dfd7e70b',
 'src/symbolic_roster/monitor_runner.py':'747e93c3eecc6757a5bc94eece8b612e167b5a1d62632b7c28d6d251099b9ad7',
 'src/symbolic_roster/roster.mjs':'d05490d6674bd8d0df49cfc373a4c0eb371682cd4878563f8c03c634eb877289',
 'src/symbolic_roster/tape.mjs':'23ee7c9089c8882a58a640f4a4acca4e8fdfc3c1e9ada5cd6569ca2dc9e6af26',
 'src/transfer/challenge.mjs':'106f3ec7da43b766a65e3ff928ec9668c5abbb781c5648454cc2914920229719',
 'src/typescript_qualification/admission.mjs':'595b0d7e06b9a76bfa9e70ad39fe74fb75799707930cf335a56561761117cb06',
 'src/typescript_qualification/archive.mjs':'a38c76854365cb281eb255639ecbdae0a941b9e56774d5d114c770f084edf8a9',
 'src/typescript_qualification/certificate.mjs':'ff2194966e738959031d5df967d54f9556b47bd16643cdd85bfbbe106178ea9e',
 'src/typescript_qualification/compile.mjs':'2455bae080446aa188865aeac61c5bb17940b9d7e45af55dc502c730855d6963',
 'src/typescript_qualification/frontend.mjs':'0e047b09c6218e5d71aa77fbfa2f5e5aff4440197b47dac6baa61fa1a66f8507',
}

def same(a,b):return canonical(a)==canonical(b)
def decode(b):
    def reject(_):raise ValueError('ARCHIVED_CALL_NON_INTEGER')
    return json.loads(b.decode('utf-8'),object_pairs_hook=unique,parse_float=reject,parse_constant=reject)
def bounded(path,limit,allow_empty=False):
    p=Path(path);need(p.is_file() and not p.is_symlink() and (0 if allow_empty else 1)<=p.stat().st_size<=limit,'ARCHIVED_CALL_FILE_BOUND')
    with p.open('rb') as f:b=f.read(limit+1)
    need((0 if allow_empty else 1)<=len(b)<=limit,'ARCHIVED_CALL_FILE_BOUND');return b

def fixed(p):
    f=ROOT/p;need(not any(x.is_symlink() for x in (f,*f.parents) if x.is_relative_to(ROOT)),'ARCHIVED_CALL_FIXED_PATH')
    b=bounded(f,SOURCE_LIMIT,True);need(sha(b)==FIXED[p],'ARCHIVED_CALL_FIXED_DRIFT');return b

def tools():
    return {**{n:sha(fixed(n)) for n in FIXED},**{n:sha(bounded(ROOT/n,131072)) for n in OWN}}

def seal_ok(p):return type(p)is dict and p.get('seal')==digest({k:v for k,v in p.items() if k!='seal'})
def load_doc(p,limit):
    need(p!='-','ARCHIVED_CALL_INPUT_REQUIRED');b=bounded(p,limit);x=decode(b)
    need(bounded(p,limit)==b,'ARCHIVED_CALL_INPUT_DRIFT');return b,x

def provider(case):
    need(case in CASE_IDS,'ARCHIVED_CALL_CASE');return py if case in py.CASE_IDS else ts

def request_shape(request):
    need(type(request)is dict and set(request)=={'format','authority','symbolicReceiptSHA','goals'} and request['format']==FORMAT
         and request['authority']==AUTH and request['symbolicReceiptSHA']==FIXED[SYMBOLIC]
         and type(request['goals'])is list and 1<=len(request['goals'])<=16,'ARCHIVED_CALL_REQUEST')
    ids=set();refs=set()
    for q in request['goals']:
        need(type(q)is dict and set(q)=={'id','source','requirement'} and type(q['id'])is str and 0<len(q['id'])<=128
             and q['id'] not in ids,'ARCHIVED_CALL_GOAL')
        s=q['source'];need(type(s)is dict and set(s)=={'provider','case','receiptSHA','receiptSeal',*IDENTITY},'ARCHIVED_CALL_SOURCE')
        p=provider(s['case']);need(s['provider']==p.PROVIDER and s['receiptSHA']==p.PROOF_SHA==FIXED[p.PROOF]
             and s['receiptSeal']==p.PROOF_SEAL,'ARCHIVED_CALL_SOURCE_RECEIPT')
        r=roster.requirement(q['requirement']);h=digest({'source':s,'requirement':r})
        need(h not in refs,'ARCHIVED_CALL_GOAL_DUPLICATE');ids.add(q['id']);refs.add(h)
    return request

def replay():
    pins=tools();orig={p.PROVIDER:decode(fixed(p.PROOF)) for p in (py,ts)};sym=decode(fixed(SYMBOLIC))
    need(seal_ok(sym) and sym['seal']=='62a510efb27fb92454ecf0f54cc77f2b582382cc23c64bd0c12afc8a4fbb272c'
         and sym['authority']=='EXACT_FINITE_SOURCE_CONDITIONAL_EXPANSION_AND_LITERAL_MONITOR_REFINEMENT_NOT_NEW_SOURCE_QUALIFICATION'
         and sym['liveRuntime']=='UNKNOWN' and sym['mayPromoteLive'] is False,'ARCHIVED_CALL_SYMBOLIC_SCOPE')
    for p in (py,ts):
        x=orig[p.PROVIDER];need(seal_ok(x) and x['seal']==p.PROOF_SEAL and x['liveRuntime']=='UNKNOWN' and x['mayPromoteLive'] is False
             and tuple(y['id'] for y in x['relations'])==p.CASE_IDS,'ARCHIVED_CALL_SOURCE_SCOPE')
    # Sole subprocess: fixed Stage60 pure mathematical replay, without the
    # Stage60 load/issue/check or source owner/parser invocation.
    run=subprocess.run(['node','--max-old-space-size=128',str(ROOT/BRIDGE)],cwd=ROOT,capture_output=True,check=False,timeout=20)
    need(run.returncode==0 and 0<len(run.stdout)<=1048576,'ARCHIVED_CALL_REPLAY');b=decode(run.stdout)
    need(seal_ok(b) and b['format']=='sbs.archived-generated-call-basis-check/1' and b['sourceAuthority']==AUTH
         and b['symbolicProofSHA']==FIXED[SYMBOLIC] and b['symbolicProofSeal']==sym['seal'] and b['currentSourceVerifierInvocations']==0
         and b['newActualRows']==0 and b['actualRuntime']=='UNKNOWN' and b['mayPromoteLive'] is False
         and tuple(x['id'] for x in b['cases'])==CASE_IDS,'ARCHIVED_CALL_REPLAY_SCOPE')
    need(pins==tools(),'ARCHIVED_CALL_REPLAY_DRIFT');return b,orig,sym,pins

def basis(case,orig,sym):
    p=provider(case['id']);old=orig[p.PROVIDER];r=case['relation'];serial=case['serial']
    expected=next(x['relation'] for x in old['relations'] if x['id']==case['id'])
    oldSerial=next(x for x in sym['relations'] if x['id']==case['id'])
    ident={k:r[k] for k in IDENTITY}
    need(case['language']==expected['request']['source']['language'] and case['sourceReceiptSHA']==p.PROOF_SHA
         and case['sourceReceiptSeal']==old['seal']==p.PROOF_SEAL and same(r,expected) and same(serial,oldSerial)
         and all(serial['identity'][k]==v for k,v in ident.items()) and serial['identity']['sourceReceiptSeal']==p.PROOF_SEAL
         and serial['identity']['sourceRelationDigest']==digest(r) and serial['identity']['requestRef']==r['requestRef']
         and serial['sourceAuthority']==r['authority']=='CONDITIONAL_ISOLATED_SOURCE_ONLY'
         and r['scope']['clockKind']==roster.CLOCK and r['composition']=='NOT_QUALIFIED' and not r['scope']['persistentStateProjection']
         and r['actualRuntime']=='UNKNOWN' and r['mayPromoteLive'] is False and r['policyFiltered'] is False,'ARCHIVED_CALL_EXACT_BASIS')
    history=old['historical']['rows'] if case['id']==p.CASE_IDS[0] else []
    # Pure existing typed consumer. r comes from the replayed tape expansion,
    # not a caller-provided roster nor a fresh source qualification.
    rr=p.ingest(r,history)
    need(all(rr[k]==v for k,v in ident.items()) and rr['semanticRosterClosed']==serial['semanticRosterClosed']
         and len(rr['declaredPoints'])==serial['counts']['declared']==len(rr['rows'])
         and case['generatedConditionalRows']==serial['counts']['qualified']==sum(x['status']=='EXACT_CONDITIONAL_COMPLETION' for x in rr['rows'])
         and serial['counts']['open']==sum(x['status']=='OPEN' for x in rr['rows']),'ARCHIVED_CALL_TYPED_BASIS_COVERAGE')
    rows={z['pointRef']:z for z in rr['rows']};seen=set()
    # Exact generated cell membership/row+ordered-tape references remain bound
    # to the original same-scope evidence, never inferred from equal values.
    for cell in serial['cells']:
        for pt in cell['points']:
            row=rows[pt['pointRef']];need(pt['pointRef'] not in seen and row['status']=='EXACT_CONDITIONAL_COMPLETION'
                 and row['relationRef']==pt['relationRef'] and row['journalRef']==pt['journalRef'] and row['branch']==cell['branch']
                 and row['completedClock']==1,'ARCHIVED_CALL_GENERATED_POINT_BINDING');seen.add(pt['pointRef'])
    for pt in serial['openPoints']:
        row=rows[pt['pointRef']];need(pt['pointRef'] not in seen and row['status']=='OPEN' and row['outcome'] is None
             and row['completedClock'] is None and row['relationRef'] is None and row['journalRef'] is None,
             'ARCHIVED_CALL_OPEN_BINDING');seen.add(pt['pointRef'])
    need(seen==set(rows),'ARCHIVED_CALL_POINT_COVERAGE')
    body={'format':'sbs.archived-generated-call-basis/1','sourceAuthority':AUTH,'sourceCase':case['id'],'provider':p.PROVIDER,
          **ident,'sourceReceiptSHA':p.PROOF_SHA,'sourceReceiptSeal':p.PROOF_SEAL,'sourceRelationDigest':digest(r),
          'sourceRequestRef':r['requestRef'],'clock':roster.CLOCK,'observation':roster.OBS,'symbolicRelationRef':digest(serial),
          'symbolicProofSHA':FIXED[SYMBOLIC],'symbolicProofSeal':sym['seal'],'symbolicBasis':serial,'typedRoster':rr,
          'archiveSourceRechecked':False,'currentSourceRechecked':False,'actualRuntime':'UNKNOWN','newActualRows':0,'mayPromoteLive':False}
    return {**body,'seal':digest(body)}

def derive(request,bridge,orig,sym,pins):
    request_shape(request);bs={x['id']:basis(x,orig,sym) for x in bridge['cases']};goals=[];seen=set()
    for b in bs.values():
        ids={x['pointRef'] for x in b['typedRoster']['rows']};need(not ids&seen,'ARCHIVED_CALL_CROSS_SCOPE_POINTS');seen|=ids
    need(len(seen)==32,'ARCHIVED_CALL_TOTAL_ROSTER')
    for q in request['goals']:
        src=q['source'];b=bs[src['case']];need(all(src[k]==b[k] for k in IDENTITY) and src['provider']==b['provider']
             and src['receiptSHA']==b['sourceReceiptSHA'] and src['receiptSeal']==b['sourceReceiptSeal'],'ARCHIVED_CALL_GOAL_SOURCE_IDENTITY')
        rr=b['typedRoster'];req=q['requirement'];result=roster.assess(req,rr)
        goals.append({'id':q['id'],'sourceCase':b['sourceCase'],'basisRef':b['seal'],'requirementRef':digest(req),'result':result})
    # No actual source inference: existing declared finite source scope preserved.
    body={'format':PROOF,'request':request,'requestRef':digest(request),'authority':AUTH,'tools':pins,'bridgeRef':bridge['seal'],
          'symbolicProofSHA':FIXED[SYMBOLIC],'symbolicProofSeal':sym['seal'],'bases':list(bs.values()),'goals':goals,
          'archiveSourceVerifierInvocations':0,'currentSourceVerifierInvocations':0,'newSourceQualificationIssued':False,
          'actualRuntime':'UNKNOWN','newActualRows':0,'actualRminus':[],'actualRplus':{'kind':'OPEN','carrierClosed':False},
          'actualProbeExecuted':False,'mayPromoteLive':False}
    result={**body,'seal':digest(body)};need(len(canonical(result).encode('utf-8'))+1<=LIMIT,'ARCHIVED_CALL_PROOF_LIMIT');return result

def issue(request):
    request_shape(request);ref=digest(request);bridge,orig,sym,pins=replay();result=derive(request,bridge,orig,sym,pins)
    need(digest(request)==ref and pins==tools(),'ARCHIVED_CALL_ISSUE_DRIFT');return result

def summary(p):
    return {'format':'sbs.archived-generated-call-report/1','checked':True,'seal':p['seal'],'requestRef':p['requestRef'],'authority':AUTH,
            'bases':[{'sourceCase':b['sourceCase'],'basisRef':b['seal'],'sourceRef':b['sourceRef'],'scopeRef':b['scopeRef'],
                       'sourceReceiptSHA':b['sourceReceiptSHA'],'counts':b['symbolicBasis']['counts'],'semanticRosterClosed':b['typedRoster']['semanticRosterClosed']} for b in p['bases']],
            'goals':[{'id':g['id'],'sourceCase':g['sourceCase'],'requirementRef':g['requirementRef'],
                      'primaryStatus':g['result']['primaryStatus'],'counts':g['result']['counts'],'resultRef':digest(g['result'])} for g in p['goals']],
            'archiveSourceVerifierInvocations':0,'currentSourceVerifierInvocations':0,'newSourceQualificationIssued':False,
            'actualRuntime':'UNKNOWN','newActualRows':0,'mayPromoteLive':False}

def check(request,candidate):
    need(seal_ok(candidate) and candidate['format']==PROOF and same(candidate['request'],request),'ARCHIVED_CALL_PROOF_SCOPE')
    expected=issue(request);need(same(expected,candidate),'ARCHIVED_CALL_PROOF_REPLAY');return summary(expected)
