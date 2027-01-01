"""Explicit alternate, same-transaction Wave projection proof owner.
The existing raw Wave owner is the sole source-qualification authority. Submitted
proofs/certificates are not admitted as in-memory inputs to the projection.
"""
from pathlib import Path
from ...feedback.runtime import canonical,digest,sha
from ...obligation.machine import need
from .. import raw_wave_pair as source,wave_chain_roster as native
from . import core,refinement

FORMAT='sbs.assessment-wave-goal-projection-request/1'
PROOF='sbs.assessment-wave-goal-projection-proof/1'
PROOF_LIMIT=16_777_216
REQUEST_LIMIT=262_144
ROOT=Path(__file__).resolve().parents[3]
OWN=tuple('src/assessment/wave_goal_projection/'+n for n in ('__init__.py','core.py','refinement.py','certificate.py'))
OWN+=('scripts/wave_pair_projection.py',)
BASE='BASE_SCALAR'
LITERAL='SELECTED_FINAL_RETIRED_LITERAL'

def request_shape(request):
    need(type(request) is dict and set(request)=={'format','provider','qualificationRequest','evidenceMode','requirements'}
         and request['format']==FORMAT and request['provider']==source.PROVIDER and type(request['qualificationRequest']) is dict
         and request['evidenceMode'] in ('FULL','WEIGHTED') and type(request['requirements']) is list
         and 1<=len(request['requirements'])<=16,'WAVE_PROJECTION_REQUEST')
    ids=set();refs=set()
    for goal in request['requirements']:
        need(type(goal)is dict and set(goal)=={'id','projection','requirement'}
             and type(goal['id'])is str and 0<len(goal['id'])<=128 and goal['id'] not in ids
             and goal['projection'] in (BASE,LITERAL),'WAVE_PROJECTION_GOAL')
        req=native.requirement(goal['requirement'])
        ref=digest({'projection':goal['projection'],'requirement':req})
        need(ref not in refs,'WAVE_PROJECTION_DUPLICATE_GOAL')
        ids.add(goal['id']);refs.add(ref)
    return request

def tool_pins():
    # Independent fixed owner; no route choice supplied by caller.
    raw=source.tools()
    own={}
    for n in OWN:
        p=ROOT/n
        need(p.is_file() and not p.is_symlink() and p.stat().st_size<=131_072,'WAVE_PROJECTION_TOOL_PATH')
        own[n]=sha(p.read_bytes())
    return raw,{**raw,**own}

def weighted(req,cert,labels,audit):
    # Aggregate conclusion from the certified disjoint member classes, not an
    # expanded point report. PointRef partition remains in the proof certificate.
    counts=dict(audit['weightedCounts']);count=lambda x:counts.get(x,0)
    unselected=count('NOT_SELECTED');selected=504-unselected
    domain=selected-count('UNKNOWN_SELECTION')-count('OUTSIDE_ENTERED_DOMAIN')-count('OUTSIDE_SUCCESS_FILTER')
    bad=count('BAD')+count('MISSING_REQUIRED_OFFER')
    gaplabels={'UNKNOWN_SELECTION','OPEN_SOURCE','OPEN_CONTINUATION','UNKNOWN_OBSERVATION'}
    gaps=sum(count(x) for x in gaplabels)
    complete=count('PASS')+count('BAD')+count('UNKNOWN_OBSERVATION')
    verdict='UNSAT' if bad else 'UNKNOWN' if gaps or domain<=0 else 'SAT'
    return {'format':'sbs.wave-projection-weighted-readout/1','primaryStatus':verdict,
            'counts':{k:v for k,v in counts.items() if k!='NOT_SELECTED'},'selectedPoints':selected,
            'notSelectedPoints':unselected,'nonemptyDeclaredDomain':domain>0,
            'allDeclaredCompletionsQualified':domain>0 and not count('UNKNOWN_SELECTION') and complete==domain,
            'qualifiedRequestedCompletionCount':complete,'witnessCount':bad,'unresolvedPointCount':gaps,
            'knownBadClassKeys':[list(k) for k,v in sorted(labels.items()) if v[0] in ('BAD','MISSING_REQUIRED_OFFER')],
            'unresolvedClassKeys':[list(k) for k,v in sorted(labels.items()) if v[0] in gaplabels],
            'pointMembershipCertificateRef':cert.certificate['seal'],
            'pointEvidence':'NOT_EXPANDED_REQUEST_FULL_FOR_ORIGINAL_WITNESS_AND_GAP_DETAILS',
            'actualRuntime':'UNKNOWN','actualProbeExecuted':False}

def _derive(request,proof,relation,checker,raw,receipt_bytes,pins):
    """Internal deterministic derivation, after owner-qualified inputs.
    This is NOT an admission endpoint for wire receipts or user-supplied labels.
    Archive tests replay prior trusted owner output separately; public issue/check
    always invoke the existing independent current static qualifier.
    """
    request_shape(request);q=request['qualificationRequest']
    need(source.bind(q,proof) is relation and source.source_request(q,raw)==q
         and checker.get('checked') is True and checker.get('seal')==proof['seal']
         and checker.get('sourceRef')==relation['sourceRef'] and checker.get('scopeRef')==relation['scopeRef']
         and checker.get('qualificationRef')==relation['qualificationRef']
         and checker.get('counts')==relation['counts'] and checker.get('carrier')==252
         and checker.get('qualifiedRelease')==352 and checker.get('openFixture')==152 and checker.get('clock')==2
         and checker.get('composition')==native.SCOPE and checker.get('actualRuntime')=='UNKNOWN'
         and checker.get('newActualSourceRows')==0 and checker.get('mayPromoteLive') is False,
         'WAVE_PROJECTION_SOURCE_BINDING')
    cert=core.certify(relation);ref=cert.certificate['relationRef'];entries=[]
    for goal in request['requirements']:
        ident={'id':goal['id'],'requirementRef':digest(goal['requirement']),'projection':goal['projection']}
        req=goal['requirement']
        try:
            if goal['projection']==BASE:
                current=cert;labels,audit=core.calculate(req,cert)
            else:
                current,labels,audit=refinement.refine(req,cert)
        except core.RefinementRequired as error:
            entries.append({**ident,'status':'REFINEMENT_REQUIRED','phase':error.phase,
                            'unqualifiedRead':list(error.path) if type(error.path) is tuple else error.path,
                            'noMonitorDecision':True,'sourceRuntime':'UNKNOWN'})
            continue
        entry={**ident,'status':'CONDITIONAL_READOUT','carrierCertificateRef':current.certificate['seal'],
               'readout':audit,'result':core.expand(req,current,labels) if request['evidenceMode']=='FULL' else weighted(req,current,labels,audit)}
        if current is not cert:entry['localObservationCertificate']=current.certificate
        entries.append(entry)
    need(digest(relation)==ref,'WAVE_PROJECTION_RELATION_MUTATION')
    identity={k:relation[k] for k in ('sourceRef','scopeRef','semanticRef','qualificationRef','ownerRef','epochRef','joinRef')}
    scope={**identity,'provider':source.PROVIDER,'sourceFile':source.SOURCE,'sourceSHA':sha(raw[0]),
           'diagnosticTestFile':source.TEST,'diagnosticTestSHA':sha(raw[1]),'sourceRequestRef':digest(q),
           'qualificationReceiptSHA':sha(receipt_bytes),'qualificationReceiptSeal':proof['seal'],
           'qualificationReceiptRef':digest(proof),'providerDescriptorSHA':source.DESCRIPTOR_SHA,
           'callerContract':relation['scope']['contract'],'authority':relation['scope']['authority'],
           'clock':native.CLOCK,'observation':native.OBS,'retainedCarrierRef':digest(relation['carrier']),
           'scopeKind':'FINITE_FIXED_WAVE_SERIAL_PAIR_READOUT_ONLY','repeatedSeam':'OPEN',
           'actualRuntime':'UNKNOWN','mayPromoteLive':False}
    body={'format':PROOF,'request':request,'requestRef':digest(request),'typedScope':scope,'tools':pins,
          'sourceQualificationCheck':checker,'sourceQualificationProtocol':'ONE_EXISTING_CURRENT_STATIC_CHECK_PER_PUBLIC_ISSUE_OR_VERIFY',
          'externalQualificationReceiptRequired':True,'carrierCertificate':cert.certificate,
          'requirements':entries,'crossTransactionReuse':False,'actualRuntime':'UNKNOWN','newActualRows':0,
          'actualProbeExecuted':False,'mayPromoteLive':False}
    result={**body,'seal':digest(body)}
    need(len(canonical(result).encode('utf-8'))+1<=PROOF_LIMIT,'WAVE_PROJECTION_PROOF_SIZE')
    return result

def issue(workspace,request,receipt_path):
    request_shape(request);request_ref=digest(request);rp,pins=tool_pins()
    need(receipt_path!='-','WAVE_PROJECTION_EXTERNAL_RECEIPT_REQUIRED')
    q=request['qualificationRequest'];proof,relation,receipt,raw,b=source.check_qualification(workspace,q,receipt_path,rp)
    result=_derive(request,proof,relation,receipt,raw,b,pins)
    # Bind the same source snapshot, external qualifier evidence and tools at
    # both ends; no second qualifier and no cross-call cache.
    need(digest(request)==request_ref and source.snapshot(workspace)==raw
         and source._bounded(Path(receipt_path),source.RECEIPT_LIMIT)==b and tool_pins()==(rp,pins),
         'WAVE_PROJECTION_SOURCE_OR_TOOL_DRIFT')
    return result

def summary(proof):
    return {'format':'sbs.assessment-wave-goal-projection-report/1','checked':True,
            'seal':proof['seal'],'proofRef':digest(proof),'requestRef':proof['requestRef'],
            'typedScope':proof['typedScope'],'evidenceMode':proof['request']['evidenceMode'],
            'carrierCertificateRef':proof['carrierCertificate']['seal'],
            'requirements':[{k:r[k] for k in ('id','requirementRef','projection','status')}|
                ({'primaryStatus':r['result']['primaryStatus'],'resultRef':digest(r['result']),
                  'selectedPoints':r['result']['selectedPoints'],'notSelectedPoints':r['result']['notSelectedPoints'],
                  'counts':r['result']['counts'],'selectorMonitorCalls':r['readout']['selector']['monitorCalls'],
                  'forbiddenMonitorCalls':r['readout']['forbidden']['monitorCalls']}
                 if r['status']=='CONDITIONAL_READOUT' else
                 {k:r[k] for k in ('phase','unqualifiedRead','noMonitorDecision')})
                for r in proof['requirements']],
            'sourceQualificationRechecks':1,'baseProjectionCertificatesBuilt':1,
            'localObservationCertificatesBuilt':sum('localObservationCertificate' in x for x in proof['requirements']),
            'crossTransactionReuse':False,'actualRuntime':'UNKNOWN','actualProbeExecuted':False,'mayPromoteLive':False}

def check(workspace,request,receipt_path,candidate):
    need(type(candidate) is dict and candidate.get('format')==PROOF
         and canonical(candidate.get('request'))==canonical(request)
         and candidate.get('seal')==digest({k:v for k,v in candidate.items() if k!='seal'}),
         'WAVE_PROJECTION_PROOF_SCOPE')
    result=issue(workspace,request,receipt_path)
    need(canonical(candidate)==canonical(result),'WAVE_PROJECTION_PROOF_REPLAY')
    return summary(result)
