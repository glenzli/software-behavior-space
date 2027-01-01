"""Read-only exact-byte inventory for published assessment transport receipts.

This is metadata-only dependency scheduling. Stage44 DAG ports here describe
inventory admission/withdrawal, never current source semantics or proof transfer.
"""
from pathlib import PurePosixPath
from collections import Counter
from ..feedback.runtime import ROOT,canonical,digest,files,sha
from ..obligation.machine import need
from ..certificate_dag import dag,ports
from scripts.evaluate import documents

INVENTORY='experiments/assessment-impact/inventory.json'
INVENTORY_SHA='3c04911b21370bded8ec84ab699771c3aeaa226e95a0f03fd4feb55b58ae6078'
DAG_PINS={'src/certificate_dag/dag.py':'c3e331b335fec06ab2c79a296a5d397c5be99249c3162fc1023b0a5dde17d8dd',
          'src/certificate_dag/ports.py':'bc6c1e6569cdc06c62151befe155a22bf449e5e1b960a3160348e5ec41f86194'}
PROVIDERS=('STORYBOOK_COMMAND_ARCHIVE','PYTHON_SINGLE_CALL_ARCHIVE','TYPESCRIPT_SINGLE_CALL_ARCHIVE')
LIMIT=8_388_608


def toolpins():
    need(files(*DAG_PINS)==DAG_PINS,'IMPACT_DAG_PIN')
    return {**DAG_PINS,**files(INVENTORY,'scripts/assessment_impact.py','src/assessment/impact.py',
        'scripts/evaluate.py','src/feedback/runtime.py','src/feedback/__init__.py','src/obligation/machine.py',
        'src/obligation/__init__.py','src/certificate_dag/__init__.py','src/assessment/__init__.py',
        'experiments/observation-certificates/python-vertical-slice/theory/pins.py',
        'experiments/observation-certificates/python-vertical-slice/theory/registry.py')}


def safe_name(n):
    need(type(n) is str and 0<len(n)<=512 and '\\' not in n and '\x00' not in n,'IMPACT_FILE_NAME')
    p=PurePosixPath(n)
    need(not p.is_absolute() and bool(p.parts) and n==p.as_posix() and all(x not in ('..','.') for x in p.parts),'IMPACT_FILE_NAME')
    return n


def expected_inventory():
    need(sha((ROOT/INVENTORY).read_bytes())==INVENTORY_SHA,'IMPACT_INVENTORY_PIN')
    x=documents(ROOT/INVENTORY,262_144)
    need(x['format']=='sbs.assessment-impact-roster/1' and
         tuple(p['provider'] for p in x['providers'])==PROVIDERS and len(x['certificates'])==9,
         'IMPACT_ROSTER')
    providers={p['provider']:p for p in x['providers']}
    want={};ids=set();seen_paths=set()
    def add(n,h):
        safe_name(n)
        need(type(h) is str and len(h)==64 and all(k in '0123456789abcdef' for k in h)
             and (n not in want or want[n]==h),'IMPACT_EXPECTED_PIN')
        want[n]=h
    for p in providers.values():
        for n,h in p['pins'].items():add(n,h)
        need(p['pins'][p['sourceReceipt']['path']]==p['sourceReceipt']['sha256'],'IMPACT_SOURCE_PIN')
    for c in x['certificates']:
        need(c['id'] not in ids and c['provider'] in providers and c['dependencyRef']==providers[c['provider']]['dependencyRef']
             and c['typedScope']['provider']==c['provider'] and
             c['archivedPrimaryStatus'] in ('SAT','UNSAT','UNKNOWN'),'IMPACT_RECORD')
        ids.add(c['id'])
        for name,field in ((c['requestPath'],'requestSHA'),(c['proofPath'],'proofSHA')):
            need(name not in seen_paths,'IMPACT_DUPLICATE_ARTIFACT')
            seen_paths.add(name);add(name,c[field])
    need(Counter(c['provider'] for c in x['certificates'])==dict(zip(PROVIDERS,(2,2,5))),'IMPACT_ROSTER_COUNTS')
    return x,providers,want


def observe(n):
    # Only fixed inventory paths; never follow newly substituted symlinks.
    p=ROOT/safe_name(n)
    if any(q.is_symlink() for q in (p,*p.parents) if q!=ROOT.parent):
        return {'kind':'UNAVAILABLE_UNSAFE_PATH','sha256':None}
    if not p.is_file():return {'kind':'MISSING_OR_NOT_FILE','sha256':None}
    try:
        if p.stat().st_size>LIMIT:return {'kind':'UNAVAILABLE_SIZE_LIMIT','sha256':None}
        with p.open('rb') as f:b=f.read(LIMIT+1)
        if len(b)>LIMIT:return {'kind':'UNAVAILABLE_SIZE_LIMIT','sha256':None}
        return {'kind':'OBSERVED_BYTES','sha256':sha(b)}
    except OSError:return {'kind':'UNAVAILABLE_READ','sha256':None}


def exact(observed,expected):
    return observed['sha256']==expected and observed['kind'] in ('OBSERVED_BYTES','EXPECTED_BASELINE')


def verify_archives(reg,providers,observed):
    # Old receipt identity is separable from the current request artifact.
    # Dirty artifacts are not decoded. No native source semantics are checked.
    valid={}
    for c in reg['certificates']:
        qpath=c['requestPath'];ppath=c['proofPath']
        qok=exact(observed[qpath],c['requestSHA']);pok=exact(observed[ppath],c['proofSHA'])
        if qok:
            q=documents(ROOT/qpath,32768)
            need(digest(q)==c['requestRef'] and observe(qpath)==observed[qpath],'IMPACT_REQUEST_BINDING')
        if pok:
            p=documents(ROOT/ppath,4_194_304)
            d=p['dependencyFingerprint'];source=providers[c['provider']]
            need(digest(p['entryRequest'])==c['requestRef'] and (not qok or canonical(p['entryRequest'])==canonical(q))
                 and p['seal']==c['proofSeal']==digest({k:v for k,v in p.items() if k!='seal'})
                 and p['nativeProofRef']==c['nativeProofRef']==digest(p['nativeProof'])
                 and p['typedScope']==c['typedScope'] and d['ref']==source['dependencyRef']
                 and d['ref']==digest({k:v for k,v in d.items() if k!='ref'})
                 and d['providerDescriptorRef']==source['providerDescriptorRef']
                 and d['registeredSourceReceipt']==source['sourceReceipt']
                 and {**d['nativeDependencyFiles'],**d['entryDependencyFiles']}==source['pins']
                 and p['nativeReport']['primaryStatus']==c['archivedPrimaryStatus']
                 and p['nativeReport']['checked'] is True and p['actualRuntime']=='UNKNOWN'
                 and p['mayPromoteLive'] is False,'IMPACT_ARCHIVE_BINDING')
            need(observe(ppath)==observed[ppath],'IMPACT_ARTIFACT_DRIFT_DURING_READ')
        valid[c['id']]={'archiveIdentityVerified':pok,'requestArtifactVerified':qok}
    return valid


def scenario(req,want):
    if req is None:return []
    need(type(req) is dict and set(req)=={'format','changes'} and req['format']=='sbs.assessment-impact-scenario/1'
         and type(req['changes']) is list and 0<len(req['changes'])<=8,'IMPACT_SCENARIO')
    seen=set()
    for c in req['changes']:
        need(type(c) is dict and set(c)=={'kind','path','sha256'},'IMPACT_SCENARIO_CHANGE')
        n=safe_name(c['path']);h=c['sha256']
        need(n not in seen and (h is None or type(h) is str and len(h)==64 and
             all(k in '0123456789abcdef' for k in h)),'IMPACT_SCENARIO_CHANGE')
        seen.add(n)
        if c['kind']=='FILE_CHANGE':need(n in want and h!=want[n],'IMPACT_SCENARIO_NOT_CHANGED')
        else:need(c['kind']=='ADDED_PROVIDER_CANDIDATE' and n not in want and h is not None,'IMPACT_SCENARIO_ADDITION')
    return req['changes']


def changes(pins,observed):
    return [{'path':n,'expectedSHA':h,'observed':observed[n]} for n,h in sorted(pins.items())
            if not exact(observed[n],h)]


def _rule(c,provider,artifact_name,provider_name):
    scope={'certificateId':c['id'],'typedScope':c['typedScope'],'originalProofSeal':c['proofSeal'],
           'originalRequestRef':c['requestRef'],'metadataOnly':True}
    def evaluate(a,b):
        # The input ROWs are byte-inventory information, not source-semantic ports.
        need(a['scope']=={'provider':provider['provider'],'dependencyRef':provider['dependencyRef'],'metadataOnly':True}
             and b['scope']==scope,'IMPACT_DAG_SCOPE')
        aa=a['value'];bb=b['value'];gaps=aa['changed']+bb['changed'];moves=[]
        if aa['changed']:moves.append('REQUALIFY_PROVIDER_AND_REGISTER_CURRENT_DEPENDENCIES')
        if bb['requestChanged']:moves.append('REASSESS_INDEPENDENT_REQUIREMENT')
        if bb['proofChanged']:moves.append('VERIFY_CURRENT_CANDIDATE_AGAINST_CURRENT_QUALIFIED_SOURCE')
        if aa['changed'] or bb['requestChanged']:moves.append('ISSUE_CURRENT_PROOF_AND_NATIVE_RECHECK')
        status='WITHDRAW_CURRENT_RECORD' if gaps else 'UNCHANGED_EXACT_PINNED_ARCHIVE'
        return {'status':ports.port('STATUS',scope,status),
                'gaps':ports.port('GAPS',scope,{'changed':gaps,'reverificationPlan':moves})}
    return dag.Rule('result:'+c['id'],((provider_name,'admission','ROW'),(artifact_name,'artifacts','ROW')),
                    (('status','STATUS'),('gaps','GAPS')),evaluate,scope)


def dag_inputs(reg,providers,observed):
    primitive={};rules=[]
    for name,p in providers.items():
        sc={'provider':name,'dependencyRef':p['dependencyRef'],'metadataOnly':True}
        content={'pinCount':len(p['pins']),'vectorRef':digest({n:observed[n] for n in p['pins']}),
                 'changed':changes(p['pins'],observed)}
        primitive['provider:'+name]=dag.primitive({'admission':ports.port('ROW',sc,content)},
                                            {'providerDescriptorRef':p['providerDescriptorRef'],'observedVectorRef':content['vectorRef']})
    for c in reg['certificates']:
        scope={'certificateId':c['id'],'typedScope':c['typedScope'],'originalProofSeal':c['proofSeal'],
               'originalRequestRef':c['requestRef'],'metadataOnly':True}
        pq={c['requestPath']:c['requestSHA'],c['proofPath']:c['proofSHA']}
        content={'changed':changes(pq,observed),'requestChanged':not exact(observed[c['requestPath']],c['requestSHA']),
                 'proofChanged':not exact(observed[c['proofPath']],c['proofSHA'])}
        name='artifact:'+c['id']
        primitive[name]=dag.primitive({'artifacts':ports.port('ROW',scope,content)},
                                     {'currentArtifactVectorRef':digest({n:observed[n] for n in pq})})
        rules.append(_rule(c,providers[c['provider']],name,'provider:'+c['provider']))
    return primitive,rules


def issue(request=None):
    t=toolpins();reg,providers,want=expected_inventory()
    seen={n:observe(n) for n in sorted(want)}
    verified=verify_archives(reg,providers,seen)
    overlay=scenario(request,want);actual=not overlay
    selected={**seen}
    additions=[]
    if overlay:
        need(all(exact(seen[n],h) for n,h in want.items()),'IMPACT_SCENARIO_REQUIRES_EXACT_CURRENT_BASELINE')
        for c in overlay:
            if c['kind']=='ADDED_PROVIDER_CANDIDATE':
                additions.append({**c,'admission':'UNREGISTERED_CANDIDATE_REQUIRES_INDEPENDENT_QUALIFICATION'})
            else:selected[c['path']]={'kind':'HYPOTHETICAL_CHANGED_BYTES','sha256':c['sha256']}
    # Normalize exact expected fingerprint representations to the same metadata
    # form as observed; the baseline is a plan comparator, not an actual scan.
    expected={n:{'kind':'OBSERVED_BYTES','sha256':h} for n,h in want.items()}
    ep,er=dag_inputs(reg,providers,expected)
    base=dag.issue({'basis':'REGISTERED_EXPECTED_BYTE_VECTOR_ONLY'},ep,er)
    primitive,rules=dag_inputs(reg,providers,selected)
    result=dag.issue({'basis':'ACTUAL_FIXED_PATH_SCAN' if actual else 'HYPOTHETICAL_OVERLAY',
                      'vectorRef':digest(selected)},primitive,rules,old=base)
    # Receipt verifier recomputes metadata DAG only; no native solver calls.
    dag.check({'basis':'ACTUAL_FIXED_PATH_SCAN' if actual else 'HYPOTHETICAL_OVERLAY',
               'vectorRef':digest(selected)},primitive,rules,result.receipt,old=base)
    cases=[]
    for c in reg['certificates']:
        r=result.records['result:'+c['id']]['ports'];status=r['status']['value'];g=r['gaps']['value']
        cases.append({'id':c['id'],'provider':c['provider'],'typedScope':c['typedScope'],
                      'archivedPrimaryStatus':c['archivedPrimaryStatus'],'archivedProofSeal':c['proofSeal'],
                      'actualArchiveIdentityVerified':verified[c['id']]['archiveIdentityVerified'],
                      'actualRequestArtifactVerified':verified[c['id']]['requestArtifactVerified'],
                      'recordStatus':status,'changedDependencies':g['changed'],'reverificationPlan':g['reverificationPlan'],
                      'currentMathematicalStatus':'UNKNOWN_UNTIL_CURRENT_REQUALIFICATION_OR_RECHECK' if g['changed'] else
                         'EXACT_PINNED_ARCHIVED_CONDITIONAL_RESULT_NOT_RECHECKED',
                      'nativeReverificationPerformed':False,'actualRuntime':'UNKNOWN','mayPromoteLive':False})
    count=Counter(c['recordStatus'] for c in cases)
    report={'format':'sbs.assessment-impact-report/1','basis':'ACTUAL_FIXED_PATH_SCAN' if actual else 'HYPOTHETICAL_OVERLAY',
            'scope':reg['scope'],'registeredProviders':len(providers),'registeredCertificates':len(cases),
            'uniqueFixedFiles':len(want),'observedDifferences':changes(want,seen),
            'plannedDifferences':changes(want,selected),'addedProviderCandidates':additions,'counts':dict(count),
            'cases':cases,'dagPlanOnly':result.receipt['work'],'semanticProofReuseClaim':False,
            'nativeReverificationPerformed':False,'actualRuntime':'UNKNOWN','mayPromoteLive':False,'actualProbeExecuted':False}
    need(toolpins()==t and all(observe(n)==v for n,v in seen.items()),'IMPACT_BYTES_CHANGED_DURING_SCAN')
    body={'format':'sbs.assessment-impact-proof/1','request':request,'inventorySHA':INVENTORY_SHA,'tools':t,
          'observed':seen,'metadataDAG':result.receipt,'report':report,'actualRuntime':'UNKNOWN','mayPromoteLive':False}
    return {**body,'seal':digest(body)}


def check(request,p):
    need(type(p) is dict and p.get('seal')==digest({k:v for k,v in p.items() if k!='seal'}),'IMPACT_SEAL')
    expected=issue(request)
    need(canonical(p)==canonical(expected),'IMPACT_REPLAY')
    return summary(expected)


def summary(p):return {'checked':True,'seal':p['seal'],**p['report']}
