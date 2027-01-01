"""Bounded equal-requirement explicit-check comparison; static source only.
Uses disposable copies of the exact archived bytes also checked as current.
No app calls, no build, no network, no production source or proof changes.
"""
import sys,tempfile,json
from pathlib import Path
from time import perf_counter_ns
from contextlib import ExitStack
from unittest.mock import patch
from statistics import median

sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT))
from src.assessment import current_batch as cb,raw_ts as ts,raw_python as py,roster,typescript_calls as tc
from src.feedback.runtime import digest,sha,canonical

E=ROOT/'experiments/assessment-batch';A=ROOT/'experiments/assessment-active';C=ROOT/'experiments/assessment-current'

def read(p):return json.loads(p.read_bytes())

CASES={
 'ts-two':(ts,A/'receipts/qualification-eight.json',ROOT/'experiments/typescript-qualification/archive/tools.ts.txt',
            [(A,'selection-contract'),(A,'mask-not-selection')]),
 'ts-mixed-two':(ts,A/'receipts/qualification-mixed.json',ROOT/'experiments/typescript-qualification/archive/tools.ts.txt',
            [(A,'mixed-accept'),(E,'ts-mixed-bad-single')]),
 'python-three':(py,C/'receipts/qualification-orientation-six.json',ROOT/'experiments/python-qualification/archive/research_dng.py.txt',
            [(C,'assess-orientation-six'),(E,'py-no-raise-single'),(E,'py-missing-read-single')]),
}

def case(name,work):
    owner,qual,source,singles=CASES[name]
    req=read(E/'requests'/f'{name}.json');proof=read(E/'receipts'/f'{name}-proof.json')
    p=Path(work)/owner.SOURCE;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(source.read_bytes())
    assert sha(p.read_bytes())==req['qualificationRequest']['source']['sha256']
    one=[]
    for base,key in singles:
        # Stage67 names the qualification request and proof separately.
        pf='proof-orientation-six.json' if key=='assess-orientation-six' else key+'-proof.json'
        r=base/'requests'/f'{key}.json';c=base/'receipts'/pf
        x,y=read(r),read(c)
        assert x['qualificationRequest']==req['qualificationRequest'] and x['provider']==req['provider']
        one.append((x,y,r,c))
    assert [r['requirement'] for r,_,_,_ in one]==req['requirements']
    return owner,qual,req,proof,one

def compare_result(batch_result,single_report):
    st=single_report['report']['stages'][0]
    q=batch_result['result']
    z={'primaryStatus':single_report['report']['primaryStatus'],'classified':st['monitor']['classifications'],
       'counts':st['monitor']['counts'],'nonemptyDeclaredDomain':st['certificate']['nonemptyDeclaredDomain'],
       'semanticRosterClosed':st['sourceRelation']['semanticRosterClosed'],
       'allDeclaredCompletionsQualified':st['certificate']['allDeclaredCompletionsQualified'],
       'qualifiedBadWitnesses':st['certificate']['knownBadWitnesses'],'frontier':st['gapPlan']['candidatePoints'],
       'unknownDoesNotConsumeCompletionClock':st['gapPlan']['unknownDoesNotConsumeCompletionClock'],
       'multiInvocationHorizon':st['certificate']['multiInvocationHorizon']}
    assert q==z and batch_result['requirementRef']==single_report['report']['independentRequirementRef']
    assert single_report['actualRuntime']=='UNKNOWN' and not single_report['mayPromoteLive']

def measured(owner,fn):
    vals={k:{'calls':0,'ns':0} for k in ('qualifier','ingest','monitor')}
    def wrap(label,original):
        def f(*a,**kw):
            vals[label]['calls']+=1;t=perf_counter_ns()
            try:return original(*a,**kw)
            finally:vals[label]['ns']+=perf_counter_ns()-t
        return f
    obj,method=(tc,'ingest') if owner is ts else (py,'ingest_checked')
    with ExitStack() as st:
        st.enter_context(patch.object(owner,'native_call',wrap('qualifier',owner.native_call)))
        st.enter_context(patch.object(obj,method,wrap('ingest',getattr(obj,method))))
        st.enter_context(patch.object(roster,'assess',wrap('monitor',roster.assess)))
        t=perf_counter_ns();out=fn();elapsed=perf_counter_ns()-t
    return out,{'elapsedNs':elapsed,**vals}

def run_case(name,rounds):
    with tempfile.TemporaryDirectory(prefix='sbs-batch-comparison-') as work:
        owner,qual,req,proof,one=case(name,work)
        def batch():return cb.check(work,req,qual,proof)
        def singles():return [owner.check(work,x,qual,y) for x,y,_,_ in one]
        records=[];last_batch=None;last_singles=None
        for i in range(rounds):
            # Alternate top-level order to reduce warm/cold order confounding.
            a,b=(('batch',batch),('single',singles)) if i%2==0 else (('single',singles),('batch',batch))
            x,tx=measured(owner,a[1]);y,ty=measured(owner,b[1])
            out={a[0]:x,b[0]:y};times={a[0]:tx,b[0]:ty}
            last_batch,last_singles=out['batch'],out['single'];n=len(one)
            assert last_batch==read(E/'receipts'/f'{name}-report.json')
            assert all(z['sourceQualification']==proof['sourceQualification'] and z['qualifiedRoster']==proof['qualifiedRoster'] for _,z,_,_ in one)
            for br,sr in zip(last_batch['requirements'],last_singles):compare_result(br,sr)
            assert times['batch']['qualifier']['calls']==times['batch']['ingest']['calls']==1
            assert times['single']['qualifier']['calls']==times['single']['ingest']['calls']==n
            assert times['batch']['monitor']['calls']==times['single']['monitor']['calls']==n
            records.append({'order':[a[0],b[0]],**times})
        def med(mode,phase=None):
            return int(median(r[mode]['elapsedNs' if phase is None else phase] if phase is None
                              else r[mode][phase]['ns'] for r in records))
        return {'case':name,'sameSourceAndRoster':True,'sameAllMonitorResultsAndGaps':True,
                'requirements':len(one),'singleProofs':[{'request':str(r.relative_to(ROOT)),'requestSHA':sha(r.read_bytes()),
                      'proof':str(c.relative_to(ROOT)),'proofSHA':sha(c.read_bytes()),'proofSeal':y['seal']}
                     for _,y,r,c in one],
                'batchSeal':proof['seal'],'batchProofSHA':sha((E/'receipts'/f'{name}-proof.json').read_bytes()),
                'cases':[{'status':r['result']['primaryStatus'],'counts':r['result']['counts'],'requirementRef':r['requirementRef']}
                         for r in last_batch['requirements']],
                'rounds':records,'mediansNs':{mode:{'elapsed':med(mode),**{k:med(mode,k) for k in ('qualifier','ingest','monitor')}}
                                              for mode in ('batch','single')}}

def main():
    # Fixed workload and repeat budget. Mixed OPEN control only one pair.
    out={'format':'sbs.same-transaction-batch-comparison/1','scope':'STATIC_EXPLICIT_PROOF_CHECKS_ON_EXACT_DISPOSABLE_SOURCE_BYTES',
         'method':'same process, same existing qualifier subprocess and typed roster, alternating check order; wall clock including static qualifier process startup; excludes output file IO/production execution',
         'actualRuntime':'UNKNOWN','mayPromoteLive':False,'actualProbeExecuted':False,
         'cases':[run_case('ts-two',3),run_case('python-three',3),run_case('ts-mixed-two',1)]}
    print(canonical(out))
if __name__=='__main__':main()
