"""Restricted reader of already reverified Stage80 generated term roles.
No arbitrary array value execution or source/clock authority.
"""
from dataclasses import dataclass
from .. import wave_chain_roster as native
from ...feedback.runtime import canonical,digest
from ...obligation.machine import need

class MissingFact(ValueError):pass
class NeedsMember(ValueError):pass

@dataclass(frozen=True)
class OrderedTerm:
    kind:str

EMPTY=OrderedTerm('EMPTY')
INPUT=OrderedTerm('SAME_BOUND_BEFORE_RETIRED')

def same(a,b):return canonical(a)==canonical(b)
def bit(v):
    need(type(v) is bool,'GENERATED_BOOL_TERM');return v

def number(v):
    need(type(v) is int,'GENERATED_INT_TERM');return v

def fact(facts,k):
    if k not in facts:raise MissingFact(k)
    return facts[k]

def read(t,facts,literal=None,literal_given=False,member=None):
    """Only declared Stage80 term tags and scalar carrier facts.
    Ordered input/empty are scoped symbolic tokens, never fake concrete arrays.
    """
    need(type(t) is list and bool(t) and type(t[0]) is str,'GENERATED_TERM')
    op,*a=t
    def go(x):return read(x,facts,literal,literal_given,member)
    if op=='lit':
        need(len(a)==1 and (a[0] is None or type(a[0]) in (int,bool,str)),'GENERATED_TERM_LITERAL');return a[0]
    if op=='var':
        need(len(a)==1 and a[0] in ('readerCount','slot','literal'),'GENERATED_UNSUPPORTED_TERM_VAR')
        if a[0]=='literal':
            need(literal_given,'GENERATED_LITERAL_NOT_QUALIFIED');return literal
        return number(fact(facts,'n' if a[0]=='readerCount' else 'i'))
    if op=='orderedInput':
        need(a==['retired'],'GENERATED_ORDERED_PORT');return INPUT
    if op=='orderedEmpty':
        need(not a,'GENERATED_ORDERED_PORT');return EMPTY
    if op=='isEmpty':
        need(len(a)==1,'GENERATED_EMPTY_TERM');x=go(a[0])
        need(x in (EMPTY,INPUT),'GENERATED_EMPTY_PORT')
        return True if x==EMPTY else not bit(fact(facts,'b'))
    if op=='not':
        need(len(a)==1,'GENERATED_TERM_ARITY');return not bit(go(a[0]))
    if op=='sub':
        need(len(a)==2,'GENERATED_TERM_ARITY');return number(go(a[0]))-number(go(a[1]))
    if op=='eq':
        need(len(a)==2,'GENERATED_TERM_ARITY');x,y=go(a[0]),go(a[1])
        # No comparison on arbitrary vector tokens or aliases. Generated
        # ordered joint equality is already a scoped structural expression.
        need(type(x) in (int,bool,str) and type(y) in (int,bool,str),'GENERATED_SCALAR_EQ')
        return same(x,y)
    if op=='positive':
        need(len(a)==1,'GENERATED_TERM_ARITY');return number(go(a[0]))>0
    if op=='engaged':
        need(a==[['var','slots'],['var','slot']],'GENERATED_ENGAGED_ROLE')
        return bit(fact(facts,'e'))
    if op=='countEqualsOccupied':
        need(a==[['var','readerCount'],['var','slots']],'GENERATED_COUNT_INVARIANT_ROLE')
        # Independently certified on every declared carrier state/slot.
        return bit(fact(facts,'countInvariant'))
    if op=='containsLiteral':
        need(len(a)==2,'GENERATED_MEMBER_ROLE')
        x,L=go(a[0]),go(a[1])  # literal availability/typing before constant rule
        need(x in (EMPTY,INPUT),'GENERATED_MEMBER_PORT')
        if x==EMPTY or not bit(fact(facts,'b')) or type(L) is not str or L not in ('A','B'):return False
        if member is None:raise NeedsMember('EXACT_BEFORE_STATE_TYPED_LITERAL')
        return bit(member)
    raise ValueError('GENERATED_UNSUPPORTED_TERM')

def facts(k):
    o,b,e,i=k[:4]
    need(type(o)is bool and type(b)is bool and type(e)is bool and type(i)is int and i in (0,1),'GENERATED_CELL_KEY')
    # Typed independent carrier fact, not source-transition semantics.
    return {'n':int(e)+int(o!=e),'b':b,'e':e,'i':i,'countInvariant':True}

def choose(paths,f):
    hit=[p for p in paths if all(bit(read(t,f)) for t in p['precondition']) and bit(read(p['guard'],f))]
    need(len(hit)==(1 if f['e'] else 0),'GENERATED_GUARD_COVERAGE')
    return hit[0] if hit else None

def role_terms(paths,chosen=None,typed=None):
    # Before terms must be the same independently derived across branches.
    base=paths[0]['roleMap'];need(all(same(p['roleMap']['nBefore'],base['nBefore']) and
      same(p['roleMap']['bBefore'],base['bBefore']) for p in paths),'GENERATED_BEFORE_TERM_AGREEMENT')
    terms={'n':base['nBefore'],'b':base['bBefore'],'i':['var','slot']}
    if chosen is not None:
        r=chosen['roleMap'];need(same(r['nMiddle'],r['nFinal']) and same(r['bBefore'],r['bMiddle']),'GENERATED_SHARED_ROLE_FRAME')
        terms.update(m=r['nMiddle'],ret=r['returnBool'],clear=r['clearExpressionCount'],clock=r['methodClock'],finalB=r['bFinal'])
        need(type(typed)is dict and set(typed)=={'kind','type','releaseKind','releaseType','releaseMarker'},'GENERATED_TYPED_OUTCOME_ROLES')
        terms.update({k:['lit',v] for k,v in typed.items()})
    return terms

def partial_read(t,common):
    try:return True,read(t,common)
    except MissingFact:return False,None

def common_facts(keys):
    allfacts=[facts(k) for k in keys]
    return {} if not allfacts else {k:v for k,v in allfacts[0].items() if all(same(x[k],v) for x in allfacts)}

def read_support(t):
    """Sufficient finite carrier fact support of this selected term only."""
    op,*a=t
    if op=='var':return {'readerCount':{'n'},'slot':{'i'},'literal':{'literal'}}[a[0]]
    if op=='orderedInput':return {'b'} # only emptiness read; selected member separately qualified
    if op=='engaged':return {'e','i'}
    if op=='countEqualsOccupied':return {'countInvariant'}
    if op=='lit' or op=='orderedEmpty':return set()
    if op=='containsLiteral':return {'b','literal','selectedBeforeMembership'}
    return set().union(*(read_support(x) for x in a if type(x)is list))
