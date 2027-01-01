from pathlib import Path
import sys,json,itertools,collections,random,math,copy
from scale import *
def direct_pool(F,K,product=False):
    V=[P.direct_profile(F[i].S,k) for i,k in K]
    if product:return global_product_profile([(F[i].total,v['safe'],v['entailed_bad']) for (i,k),v in zip(K,V)])['unknown']
    return sum(v['unknown'] for v in V)
def brute(F,K,B,product=False):
    """Exact ordered direct game without symmetry, dominance, bounds or
    fixed-budget decomposition. Only small finite control instances."""
    @functools.lru_cache(None)
    def v(K,b):
        z=direct_pool(F,K,product)
        for j,(i,k) in enumerate(K):
            for p in F[i].Ps:
                if p['cost']>b:continue
                q=max(v(K[:j]+((i,x),)+K[j+1:],b-p['cost']) for _,x in P.successors(k,p))
                z=min(z,q)
        return z
    out=v(tuple(K),B)
    return out,v.cache_info().currsize

def pair_product_oracle(F,K):
    # Directly enumerate pairs of signature-cell classes and candidate
    # tuples: lower global OR evaluated under every candidate tuple; upper OR
    # under any. Valid for logical Cartesian product with independent
    # hypothesis choices, not temporal product with unavailable lower slots.
    T=G=E=0;choices=[tuple(i for i in range(f.m) if k>>i&1) for f,k in zip(F,K)]
    for z in itertools.product(*(list(f.S.items()) for f in F)):
        weights=math.prod(w for s,w in z);T+=weights;allbad=True;maybad=False
        for i in itertools.product(*choices):
            allbad &= any(l>>j&1 for ((l,u),w),j in zip(z,i))
            maybad |= any(u>>j&1 for ((l,u),w),j in zip(z,i))
        if not maybad:G+=weights
        if allbad:E+=weights
    return {'total':T,'safe':G,'entailed_bad':E,'unknown':T-G-E}

def random_factor(r,m):
    S=collections.Counter();all=(1<<m)-1
    for _ in range(r.randint(3,9)):
        u=r.randrange(1<<m);l=r.randrange(1<<m)&u;S[l,u]+=r.randint(1,13)
    Ps=[]
    for j in range(r.randint(2,4)):
        x=r.randint(1,all);y=(all^x)|r.randrange(1<<m)
        Ps.append({'id':'p'+str(j),'cost':r.randint(1,2),'responses':{'a':x,'b':y or x}})
    return Factor(m,dict(S),Ps)
def copies(m,S,Ps,n):
    """Controlled duplicate names with identical hazard and response
    signatures. Exact quotient should recover the original (up to aliases)."""
    def lift(K):return sum(1<<(i*n+j) for i in range(m) if K>>i&1 for j in range(n))
    T={(lift(l),lift(u)):w for (l,u),w in S.items()}
    Q=[{**p,'responses':{r:lift(K) for r,K in p['responses'].items()}} for p in Ps]
    return m*n,T,Q

def compute():
    names,S,Ps,*_=C.paint(20);m=len(names);n,H,Q,eq=equivalence(m,S,Ps);f=Factor(n,H,Q)
    need(n==9 and m==10,'Paint equivalent source decision tables')
    base=P.solve(m,S,Ps,4)['value'];need(base==f.local(f.full,4)[0]==0,'quotient local value')
    # Explicit large duplicate controlled hypothesis family, no 2^m profile
    # table at any point; bitsets and sparse cell scans only.
    M,L,Z=copies(m,S,Ps,20);d,G,W,eq2=equivalence(M,L,Z);q=Factor(d,G,W)
    need(M==200 and d==n and q.local(q.full,3)[0]==f.local(f.full,3)[0],'duplicate class quotient')
    raw=Factor(M,L,Z);need(raw.local(raw.full,3)[0]==q.local(q.full,3)[0],'sparse uncompressed large family oracle')
    out={'equivalence':{'source_quotient':eq,'controlled_duplicate_quotient':eq2,'raw_candidate_count':M,'raw_sparse_signatures':len(L),
                       'raw_sparse_profile_scans':raw.profile_scans,'raw_local_decision_nodes':raw.local_nodes,
                       'quotient_profile_scans':q.profile_scans,'quotient_local_decision_nodes':q.local_nodes,'local_value_budget3':q.local(q.full,3)[0]},
         'factor_games':{},'joint_product':{}}
    # Same truth language is not enough to merge response correlations:
    # A=(p0,q1), B=(p1,q0), C=(p0,q0). A/B both safe, C bad.
    S0={(4,4):1};P0=[{'id':'p','cost':1,'responses':{'0':5,'1':2}},{'id':'q','cost':1,'responses':{'0':6,'1':1}}];r,H0,Q0,E0=equivalence(3,S0,P0)
    need(r==3,'unsafe language-only alias')
    # Union-response merged A/B class spuriously admits both 0 answers in
    # succession, while original closed deterministic family does not.
    SM={(2,2):1};PM=[{'id':'p','cost':1,'responses':{'0':3,'1':1}},{'id':'q','cost':1,'responses':{'0':3,'1':1}}]
    x=P.solve(3,S0,P0,2)['value'];y=P.solve(2,SM,PM,2)['value'];need(x==0 and y==1,'response correlation merge counterexample')
    out['equivalence']['objective_only_counterexample']={'true_value':x,'union_response_merge_value':y,'safe_quotient_groups':E0['groups']}
    # Exact small independent source-copy games against unpruned ordered
    # oracle, and compare symmetry vs ordered B&B with identical bindings.
    small=[]
    for ncopy,b in ((1,3),(2,2),(2,3),(3,2)):
        K=[(0,f.full)]*ncopy;v,nodes=brute([f],K,b)
        a=Game([f],K).run(b);o=Game([f],K,symmetry=False).run(b)
        need(a['exact'] and o['exact'] and a['upper']==o['upper']==v,'small independent source-factor exact oracle')
        small.append({'copies':ncopy,'budget':b,'ordered_raw_oracle_nodes':nodes,'value':v,'symmetric':a,'ordered_bnb':o})
    out['factor_games']['small_exact']=small
    # Big hypothesis product, explicitly independent replicated obligations
    # with disjoint scenario tags, NOT a claim of actual app factorization.
    for ncopy,b,limit in ((4,4,200),(12,4,200),(24,2,200),(24,4,300),(24,6,300)):
        K=[(0,f.full)]*ncopy;z=Game([f],K,limit=limit).run(b)
        out['factor_games'][f'{ncopy}copies-budget{b}']={'hypothesis_product_count':f.m**ncopy,'uncompressed_named_count':m**ncopy,'raw_word_population':f.total*ncopy,
            'initial_unknown':f.profile(f.full)['unknown']*ncopy,'search_limit':limit,'result':z}
    # Exact capacity reduction: any policy with budget B and minimum
    # probe cost c can touch at most floor(B/c) distinct interchangeable
    # members of each identical root class on any response branch.
    for nc,b,lim in ((4,2,200),(24,2,200),(24,4,300),(24,6,300),(10000,2,200)):
        K,off,rec=capacity_reduce([f],{(0,f.full):nc},b);z=Game([f],K,limit=lim).run(b)
        x={'lower':z['lower']+off,'upper':z['upper']+off,'exact':z['exact'],'untouched_constant':off,'capacity_certificate':rec,'active_game':z,
            'symbolic_hypothesis_count':str(f.m)+'^'+str(nc),'strict_original_budget':b}
        out['factor_games'][f'capacity-{nc}copies-budget{b}']=x
        if nc==24 and b==2:need(x['lower']==x['upper']==out['factor_games']['24copies-budget2']['result']['upper'],'capacity original exact match')
        if nc==4 and b==2:
            v,_=brute([f],[(0,f.full)]*4,2);need(x['lower']==x['upper']==v,'capacity exact ordered oracle')
    # Combine independently justified lower bounds and feasible upper
    # policies on the same original population; not a new oracle.
    for b in (2,4,6):
        a=out['factor_games'][f'24copies-budget{b}']['result'];c=out['factor_games'][f'capacity-24copies-budget{b}']
        lo=max(a['lower'],c['lower']);hi=min(a['upper'],c['upper']);need(lo<=hi,'independent bounds incompatible')
        gcd=math.gcd(lo,hi);initial=f.profile(f.full)['unknown']*24;g0=initial-hi;g1=initial-lo;gg=math.gcd(g0,g1)
        out['factor_games'][f'combined-24copies-budget{b}']={'lower':lo,'upper':hi,'certified_additive_gap':hi-lo,'upper_from':'full' if a['upper']<=c['upper'] else 'capacity',
           'residual_approximation_upper_ratio':[hi//gcd,lo//gcd] if lo else None,
           'gain_approximation_lower_ratio':[g0//gg,g1//gg] if g1 else None,'same_population_required':True}
    # With partial unqualified external writer each single-factor game has
    # no guaranteed decrease from execution-only probes. A factorized
    # adversary enforces that plateau independently in all copies.
    C0,P1,_,_=C.story_family(True);hist,_=P.language_signatures(C0,20);s0=hist[-1];g=Factor(len(C0),s0,P1)
    z=Game([g],[(0,g.full)]*24,limit=10).run(10);need(z['exact'] and z['upper']==24*g.profile(g.full)['unknown'],'partial intrinsic plateau')
    out['factor_games']['partial-story-24copies-budget10']=z
    # Exact global product profile vs direct pair truth check on real
    # source-derived signature cells; no path availability conflation.
    C1,P1,_,_=C.story_family(False);hs,_=P.language_signatures(C1,20);g=Factor(len(C1),hs[-1],P1)
    r=random.Random(12012027);pairchecks=0
    for _ in range(32):
        k=r.randint(1,f.full);l=r.randint(1,g.full);parts=[]
        for x,z in [(f,k),(g,l)]:
            p=x.profile(z);parts.append((x.total,p['safe'],p['entailed_bad']))
        need(global_product_profile(parts)==pair_product_oracle([f,g],[k,l]),'joint product truth oracle')
        pairchecks+=1
    # Two distinct source factors, small exact robust product objective
    # compared with optimistic/feasible 2-coordinate budget bounds.
    K=((0,f.full),(1,g.full))
    for b in range(4):
        z=product_bounds([f,g],K,b);v,c=brute([f,g],K,b,True);need(z['lower']<=v<=z['upper'],'joint product objective bounds')
        out['joint_product'][str(b)]={**z,'exact_small_value':v,'ordered_oracle_nodes':c}
    a=global_product_profile([(10,0,5),(10,4,1)]);b=global_product_profile([(10,5,0),(10,4,1)])
    need(a['unknown']!=b['unknown'],'scalar unknown not sufficient in product')
    out['joint_product']['scalar_counterexample']={'local1_unknown':5,'local1_alternatives':[[10,0,5],[10,5,0]],'other':[10,4,1],'global_unknown':[a['unknown'],b['unknown']]}
    # Seeded independent partial finite games: exact ordered oracle,
    # resource-limited B&B interval and exact unlimited B&B. Also compare
    # probe dominance at each local root with original exact planner.
    count=0;nodecount=0;symchecks=0;limited_nonexact=0;dominance_checks=0;prodchecks=0;capacitychecks=0
    for j in range(60):
        r1=random_factor(r,r.randint(3,5));r2=r1 if j%2==0 else random_factor(r,r.randint(3,5))
        F=[r1] if r2 is r1 else [r1,r2];K=[(0,r1.full),(0 if r2 is r1 else 1,r2.full)];B=r.randint(0,3)
        v,nodes=brute(F,K,B);nodecount+=nodes
        z=Game(F,K).run(B);need(z['exact'] and z['upper']==v,'seeded exact branch bounds')
        lim=Game(F,K,limit=r.randint(0,2)).run(B);need(lim['lower']<=v<=lim['upper'],'seeded resource-limited bound')
        if not lim['exact']:limited_nonexact+=1
        for h in F:
            for b in range(B+1):
                need(h.local(h.full,b)[0]==P.solve(h.m,h.S,h.Ps,b)['value'],'dominated probe pruning unsound')
                dominance_checks+=1
        pb=product_bounds(F,tuple(K),B);pv,_=brute(F,K,B,True);need(pb['lower']<=pv<=pb['upper'],'seeded two-dimensional bounds')
        prodchecks+=1;count+=1
        if r1 is r2:
            o=Game(F,K,symmetry=False).run(B);need(o['exact'] and o['upper']==v,'seeded symmetry quotient');symchecks+=1
            L,off,rec=capacity_reduce(F,{(0,r1.full):2},B);w=Game(F,L).run(B)
            need(w['exact'] and w['upper']+off==v,'seeded capacity exactness');capacitychecks+=1
    # Negative upper policy and evidence separation; same response
    # compatibility but stronger physical witness side effect is NOT modeled
    # by candidate-only dominance (explicitly outside its domain).
    K=[(0,f.full)]*2;gm=Game([f],K,limit=1);u=gm.run(2);id=u['certificate_id'];gm.proofs[id]['upper']+=1
    try:gm.verify_upper(id)
    except ValueError:pass
    else:raise AssertionError('tampered upper policy accepted')
    return {'results':out,'validation':{'source_small_ordered_exact_oracles':len(small),'seeded_ordered_exact_oracles':count,'seeded_ordered_nodes':nodecount,
        'seeded_symmetry_checks':symchecks,'seeded_capacity_checks':capacitychecks,'source_capacity_ordered_exact_checks':2,'seeded_limited_nonexact':limited_nonexact,'local_probe_dominance_oracles':dominance_checks,
        'joint_source_signature_pair_oracles':pairchecks,'joint_seeded_product_bound_oracles':prodchecks,'tampered_upper_policy_rejected':True,'no_actual_product_probes':True},
        'local_sparse_work':{'source_hypothesis_profile_cell_visits':f.profile_scans,'source_local_value_nodes':f.local_nodes,'source_dominated_probe_relations':f.dominated}}
def entry():
    o=Path(sys.argv[-1]);z=compute();b=(json.dumps(z,sort_keys=True,ensure_ascii=False,indent=2)+'\n').encode();p=o/'results.json'
    if '--verify' in sys.argv:need(p.read_bytes()==b,'byte mismatch')
    else:p.write_bytes(b)
    print(z['validation'])
if __name__=='__main__':entry()
