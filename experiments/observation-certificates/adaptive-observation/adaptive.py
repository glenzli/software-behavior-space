"""Finite same-snapshot query planning. No application imports or third-party packages."""
from functools import lru_cache
from hashlib import sha256
import json


def canon(x):
    return json.dumps(x, ensure_ascii=True, sort_keys=True, separators=(',', ':'), allow_nan=False)


def digest(x):
    return sha256(canon(x).encode()).hexdigest()


def require(ok, why):
    if not ok:
        raise ValueError(why)


def atom(v):
    # Ordered words/event keys are encoded in canonical JSON; Bools and integers stay distinct.
    return canon(v)


def validate(g):
    require(set(g) == {'qualification','binding','cost','actions','rows'},'game schema')
    require(g['qualification'] in {'complete-stable-cut','incomplete','changing-cut'},'qualification')
    require(isinstance(g['binding'],dict) and g['binding'], 'scope/identity')
    cost,A,rows=g['cost'],g['actions'],g['rows']
    require(isinstance(cost,dict) and all(isinstance(f,str) and f and type(c) is int and c>0 for f,c in cost.items()),'positive integral read cost')
    require(isinstance(A,list) and A and all(isinstance(a,str) and a for a in A) and len(set(A))==len(A),'unique nonempty action alphabet')
    require(isinstance(rows,list) and rows,'empty support')
    ids=set()
    for r in rows:
        require(isinstance(r,dict) and set(r)=={'id','mass','obs','allowed'},'row schema')
        require(isinstance(r['id'],str) and r['id'] and r['id'] not in ids,'row identity')
        ids.add(r['id'])
        require(type(r['mass']) is int and r['mass']>0,'positive integral row mass')
        require(isinstance(r['obs'],dict) and set(r['obs'])==set(cost),'missing or extra observation')
        require(isinstance(r['allowed'],list) and all(isinstance(a,str) for a in r['allowed']) and len(set(r['allowed']))==len(r['allowed']) and set(r['allowed'])<=set(A),'row action set')
        for v in r['obs'].values():atom(v)
    return digest(g)


def fingerprint(B,n):
    return sha256(B.to_bytes((n+7)//8,'little')).hexdigest()


class BudgetExceeded(ValueError):pass


def solve(g, *, max_subproblems=30000):
    require(type(max_subproblems) is int and max_subproblems>0,'bad search budget')
    try:return _solve(g,max_subproblems)
    except BudgetExceeded:
        return {'binding':digest(g),'status':'UNKNOWN','reason':'search-budget-exhausted','max_subproblems':max_subproblems}


def _solve(g,max_subproblems):
    key=validate(g)
    if g['qualification']!='complete-stable-cut':
        return {'binding':key,'status':'UNKNOWN','reason':g['qualification']}
    rows=g['rows']; A=sorted(g['actions']); cost=g['cost']; n=len(rows)
    for row in rows:
        if not row['allowed']:
            return {'binding':key,'status':'NO_ACTION_IN_DECLARED_ROW','row':row['id']}
    feats=sorted(cost); F={f:{} for f in feats}; allow={a:0 for a in A}
    for i,r in enumerate(rows):
        p=1<<i
        for f,m in F.items():
            v=atom(r['obs'][f]);m[v]=m.get(v,0)|p
        for a in r['allowed']:allow[a]|=p
    root=(1<<n)-1
    bysig={}
    for i,r in enumerate(rows):
        sig=tuple(atom(r['obs'][f]) for f in feats)
        bysig[sig]=bysig.get(sig,0)|(1<<i)
    def common(B):
        return next((a for a in A if B & ~allow[a]==0),None)
    # Separating every possible supplier field gives the finest transcript. If it has
    # a bad cell no decision tree can have a safer leaf containing those rows.
    for B in bysig.values():
        if common(B) is None:
            witness={a:rows[((B & ~allow[a])&-(B & ~allow[a])).bit_length()-1]['id'] for a in A}
            return {'binding':key,'status':'NO_SNAPSHOT_POLICY','exclusions':witness}
    masses=[r['mass'] for r in rows];unit=all(x==1 for x in masses)
    @lru_cache(None)
    def weight(B):
        return B.bit_count() if unit else sum(masses[i] for i in range(n) if (B>>i)&1)
    @lru_cache(None)
    def splits(B,f):
        return tuple((k,K) for k,M in sorted(F[f].items()) if (K:=B&M))
    @lru_cache(None)
    def terminal(B):return common(B)
    # Total read cost over all row mass, restricted by a hard per-path cap.
    work=[0]
    @lru_cache(None)
    def V(B,b):
        work[0]+=1
        if work[0]>max_subproblems:raise BudgetExceeded('stop before new obligation')
        t=terminal(B)
        if t is not None:return (0,'!',t)
        best=(None,None,None)
        for f in feats:
            c=cost[f]
            if c>b:continue
            groups=splits(B,f)
            if len(groups)<2:continue
            rest=0
            for _,K in groups:
                v=V(K,b-c)[0]
                if v is None:break
                rest+=v
            else:
                opt=c*weight(B)+rest
                if best[0] is None or (opt,f)<(best[0],best[2]):best=(opt,'?',f)
        return best
    # Feasibility is monotone in the budget. Avoid enumerating every integer or every
    # subset sum under large, heterogeneous declared weights.
    cap=sum(cost.values());lo=-1;hi=0
    while V(root,hi)[0] is None:
        lo=hi
        if hi==cap:raise ValueError('complete projection contradiction')
        hi=min(cap,max(1,hi*2))
    while hi-lo>1:
        mid=(lo+hi)//2
        if V(root,mid)[0] is None:lo=mid
        else:hi=mid
    b=hi
    def policy(B,left):
        v,op,k=V(B,left)
        if op=='!':return {'act':k}
        return {'read':k,'if':{s:policy(K,left-cost[k]) for s,K in splits(B,k)}}
    # Lower-bound witness DAG: at every row subset budget, any nonconstant
    # affordable first query either has an impossible outcome or pays at least
    # the stated mass. Leaves with lower bound 0 are tautological.
    table={}
    @lru_cache(None)
    def sign(B,left):
        id=f'{left}:'+fingerprint(B,n)
        v=V(B,left)[0]
        if id in table:raise ValueError('proof node key collision')
        record={'lower':v};table[id]=record
        if v==0:return id
        alternatives={}
        for f in feats:
            c=cost[f]
            if c>left:continue
            groups=splits(B,f)
            if len(groups)<2:continue
            failed=next(((s,K) for s,K in groups if V(K,left-c)[0] is None),None)
            if failed is not None:
                s,K=failed;alternatives[f]={'impossible':s,'node':sign(K,left-c)}
            else:
                alternatives[f]={'all':{s:sign(K,left-c) for s,K in groups}}
        record['alternatives']=alternatives
        return id
    lower=sign(root,b)
    prev=sign(root,b-1) if b else None
    return {'binding':key,'status':'CERTIFIED_OPTIMUM','worst':b,'mass_total_cost':V(root,b)[0],
            'mass':weight(root),'policy':policy(root,b),'lower_at_worst':lower,
            'lower_before_worst':prev,'nodes':table}
