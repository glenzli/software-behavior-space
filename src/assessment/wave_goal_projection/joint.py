"""Versioned, narrow opt-in joint atoms for the existing fixed Wave pair.
No mutations to Stage76 proof-pinned owners or default SBS routes.
"""
from pathlib import Path
import sys,json,re
sys.dont_write_bytecode=True
from ...feedback.runtime import canonical,digest,sha
from ...obligation.machine import need
from .. import raw_wave_pair as source,wave_chain_roster as native
from . import core,certificate as old,joint_atoms as atoms
from scripts.evaluate import Parser,documents

FORMAT='sbs.assessment-wave-joint-observation-request/1'
PROOF='sbs.assessment-wave-joint-observation-proof/1'
ROOT=Path(__file__).resolve().parents[3]
OWN=('src/assessment/wave_goal_projection/joint_atoms.py','src/assessment/wave_goal_projection/joint.py')

def request_shape(req):
    need(type(req)is dict and set(req)=={'format','provider','qualificationRequest','evidenceMode','requirements'}
         and req['format']==FORMAT and req['provider']==source.PROVIDER and type(req['qualificationRequest'])is dict
         and req['evidenceMode'] in ('FULL','WEIGHTED') and type(req['requirements'])is list
         and 1<=len(req['requirements'])<=16,'WAVE_JOINT_REQUEST')
    ids=set();refs=set()
    for goal in req['requirements']:
        need(type(goal)is dict and set(goal)=={'id','atom','requirement'} and type(goal['id'])is str
             and 0<len(goal['id'])<=128 and goal['id'] not in ids and goal['atom'] in (atoms.JOINT,atoms.MEMBER),
             'WAVE_JOINT_GOAL')
        ref=digest({'atom':goal['atom'],'requirement':native.requirement(goal['requirement'])})
        need(ref not in refs,'WAVE_JOINT_DUPLICATE_GOAL')
        ids.add(goal['id']);refs.add(ref)
    return req

def tools():
    rp,p=old.tool_pins();new={}
    for n in OWN:
        f=ROOT/n;need(f.is_file() and not f.is_symlink() and f.stat().st_size<=131_072,'WAVE_JOINT_TOOL_PATH')
        new[n]=sha(f.read_bytes())
    return rp,{**p,**new}

def _derive(request,proof,relation,checker,raw,receipt_bytes,pins):
    """Internal derivation on an existing owner-checked source object.
    External proof/certificates never become runtime input authority.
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
         'WAVE_JOINT_SOURCE_BINDING')
    base=core.certify(relation);ref=base.certificate['relationRef']
    identity={k:relation[k] for k in ('sourceRef','scopeRef','semanticRef','qualificationRef','ownerRef','epochRef','joinRef')}
    qualified={**identity,'sourceRuleSHA':pins[atoms.RULE_SOURCE],'relationRef':ref,'clock':native.CLOCK,
               'authority':relation['scope']['authority'],'sourceQualificationSHA':sha(receipt_bytes),
               'sourceQualificationSeal':proof['seal']}
    frame=atoms.certify_frame(relation,base,qualified)
    entries=[]
    for goal in request['requirements']:
        req=goal['requirement'];ident={'id':goal['id'],'atom':goal['atom'],'requirementRef':digest(req)}
        try:fresh,labels,audit,atomcert=atoms.calculate(req,frame,goal['atom'])
        except core.RefinementRequired as error:
            entries.append({**ident,'status':'REFINEMENT_REQUIRED','phase':error.phase,
                            'unqualifiedRead':list(error.path) if type(error.path)is tuple else error.path,
                            'noMonitorDecision':True,'actualRuntime':'UNKNOWN'});continue
        entry={**ident,'status':'CONDITIONAL_READOUT','carrierCertificateRef':fresh.certificate['seal'],
               'readout':audit,'result':core.expand(req,fresh,labels) if request['evidenceMode']=='FULL'
                         else old.weighted(req,fresh,labels,audit)}
        if atomcert is not None:entry['jointAtomCertificate']=atomcert
        entries.append(entry)
    need(digest(relation)==ref,'WAVE_JOINT_RELATION_MUTATION')
    scope={**identity,'provider':source.PROVIDER,'sourceFile':source.SOURCE,'sourceSHA':sha(raw[0]),
           'diagnosticTestFile':source.TEST,'diagnosticTestSHA':sha(raw[1]),'sourceRequestRef':digest(q),
           'qualificationReceiptSHA':sha(receipt_bytes),'qualificationReceiptSeal':proof['seal'],
           'qualificationReceiptRef':digest(proof),'providerDescriptorSHA':source.DESCRIPTOR_SHA,
           'callerContract':relation['scope']['contract'],'authority':relation['scope']['authority'],
           'clock':native.CLOCK,'observation':native.OBS,'retainedCarrierRef':digest(relation['carrier']),
           'scopeKind':'FIXED_WAVE_SERIAL_PAIR_ORDERED_PROJECTED_VECTOR_ONLY','repeatedSeam':'OPEN',
           'actualRuntime':'UNKNOWN','mayPromoteLive':False}
    body={'format':PROOF,'request':request,'requestRef':digest(request),'typedScope':scope,'tools':pins,
          'sourceQualificationCheck':checker,'sourceQualificationProtocol':'ONE_EXISTING_CURRENT_STATIC_CHECK_PER_PUBLIC_ISSUE_OR_VERIFY',
          'externalQualificationReceiptRequired':True,'baseCarrierCertificate':base.certificate,
          'orderedFrameCertificate':frame.proof,'requirements':entries,'crossTransactionReuse':False,
          'actualRuntime':'UNKNOWN','newActualRows':0,'actualProbeExecuted':False,'mayPromoteLive':False}
    result={**body,'seal':digest(body)}
    need(len(canonical(result).encode('utf-8'))+1<=old.PROOF_LIMIT,'WAVE_JOINT_PROOF_SIZE')
    return result

def issue(workspace,request,receipt_path):
    request_shape(request);request_ref=digest(request);rp,pins=tools()
    need(receipt_path!='-','WAVE_JOINT_EXTERNAL_RECEIPT_REQUIRED')
    q=request['qualificationRequest'];p,r,c,raw,b=source.check_qualification(workspace,q,receipt_path,rp)
    result=_derive(request,p,r,c,raw,b,pins)
    need(digest(request)==request_ref and source.snapshot(workspace)==raw
         and source._bounded(Path(receipt_path),source.RECEIPT_LIMIT)==b and tools()==(rp,pins),
         'WAVE_JOINT_SOURCE_OR_TOOL_DRIFT')
    return result

def summary(proof):
    entries=[]
    for r in proof['requirements']:
        base={k:r[k] for k in ('id','atom','requirementRef','status')}
        if r['status']=='REFINEMENT_REQUIRED':
            base.update({k:r[k] for k in ('phase','unqualifiedRead','noMonitorDecision')})
        else:
            cert=r.get('jointAtomCertificate')
            base.update(primaryStatus=r['result']['primaryStatus'],resultRef=digest(r['result']),
                        counts=r['result']['counts'],selectedPoints=r['result']['selectedPoints'],
                        notSelectedPoints=r['result']['notSelectedPoints'],selectorMonitorCalls=r['readout']['selector']['monitorCalls'],
                        forbiddenMonitorCalls=r['readout']['forbidden']['monitorCalls'],
                        jointAtomCertificateRef=None if cert is None else cert['seal'],
                        additionalIdentityStateReads=0 if cert is None else cert['additionalIdentityStateReads'])
        entries.append(base)
    return {'format':'sbs.assessment-wave-joint-observation-report/1','checked':True,'seal':proof['seal'],
            'proofRef':digest(proof),'requestRef':proof['requestRef'],'typedScope':proof['typedScope'],
            'evidenceMode':proof['request']['evidenceMode'],'baseCarrierCertificateRef':proof['baseCarrierCertificate']['seal'],
            'orderedFrameCertificateRef':proof['orderedFrameCertificate']['seal'],'requirements':entries,
            'sourceQualificationRechecks':1,'actualRuntime':'UNKNOWN','actualProbeExecuted':False,
            'mayPromoteLive':False,'crossTransactionReuse':False}

def check(workspace,request,receipt_path,candidate):
    need(type(candidate)is dict and candidate.get('format')==PROOF and canonical(candidate.get('request'))==canonical(request)
         and candidate.get('seal')==digest({k:v for k,v in candidate.items() if k!='seal'}),'WAVE_JOINT_PROOF_SCOPE')
    result=issue(workspace,request,receipt_path)
    need(canonical(candidate)==canonical(result),'WAVE_JOINT_PROOF_REPLAY')
    return summary(result)

def main():
    if not __debug__ or sys.flags.optimize:raise ValueError('OPTIMIZED_RUNTIME')
    parser=Parser(description=__doc__,allow_abbrev=False);sub=parser.add_subparsers(dest='mode',required=True)
    for mode in ('assess','verify'):
        p=sub.add_parser(mode,allow_abbrev=False)
        for n in ('request','workspace','qualification'):p.add_argument('--'+n,required=True)
        if mode=='assess':p.add_argument('--proof',action='store_true')
        else:p.add_argument('--proof',required=True)
    a=parser.parse_args()
    if a.qualification=='-' or a.mode=='verify' and a.request=='-' and a.proof=='-':raise ValueError('WAVE_JOINT_AMBIGUOUS_INPUT')
    req=documents(a.request,old.REQUEST_LIMIT)
    if a.mode=='verify':return check(a.workspace,req,a.qualification,documents(a.proof,old.PROOF_LIMIT))
    result=issue(a.workspace,req,a.qualification)
    return result if a.proof else summary(result)

if __name__=='__main__':
    try:print(canonical(main()))
    except Exception as e:
        code=str(e) if type(e)is ValueError else ''
        if not re.fullmatch(r'[A-Z][A-Z_0-9]{1,96}',code):code='UNQUALIFIED_'+type(e).__name__.upper()
        print(json.dumps({'checked':False,'primaryStatus':'UNKNOWN','reason':code,'actualRuntime':'UNKNOWN',
                          'actualProbeExecuted':False,'mayPromoteLive':False}))
        sys.exit(2)
