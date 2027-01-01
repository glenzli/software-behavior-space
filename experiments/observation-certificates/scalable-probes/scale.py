"""Sound bounds, symmetry and independent factors for budgeted evidence games."""
from pathlib import Path
import hashlib,sys,itertools,functools,collections,math
ARCH=Path.home()/'lab/code-formalization/experiments/observation-certificates'
PIN='c27282f618c169163e0271e7ccddefc9dc0fc45e28064ffbf56cadcc93ac8916'
matches=[p.parent for p in ARCH.glob('*/SHA256SUMS') if hashlib.sha256(p.read_bytes()).hexdigest()==PIN]
BASE=matches[0] if len(matches)==1 else Path('/tmp/sbs-probe-language.o9UKxBTi')
if hashlib.sha256((BASE/'SHA256SUMS').read_bytes()).hexdigest()!=PIN:raise ValueError('probe predecessor pin')
for line in (BASE/'SHA256SUMS').read_text().splitlines():
    h,f=line.split(); 
    if hashlib.sha256((BASE/f).read_bytes()).hexdigest()!=h:raise ValueError('prior artifact drift '+f)
sys.path.insert(0,str(BASE))
import planner as P
import cases11 as C
from planner import need,digest,atom

def normalize_sig(S):
    return [{'lower':l,'upper':u,'weight':w} for (l,u),w in sorted(S.items()) if w]

def equivalence(m,S,Ps):
    """Exact quotient only by objective membership AND full response support
    vector on all retained probes. Not by truth language alone."""
    P.validate_probes(m,Ps);groups={}
    for i in range(m):
        key=(tuple(((l>>i)&1,(u>>i)&1) for l,u in sorted(S) if S[(l,u)]),
             tuple(tuple(r for r,v in sorted(p['responses'].items()) if v>>i&1) for p in Ps))
        groups.setdefault(key,[]).append(i)
    G=list(groups.values());mapping={i:j for j,v in enumerate(G) for i in v}
    def mask(x):return sum(1<<j for j,v in enumerate(G) if any(x>>i&1 for i in v))
    H=collections.Counter()
    for (l,u),w in S.items():H[(mask(l),mask(u))]+=w
    Q=[{**p,'responses':{r:mask(v) for r,v in p['responses'].items()}} for p in Ps]
    # Every signature/response bit is uniform per equivalence class.
    for v in G:
        for l,u in S:
            if S[(l,u)]:
                need(len({((l>>i)&1,(u>>i)&1) for i in v})==1,'nonuniform objective class')
        for p in Ps:
            for x in p['responses'].values():need(len({(x>>i)&1 for i in v})==1,'nonuniform response class')
    return len(G),dict(H),Q,{'groups':G,'mapping':mapping,'old_hypotheses':m,'new_hypotheses':len(G)}

def dominated_probes(Ps,K):
    """Probe q dominates p if cost q≤cost p and each q-compatible response
    subset is contained in some p-compatible response. This is sound only
    for pure candidate-filter queries and monotone unknown objective."""
    out={};P0=[(p,[x for _,x in P.successors(K,p)]) for p in Ps]
    for p,X in P0:
        for q,Y in P0:
            if p['id']==q['id'] or q['cost']>p['cost']:continue
            if all(any(y&~x==0 for x in X) for y in Y):
                # For mutual dominance at same cost remove deterministic
                # larger id only. Strict refinement may dominate either id.
                mutual=all(any(x&~y==0 for y in Y) for x in X)
                if q['cost']<p['cost'] or not mutual or q['id']<p['id']:
                    out[p['id']]=q['id'];break
    return out

class Factor:
    def __init__(self,m,S,Ps):
        P.validate_probes(m,Ps);self.m=m;self.S=S;self.Ps=Ps;self.full=(1<<m)-1;self.total=sum(S.values())
        self.binding=digest([m,normalize_sig(S),Ps]);self.profile_scans=0;self.local_nodes=0;self.dominated=0
    @functools.lru_cache(None)
    def profile(self,K):
        self.profile_scans+=len(self.S);return P.direct_profile(self.S,K)
    @functools.lru_cache(None)
    def moves(self,K):
        dom=dominated_probes(self.Ps,K);self.dominated+=len(dom)
        out=[]
        for p in self.Ps:
            if p['id'] in dom:continue
            X=tuple(sorted({y for _,y in P.successors(K,p)}))
            # Query that may return K itself cannot improve a robust budgeted
            # strategy versus simply skipping the probe in that worst branch.
            # For optimistic search retain it if another response improves.
            out.append((p['id'],p['cost'],X))
        return tuple(out)
    @functools.lru_cache(None)
    def local(self,K,b):
        self.local_nodes+=1;u=self.profile(K)['unknown'];out=(u,0,'')
        for id,c,X in self.moves(K):
            if c>b or K in X:continue
            vals=[self.local(x,b-c) for x in X];z=(max(t[0] for t in vals),c+max(t[1] for t in vals),id)
            if z<out:out=z
        return out
    @functools.lru_cache(None)
    def optimistic(self,K,b):
        z=self.profile(K)['unknown']
        # No probe dominance here: a refinement that is better in the worst
        # case may remove a favorable response of another probe. The best-case
        # relaxation must consider the whole original probe library.
        for p in self.Ps:
            c=p['cost']
            if c>b:continue
            for _,x in P.successors(K,p):
                if x!=K:z=min(z,self.optimistic(x,b-c))
        return z

def allocate(curves,B):
    """Min sum with independent integer per-factor budget b_j and ≤B total."""
    D={0:(0,())}
    for C in curves:
        T={}
        for n,(v,L) in D.items():
            for b,w in enumerate(C):
                if n+b>B:break
                z=(v+w,L+(b,));k=n+b
                if k not in T or z<T[k]:T[k]=z
        D=T
    return min(D.values())

class Game:
    def __init__(self,F,initial,limit=None,symmetry=True):
        self.F=F;self.initial=self.canon(initial) if symmetry else tuple(initial);self.limit=limit;self.symmetry=symmetry
        self.expanded=0;self.pruned=0;self.cut_branches=0;self.unexpanded=0;self.memo={};self.bounds_memo={};self.bound_checks=0;self.moves_count=0;self.proofs={}
    def canon(self,K):
        # Factor tags refer to exact binding classes. Symmetry only between
        # literally identical probe languages, costs and population.
        return tuple(sorted(K,key=lambda z:(z[0],z[1])))
    def key(self,K):return self.canon(K) if self.symmetry else tuple(K)
    def stop(self,K):return sum(self.F[i].profile(k)['unknown'] for i,k in K)
    def bounds(self,K,b):
        key=(K,b)
        if key in self.bounds_memo:return self.bounds_memo[key]
        self.bound_checks+=1
        opt=[[self.F[i].optimistic(k,a) for a in range(b+1)] for i,k in K]
        worst=[[self.F[i].local(k,a)[0] for a in range(b+1)] for i,k in K]
        L,_=allocate(opt,b);U,alloc=allocate(worst,b)
        # Simultaneous independent threshold adversaries. For fixed t, local
        # worst-cost-to-certify recursion ensures an adversary can keep
        # unknown≥V(K,t) against any stopping strategy spending ≤t local
        # budget. Budget allocation is adversarially coupled only by sum.
        thresholds=[]
        for t in range(b+1):
            w=[v[t] for v in worst];n=min(len(w),b//(t+1))
            lb=sum(w)-sum(sorted(w,reverse=True)[:n]);thresholds.append(lb)
        L=max(L,max(thresholds,default=0));need(L<=U,'invalid factorized bounds')
        z={'lower':L,'upper':U,'allocation':alloc,'optimistic_lower':allocate(opt,b)[0],'threshold_lower':max(thresholds,default=0)}
        self.bounds_memo[key]=z;return z
    def actions(self,K,b):
        seen=set()
        for j,(i,k) in enumerate(K):
            if self.symmetry and (i,k) in seen:continue
            seen.add((i,k))
            for id,c,X in self.F[i].moves(k):
                if c>b or k in X:continue
                Q=tuple(sorted({self.key(K[:j]+((i,x),)+K[j+1:]) for x in X}))
                yield id,c,j,Q
    def finish(self,K,b,w):
        q={'state':[list(x) for x in K],'budget':b,'upper':w['upper'],'policy':w['policy']}
        id=digest(q);self.proofs[id]=q;return {**w,'certificate_id':id}
    def verify_upper(self,id):
        used=set()
        def go(id):
            if id in used:return self.proofs[id]['upper']
            q=self.proofs[id];need(digest(q)==id,'policy seal')
            K=tuple(map(tuple,q['state']));b=q['budget'];p=q['policy'];u=q['upper']
            if p['kind']=='fixed-local-allocation':
                L=p['budgets'];need(len(L)==len(K) and all(x>=0 for x in L) and sum(L)<=b,'policy allocation')
                need(sum(self.F[i].local(k,a)[0] for (i,k),a in zip(K,L))==u,'fixed allocation upper proof')
            else:
                j=p['factor_index'];i,k=K[j];a=next(z for z in self.F[i].Ps if z['id']==p['probe']);c=a['cost']
                need(c==p['cost'] and c<=b,'policy response cost')
                want={self.key(K[:j]+((i,x),)+K[j+1:]) for _,x in P.successors(k,a)}
                children=p['children'];need({self.key(tuple(map(tuple,self.proofs[x]['state']))) for x in children}==want,'policy response coverage')
                need(all(self.proofs[x]['budget']==b-c for x in children),'policy child budget')
                need(max(go(x) for x in children)==u,'policy child upper')
            used.add(id);return u
        v=go(id);return v,{x:self.proofs[x] for x in sorted(used)}
    def solve(self,K,b):
        K=self.key(K);key=(K,b)
        if key in self.memo:return self.memo[key]
        z=self.bounds(K,b);L,U=z['lower'],z['upper'];proof={'kind':'fixed-local-allocation','budgets':list(z['allocation'])}
        if L==U:
            w=self.finish(K,b,{'lower':L,'upper':U,'policy':proof,'bound':z});self.memo[key]=w;return w
        if self.limit is not None and self.expanded>=self.limit:
            self.unexpanded+=1;return self.finish(K,b,{'lower':L,'upper':U,'policy':proof,'bound':z,'unexpanded':True})
        self.expanded+=1;choices=[]
        for a,c,j,Q in self.actions(K,b):
            self.moves_count+=1;lb=max(self.bounds(q,b-c)['lower'] for q in Q)
            choices.append((lb,c,a,j,Q))
        choices.sort();lower_candidates=[self.stop(K)] # stop is exact candidate
        # Fixed allocation is a feasible full strategy, not necessarily a
        # first-action candidate. Lower bound remains over all first actions.
        for lb,c,a,j,Q in choices:
            if lb>=U:self.pruned+=1;lower_candidates.append(lb);continue
            sub=[];mxl=0;mxu=0;cut=False
            # Largest lower first can produce an early sound rejection.
            for q in sorted(Q,key=lambda q:(-self.bounds(q,b-c)['lower'],q)):
                w=self.solve(q,b-c);mxl=max(mxl,w['lower']);mxu=max(mxu,w['upper']);sub.append((q,w))
                if mxl>=U:
                    cut=True;self.cut_branches+=len(Q)-len(sub);break
            lower_candidates.append(max(lb,mxl))
            if not cut and mxu<U:U=mxu;proof={'kind':'first-probe','factor_index':j,'probe':a,'cost':c,'children':[w['certificate_id'] for q,w in sub]}
        # If no actual first action improved the allocation, it is still
        # a feasible upper. Lower of all choices plus stop, strengthened by
        # admissible generic bound. Pruned actions include their valid LB.
        L=max(L,min(lower_candidates));need(L<=U,'branch bound crossed')
        w=self.finish(K,b,{'lower':L,'upper':U,'policy':proof,'bound':z})
        if L==U:self.memo[key]=w
        return w
    def run(self,b):
        z=self.solve(self.initial,b);u,g=self.verify_upper(z['certificate_id']);need(u==z['upper'],'root policy proof')
        return {**z,'upper_policy_certificate':g,'initial':self.initial,'budget':b,'exact':z['lower']==z['upper'],
              'expanded_states':self.expanded,'pruned_first_actions':self.pruned,'cut_remaining_response_branches':self.cut_branches,'unexpanded_bound_returns':self.unexpanded,
              'bound_states':self.bound_checks,'evaluated_first_actions':self.moves_count,'proved_exact_memo':len(self.memo)}

def global_product_profile(parts):
    T=math.prod(t for t,g,e in parts);G=math.prod(g for t,g,e in parts);E=T-math.prod(t-e for t,g,e in parts)
    return {'total':T,'safe':G,'entailed_bad':E,'unknown':T-G-E}
def pareto(V,larger=True):
    V=set(V);return sorted(v for v in V if not any(x!=v and (all(a>=b for a,b in zip(x,v)) if larger else all(a<=b for a,b in zip(x,v))) for x in V))
def allocations(n,B):
    if n==0:yield ();return
    for b in range(B+1):
        for tail in allocations(n-1,B-b):yield (b,)+tail

def product_bounds(F,K,B):
    """Alternative logical Cartesian word-domain objective. Retain 2D
    safe/entailed coordinates rather than only unknown. Independent probes
    and truth-disjunction; no assertion about interleaving unavailable paths."""
    @functools.lru_cache(None)
    def optimistic(i,k,b):
        f=F[i];q=f.profile(k);V={(q['safe'],q['entailed_bad'])}
        for p in f.Ps:
            if p['cost']<=b:
                for _,x in P.successors(k,p):
                    if x!=k:V.update(optimistic(i,x,b-p['cost']))
        return tuple(pareto(V,True))
    @functools.lru_cache(None)
    def feasible(i,k,b):
        f=F[i];v,spent,id=f.local(k,b)
        if not id:
            q=f.profile(k);return ((q['safe'],q['entailed_bad']),)
        p=next(x for x in f.Ps if x['id']==id);V=set()
        for _,x in P.successors(k,p):V.update(feasible(i,x,b-p['cost']))
        return tuple(pareto(V,False))
    lb=None;ub=None;plan=None;tested=0
    def risk(v):
        return global_product_profile([(F[i].total,g,e) for (i,k),(g,e) in zip(K,v)])['unknown']
    for a in allocations(len(K),B):
        l=[optimistic(i,k,b) for (i,k),b in zip(K,a)];u=[feasible(i,k,b) for (i,k),b in zip(K,a)]
        low=min(risk(v) for v in itertools.product(*l));high=max(risk(v) for v in itertools.product(*u));tested+=1
        lb=low if lb is None else min(lb,low)
        if ub is None or high<ub:ub=high;plan=a
    need(lb<=ub,'Cartesian product bounds crossed')
    return {'lower':lb,'upper':ub,'fixed_allocation':list(plan),'allocation_count':tested,'optimistic_profile_states':optimistic.cache_info().currsize,'feasible_profile_states':feasible.cache_info().currsize,
            'scope':'logical Cartesian scenario/word populations, independent hypothesis factors and disjunctive bad truth; not an unavailable-prefix interleaving'}
def capacity_reduce(F,multiplicity,b):
    """Exact capacity quotient for additive disjoint obligations: in each
    identical initial factor-state class, at most floor(b/min cost) fresh
    members can be touched on any budgeted response branch."""
    need(type(b)is int and b>=0,'capacity budget')
    K=[];offset=0;record=[]
    for (i,k),n in sorted(multiplicity.items()):
        need(type(n)is int and n>=1 and 0<k<=F[i].full,'factor multiplicity')
        c=min((p['cost'] for p in F[i].Ps),default=b+1)
        a=min(n,b//c);g=F[i].profile(k)['unknown']
        K.extend([(i,k)]*a);offset+=(n-a)*g
        record.append({'factor_binding':F[i].binding,'candidate_set':k,'original_copies':n,'active_slots':a,'untouched_constant':(n-a)*g,'minimum_probe_cost':c})
    return K,offset,record
