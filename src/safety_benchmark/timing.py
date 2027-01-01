"""Optional small local samples; never used to decide mathematical validity."""
import time,statistics
from ..horizon_rank import rank
from . import cases,prefix,chain

REPS=3


def sample(fn,batch=1):
    raw=[]
    for _ in range(REPS):
        start=time.perf_counter_ns()
        for _ in range(batch):fn()
        raw.append((time.perf_counter_ns()-start)//batch)
    return {'medianNs':int(statistics.median(raw)),'samplesNs':raw,'batch':batch,'reps':REPS}


def break_even(setup,direct,warm):
    # strict inequality: setup + N*warm < N*direct. Common identical source
    # qualification on both routes cancels. No break-even for warm>=direct.
    return None if warm>=direct else setup//(direct-warm)+1


def measure():
    # Source is re-admission of frozen archive, not original source capture,
    # actual app, external effect, reset or full production synthesis.
    a,m,s=cases.actual();p=rank.issue(a,m,s)
    actual={'archiveAdmissionAndModelSetup':sample(cases.actual),
            'directSharedPrefixH4':sample(lambda:prefix.direct(a,m,4),batch=3),
            'nativeRankIssueIncludingInternalVerify':sample(lambda:rank.issue(a,m,s),batch=3),
            'warmRankRecheckAndQuery':sample(lambda:(rank.verify(a,m,s,p),rank.query(p,4)),batch=3),
            'warmQueryOfAlreadyCheckedRank':sample(lambda:rank.query(p,4),batch=100)}
    B=actual['nativeRankIssueIncludingInternalVerify']['medianNs'];D=actual['directSharedPrefixH4']['medianNs']
    actual['breakEvenStrictN']={'recheckEach':break_even(B,D,actual['warmRankRecheckAndQuery']['medianNs']),
                                'alreadyCheckedQuery':break_even(B,D,actual['warmQueryOfAlreadyCheckedRank']['medianNs']),
                                'commonArchiveSetupCancels':True}
    s=chain.spec(6);lp=chain.issue(s);ea,em=chain.explicit(s)
    scope={**cases.synthetic_scope('neighbor-6-timing'),'descriptorRef':chain.qualify(s)['specRef']}
    ep=rank.issue(ea,em,scope)
    struct={'n':6,'H':3,'descriptorQualificationOnly':sample(lambda:chain.qualify(s),batch=3),
            'directDSLIncludingQualification':sample(lambda:chain.direct(s,3)),
            'localProofIssueIncludingQualification':sample(lambda:chain.issue(s),batch=3),
            'localIndependentProofCheckIncludingQualification':sample(lambda:chain.verify(s,lp),batch=3),
            'explicitGraphConstructionIncludingQualification':sample(lambda:chain.explicit(s),batch=3),
            'explicitRankIssueIncludingInternalVerify':sample(lambda:rank.issue(ea,em,scope),batch=3),
            'explicitRankRecheckAndQuery':sample(lambda:(rank.verify(ea,em,scope,ep),rank.query(ep,3)),batch=3)}
    lB=struct['localProofIssueIncludingQualification']['medianNs'];lV=struct['localIndependentProofCheckIncludingQualification']['medianNs']
    lD=struct['directDSLIncludingQualification']['medianNs']
    # Each of the measured whole functions already includes descriptor
    # qualification. Do not add the isolated descriptor timing a second time.
    struct['breakEvenStrictNRecheckEach']=break_even(lB,lD,lV)
    oa,om=cases.opaque(32);os=cases.synthetic_scope('opaque-timing');qa,qm,q=cases.quotient_opaque(oa,om)
    opaque={'n':32,'fullTableQualificationAndQuotientSetup':sample(lambda:cases.quotient_opaque(oa,om),batch=5),
            'qualifiedQuotientRankIssueIncludingInternalVerify':sample(lambda:rank.issue(qa,qm,{**os,'qualification':q}),batch=3),
            'explicitRankIssueIncludingInternalVerify':sample(lambda:rank.issue(oa,om,os),batch=3)}
    return {'format':'sbs.safety-benchmark-timing/1','unit':'ns per invocation','samples':REPS,
            'actualArchive':actual,'declaredChain':struct,'opaqueTable':opaque,
            'wallTimeScope':'small local interpreted-model samples only; model admission/pure verification, no application execution',
            'liveRuntime':'UNKNOWN','productionSpeedupClaim':False}
