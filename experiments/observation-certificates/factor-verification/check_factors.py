"""Finite Boolean factor elimination sanity checks; not a product benchmark."""
from itertools import product, combinations
from random import Random

bits=(0,1)
def table(scope,predicate):
    scope=tuple(scope)
    return (scope,frozenset(a for a in product(bits,repeat=len(scope)) if predicate(a)))

def satisfied(f,assignment):
    scope,rows=f
    return tuple(assignment[v] for v in scope) in rows

def elim(factors,order):
    fs=list(factors); assignments=0; width=0
    for v in order:
        used=[f for f in fs if v in f[0]]
        fs=[f for f in fs if v not in f[0]]
        nbr=tuple(sorted(set().union(*(set(f[0]) for f in used))-{v}))
        width=max(width,len(nbr)); rows=set()
        # Deliberately count every neighbor+v assignment independently of
        # short-circuiting. This is the explicit-table algorithm proved in memo.
        for a in product(bits,repeat=len(nbr)):
            ok=False
            env=dict(zip(nbr,a))
            for x in bits:
                assignments+=1
                env[v]=x
                if all(satisfied(f,env) for f in used): ok=True
            if ok: rows.add(a)
        fs.append((nbr,frozenset(rows)))
    return fs,assignments,width

def existential_brute(fs,variables):
    count=0; result=False
    for a in product(bits,repeat=len(variables)):
        count+=1
        env=dict(zip(variables,a))
        if all(satisfied(f,env) for f in fs): result=True
    return result,count

def chain(n):
    fs=[table((0,),lambda t:t==(0,)),
        table((n-1,),lambda t:t==(1,))]
    fs += [table((i,i+1),lambda t:t[0]==t[1]) for i in range(n-1)]
    return fs

print('equivalence-chain contradiction (full enumeration vs factor table rows)')
for n in (2,4,8,12,16):
    f=chain(n)
    out,work,w=elim(f,range(n))
    assert w==1 and not all(satisfied(g,{}) for g in out)
    answer,base=existential_brute(f,range(n))
    assert not answer and base==2**n and work==4*(n-1)+2
    print(f'n={n}: full={base}; elimination={work}; induced_width={w}')

# Mixed tiny Boolean factors, including disconnected/unary/empty constraints.
rng=Random(96)
for trial in range(128):
    n=1+rng.randrange(5)
    factors=[]
    for _ in range(1+rng.randrange(8)):
        k=rng.randrange(min(3,n)+1)
        scope=tuple(sorted(rng.sample(range(n),k)))
        rows=frozenset(a for a in product(bits,repeat=k) if rng.randrange(2))
        factors.append((scope,rows))
    order=list(range(n));rng.shuffle(order)
    out,_,_=elim(factors,order)
    exact,_=existential_brute(factors,range(n))
    assert exact==all(satisfied(f,{}) for f in out)
print('128 arbitrary small factor fixtures: exact result compared')

# Shared selector star, bad union clause with all independent leaves feasible
# under ONE shared g, not independently chosen g.
for _ in range(128):
    n=1+rng.randrange(6)
    f=[frozenset(a for a in product(bits,repeat=2) if rng.randrange(2)) for _ in range(n)]
    bad=[frozenset(a for a in product(bits,repeat=2) if rng.randrange(2)) for _ in range(n)]
    full=any(all((a[0],a[i+1]) in f[i] for i in range(n)) and any((a[0],a[i+1]) in bad[i] for i in range(n))
             for a in product(bits,repeat=n+1))
    fact=any(all(any((g,x) in f[i] for x in bits) for i in range(n))
             and any(any((g,x) in f[i] and (g,x) in bad[i] for x in bits) for i in range(n)) for g in bits)
    assert full==fact
print('128 shared-selector bad-union fixtures: exact result compared')

# Parity counterfamily: no strict coordinate marginal reveals empty join.
comparisons=0
for n in range(2,9):
    even={a for a in product(bits,repeat=n) if sum(a)%2==0}
    odd={a for a in product(bits,repeat=n) if sum(a)%2==1}
    assert not even&odd
    for k in range(n):
        for scope in combinations(range(n),k):
            p=lambda R: {tuple(a[i] for i in scope) for a in R}
            assert p(even)==p(odd)==set(product(bits,repeat=k))
            comparisons+=1
print(f'parity: {comparisons} proper marginals equal, full join empty')

# Quantifier-respecting width example: baseline bit v=0 connected
# to all outside bits r_i, requiring equality. Eliminate centre FIRST.
for n in range(2,11):
    fs=[table((0,i),lambda a:a[0]==a[1]) for i in range(1,n+1)]
    remaining,work,w=elim(fs,[0])
    assert w==n and work==2**(n+1) and len(remaining)==1
    assert remaining[0][1]==frozenset({(0,)*n,(1,)*n})
    # ordinary existential order: leaves first then centre
    _,_,w2=elim(fs,list(range(1,n+1))+[0])
    assert w2==1
print('quantifier order star: ordinary width 1, baseline-first width n; exact projected relation all-equal')
