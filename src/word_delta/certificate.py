"""Controlled-point deterministic cardinality change receipt."""
from ..feedback.runtime import canonical,digest,files
from ..obligation.machine import need
from ..environment import certificate as env_certificate,check
from ..enforcement.domain import census
from . import admission,impact,count

H=4


def tools():
    return {'nativeEnvironment':env_certificate._tools('storybook'),**files('scripts/word_delta.py',
        'src/capabilities/evidence.py','src/enforcement/domain.py','src/feedback/runtime.py',
        *(f'src/word_delta/{n}.py' for n in ('__init__','admission','impact','count','certificate')))}


def bind():
    old,new,left,right,scope=admission.admit();solution,changes=impact.update(left,right,old['solution'])
    old_mask=old['solution']['lower']['layers'][-1];fresh_mask=solution['lower']['layers'][-1]
    A=count.automaton(left,old_mask);B=count.automaton(right,fresh_mask)
    need(solution['lower']==solution['upper'],'WORD_NEW_UPPER_NOT_EXACT')
    return old,new,left,right,scope,solution,changes,A,B


def bounds(old,left,d):
    # Existing terminal census: unknown prefixes carry all syntactic suffixes
    # only as an optimistic upper bound. They are not known safe paths.
    optimistic=census(left,H,old['solution']['upper']['layers'][-1])
    upper=optimistic['safe']+optimistic['unknown']
    need(d['insertionOnly'] and optimistic['safe']==d['oldCount'] and optimistic['bad']==0
         and d['oldCount']<=d['newCount']<=upper,'WORD_BOUND_DIRECTION')
    return {'H':H,'alphabetWords':len(left['actions'])**H,'oldKnownSafe':d['oldCount'],'oldSelectedSafeRetained':d['oldCount'],
            'oldOptimisticKnown':optimistic['safe'],'oldUnknownSuffixUpperOnly':optimistic['unknown'],
            'oldOptimisticUpper':upper,'newExactOnAdmittedDriver':d['newCount'],
            'addedDistinctWords':d['addedDistinctWords'],'oldUnknownFirstAtDepth':optimistic['firstAtDepth']['unknown'],
            'liveRuntime':'UNKNOWN'}


def issue():
    pins=tools();old,new,left,right,scope,solution,changes,A,B=bind()
    word=count.delta(A,B,H);need(count.verify(A,B,H,word),'WORD_DELTA_CHECK')
    body={'format':'sbs.word-delta/1','inputs':admission.PINS,'tools':pins,'scope':scope,'offerProof':solution,
          'impact':changes,'wordProof':word,'bounds':bounds(old,left,word),'liveRuntime':'UNKNOWN','mayPromoteLive':False}
    need(tools()==pins,'WORD_PROGRAM_DRIFT');return {**body,'seal':digest(body)}


def check_receipt(candidate):
    pins=tools();old,new,left,right,scope,solution,changes,A,B=bind()
    need(type(candidate) is dict and set(candidate)=={'format','inputs','tools','scope','offerProof','impact','wordProof','bounds','liveRuntime','mayPromoteLive','seal'}
         and candidate['format']=='sbs.word-delta/1','WORD_PROOF_FORMAT')
    need(candidate['inputs']==admission.PINS and candidate['tools']==pins and canonical(candidate['scope'])==canonical(scope)
         and candidate['liveRuntime']=='UNKNOWN' and candidate['mayPromoteLive'] is False,'WORD_SCOPE_DRIFT')
    need(candidate['seal']==digest({k:v for k,v in candidate.items() if k!='seal'}),'WORD_PROOF_SEAL')
    need(canonical(candidate['offerProof'])==canonical(solution) and canonical(candidate['impact'])==canonical(changes) and count.verify(A,B,H,candidate['wordProof']),
         'WORD_OFFER_OR_COUNT_DIFFERS')
    word=candidate['wordProof'];bound=bounds(old,left,word)
    need(canonical(candidate['bounds'])==canonical(bound) and tools()==pins,'WORD_BOUND_DIFFERS')
    return {'checked':True,'seal':candidate['seal'],'scopeRef':digest(scope),'liveRuntime':'UNKNOWN','mayPromoteLive':False,
            'impact':changes,'bounds':bound,'wordWork':word['work'],'firstEdgeTerms':[x['sum'] for x in word['terms']],
            'suffixImpact':word['suffixImpact']}


def reference():
    old,new,left,right,scope,solution,changes,A,B=bind()
    # Existing archived fresh solution is independent of our local proof;
    # checked here only for comparison. No fresh full solver is called.
    need(check.verify(right,new['solution']) and new['solution']==solution,'WORD_NATIVE_REFERENCE')
    mask=new['solution']['lower']['layers'][-1];all_words=census(right,H,mask)
    need(all_words['bad']==all_words['unknown']==0,'WORD_NATIVE_REFERENCE_OPEN')
    return {'checked':True,'newProofRef':new['seal'],'scopeRef':digest(scope),'safe':all_words['safe'],'H':H,'liveRuntime':'UNKNOWN'}
