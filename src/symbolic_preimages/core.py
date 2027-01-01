"""Finite/cofinite algebra for a separately qualified mathematical carrier.
No source syntax, wire decoding or actual observation authority is owned here.
"""
from dataclasses import dataclass

if not __debug__:
    raise ValueError("SYMBOLIC_PREIMAGE_OPTIMIZED_RUNTIME")

@dataclass(frozen=True)
class Set:
    # Membership in the qualified carrier D = tail XOR listed membership.
    tail:bool
    support:frozenset
    def has(self,x): return self.tail ^ (x in self.support)

EMPTY=Set(False,frozenset())
ALL=Set(True,frozenset())
def finite(*x): return Set(False,frozenset(x))
def neg(s): return Set(not s.tail,s.support)
def combine(a,b,op):
    tail=op(a.tail,b.tail)
    return Set(tail,frozenset(x for x in a.support|b.support if op(a.has(x),b.has(x))!=tail))
def meet(a,b):return combine(a,b,lambda x,y:x and y)
def union(a,b):return combine(a,b,lambda x,y:x or y)
def minus(a,b):return meet(a,neg(b))

@dataclass(frozen=True)
class Parts:
    true:Set
    false:Set
    unknown:Set

def checked(parts,region,provider):
    ts,fs,us=parts.true,parts.false,parts.unknown
    for s in (ts,fs,us,region): assert all(provider.in_domain(x) for x in s.support)
    assert provider.empty(meet(ts,fs)) and provider.empty(meet(ts,us)) and provider.empty(meet(fs,us))
    assert provider.equal(union(ts,union(fs,us)),region)
    for s in (ts,fs,us):
        w=provider.witness(s)
        assert (w is None)==provider.empty(s)
        assert w is None or provider.in_domain(w) and s.has(w) and region.has(w)
    return parts

def total(t,region):return Parts(meet(t,region),minus(region,t),EMPTY)
def unresolved(region):return Parts(EMPTY,EMPTY,region)

def validate(expr,p,*,predicate=True,budget=None):
    if budget is None:budget=[0]
    budget[0]+=1
    assert budget[0]<=160 and type(expr) is list and expr and type(expr[0]) is str,'FORMULA_BUDGET_OR_SHAPE'
    op,*a=expr
    if op=='lit':
        assert len(a)==1
        v=p.literal(a[0]); assert not predicate or v[0]=='BOOL','PREDICATE_LITERAL'
    elif not predicate:
        if op=='read':assert len(a)>=2 and a[0] in ('params','outcome') and all(type(x) is str for x in a),'READ_SCOPE'
        elif op=='array':
            for x in a:validate(x,p,predicate=False,budget=budget)
        else:raise AssertionError('TERM_GRAMMAR')
    elif op in ('eq','ne','contains'):
        assert len(a)==2
        for x in a:validate(x,p,predicate=False,budget=budget)
    elif op=='not':
        assert len(a)==1;validate(a[0],p,budget=budget)
    elif op=='and':
        assert a
        for x in a:validate(x,p,budget=budget)
    else:raise AssertionError('PREDICATE_GRAMMAR')

def term(expr,p,cell):
    op,*a=expr
    if op=='lit':return ('CONST',p.literal(a[0]))
    if op=='read':return p.read(cell,tuple(a))
    if op=='array':return ('ARRAY',tuple(term(x,p,cell) for x in a))
    raise AssertionError('UNVALIDATED_TERM')

def defined(t):
    if t[0]=='MISSING':return False
    if t[0]=='ARRAY':return all(map(defined,t[1]))
    # Scalar constructors are admitted by the provider, not this algebra.
    assert t[0] in ('CONST','SYMBOLIC')
    return True

def equality(a,b,p):
    # All term reads are eager BEFORE shape/value equality, even if their array
    # equality/contains would otherwise have a known early mismatch/match.
    if not defined(a) or not defined(b):return None
    if a[0]=='ARRAY' or b[0]=='ARRAY':
        if a[0]!=b[0] or len(a[1])!=len(b[1]):return EMPTY
        xs=[equality(x,y,p) for x,y in zip(a[1],b[1])]
        if any(x is None for x in xs):return None
        t=ALL
        for x in xs:t=meet(t,x)
        return t
    return p.scalar_equality(a,b)

def classify(expr,p,cell,region,stats):
    # No formula or atom read when a prior ordered operand removed all points.
    if p.empty(region):return Parts(EMPTY,EMPTY,EMPTY)
    stats['visited']+=1
    op,*a=expr
    if op=='lit':r=total(ALL if p.literal(a[0])[1] else EMPTY,region)
    elif op=='not':
        v=classify(a[0],p,cell,region,stats);r=Parts(v.false,v.true,v.unknown)
    elif op=='and':
        prefix=region;f=u=EMPTY
        for x in a:
            v=classify(x,p,cell,prefix,stats);f=union(f,v.false);u=union(u,v.unknown);prefix=v.true
        r=Parts(prefix,f,u)
    else:
        stats['atoms']+=1
        l,b=term(a[0],p,cell),term(a[1],p,cell)
        if op=='contains':
            if not defined(l) or not defined(b) or l[0]!='ARRAY':t=None
            else:
                xs=[equality(x,b,p) for x in l[1]]
                if any(x is None for x in xs):t=None
                else:
                    t=EMPTY
                    for x in xs:t=union(t,x)
        else:t=equality(l,b,p)
        if t is not None:stats['support'].update(t.support)
        if t is None:r=unresolved(region)
        elif op=='ne':r=total(neg(t),region)
        else:r=total(t,region)
    return checked(r,region,p)

def assess(expr,p):
    """Mathematical consumer of an independently admitted closed provider.
    It is not source/provider admission or a trusted external proof interface.
    """
    validate(expr,p)
    stats={'visited':0,'atoms':0,'support':set()};T=F=U=EMPTY;by=[]
    for c,C in p.cells:
        a=classify(expr,p,c,C,stats)
        by.append((c['id'],a));T=union(T,a.true);F=union(F,a.false);U=union(U,a.unknown)
    r=checked(Parts(T,F,U),ALL,p)
    verdict='UNSAT_CONDITIONAL' if not p.empty(T) else 'SAT_CONDITIONAL' if p.empty(U) else 'UNKNOWN'
    return r,by,stats,verdict

def label(r,x):
    assert sum(s.has(x) for s in (r.true,r.false,r.unknown))==1
    return 'T' if r.true.has(x) else 'F' if r.false.has(x) else 'U'
