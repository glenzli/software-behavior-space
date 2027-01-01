from pathlib import Path
import sys,json,itertools,collections,random,math
from cases11 import *
from planner import *

def hist_json(s):return [{'lower_mask':l,'upper_mask':u,'count':w} for (l,u),w in sorted(s.items()) if w]
def raw_words(raw,N,prefix=()):
    names=list(raw);A=raw[names[0]]['upper']['actions'];adj={h:{p:indexed(raw[h][p]) for p in ('lower','upper')} for h in names}
    C=collections.Counter()
    for sc in sorted(raw[names[0]]['scenarios']):
        for tail in itertools.product(A,repeat=N-len(prefix)):
            w=tuple(prefix)+tail;lo=hi=0
            for j,h in enumerate(names):
                for p in ('lower','upper'):
                    B=set(raw[h][p]['bad']);X=set(raw[h]['scenarios'][sc][p]);hit=bool(X&B)
                    for a in w:
                        X={t for s in X for t in adj[h][p][s][a]};hit|=bool(X&B)
                    if hit:
                        if p=='lower':lo|=1<<j
                        else:hi|=1<<j
            C[(lo,hi)]+=1
    return dict(C)

def same_sig(a,b):return {k:v for k,v in a.items() if v}=={k:v for k,v in b.items() if v}
def profile_oracle(m,H):
    P,total=profiles(m,H)
    need(all(v==direct_profile(H,k) for k,v in P.items()),'zeta/subset direct profile')
    return len(P)
def experiments(m,H,probes,Bmax,exact=True):
    out=[];oracle=0
    for B in range(Bmax+1):
        z={k:solve(m,H,probes,B,k) for k in ('adaptive','greedy','candidate-greedy')}
        for w in z.values():need(verify_tree(m,H,probes,w['plan'])[0]==w['value'],'tree replay')
        if exact:need(z['adaptive']['value']==independent_game(m,H,probes,B),'threshold game oracle');oracle+=1
        b=blind(m,H,probes,B);n=nonadaptive(m,H,probes,B)
        need(z['adaptive']['value']<=min(z['greedy']['value'],z['candidate-greedy']['value'],b['worst_unknown'],n['worst_unknown']),'adaptive not optimal')
        out.append({'budget':B,'strategies':z,'blind':b,'exact_nonadaptive':n})
    return out,oracle

def source_refinement_counts(C,N):
    h=C['unqualified-x'];S,meta=language_signatures({'h':h},N);base=direct_profile(S[-1],1)
    out={}
    for v in (0,3,4):
        u=source_refinement(h,v);T,z=language_signatures({'h':u},N);a=direct_profile(T[-1],1)
        need(a['unknown']<=base['unknown'] and a['safe']>=base['safe'] and a['entailed_bad']==base['entailed_bad'],'upper-only proof contraction')
        for x,y in zip(S,T):need(direct_profile(y,1)['unknown']<=direct_profile(x,1)['unknown'],'prefix source qualifier')
        out[str(v)]={'successful_universal_qualification':a,'unknown_reduction':base['unknown']-a['unknown'],
                    'if_source_proof_may_be_inconclusive_worst_guaranteed_gain':0,'actual_execution_not_proof':True,'raw_binding':digest(u)}
    a=source_refinement(h,4);b=source_refinement(a,3);X,_=language_signatures({'h':a},N);Y,_=language_signatures({'h':b},N)
    marginal=direct_profile(X[-1],1)['unknown']-direct_profile(Y[-1],1)['unknown']
    need(marginal>out['3']['unknown_reduction'],'successful source qualifications have increasing returns')
    subsets=[]
    for n in range(4):
        for S1 in itertools.combinations((0,3,4),n):
            q=h
            for v in S1:q=source_refinement(q,v)
            Z,_=language_signatures({'h':q},N);zz=direct_profile(Z[-1],1)
            subsets.append({'regions':list(S1),'cost':n,'unknown':zz['unknown']})
    return {'base':base,'if_qualified_frame':out,'successive_4_then_3_marginal':marginal,'non_submodular':True,'all_successful_region_subsets':subsets,
            'exact_budget_if_proofs_delivered':[min(x['unknown'] for x in subsets if x['cost']<=b) for b in range(4)]}
def random_game(r,j):
    m=r.randint(3,6);H=collections.Counter();A=(1<<m)-1
    for _ in range(r.randint(4,14)):
        u=r.randrange(1<<m);l=r.randrange(1<<m)&u;H[(l,u)]+=r.randint(1,24)
    Ps=[]
    for i in range(r.randint(3,5)):
        X=r.randint(1,A);Y=(A^X)|r.randrange(1<<m)
        Ps.append({'id':'p'+str(i),'cost':r.randint(1,3),'responses':{'a':X,'b':Y or X}})
        if X|Ps[-1]['responses']['b']!=A:Ps[-1]['responses']['b']|=A^X
    return m,dict(H),Ps
def compute():
    out={};oracle=0;profiles_checked=0
    for N in (20,100):
        names,H,p,a,b,meta=paint(N);m=len(names);profiles_checked+=profile_oracle(m,H)
        z,k=experiments(m,H,p,5);oracle+=k;hits=full_resolution_hitting(m,H,p)
        need(hits['min_cost']==5 and z[4]['strategies']['adaptive']['value']==0 and z[3]['strategies']['adaptive']['value']>0 and z[4]['strategies']['greedy']['value']>0 and z[4]['exact_nonadaptive']['worst_unknown']>0,'Paint exact min budget/greedy gap')
        v=solve(m,H,p+[a],4);u=solve(m,H,p+[b],4);need(v['value']==u['value']==0,'execution alternative gives same worst result')
        qa=solve(m,H,[a],4);qb=solve(m,H,[b],4)
        need(qa['value']==0 and qb['value']==qb['initial']['unknown'],'unqualified proof cannot guarantee')
        out['paint@'+str(N)]={'metadata':meta,'candidate_names':names,'signature_counts':hist_json(H),'probes':p,'budget_comparison':z,
            'minimum_nonadaptive_conflict_hitting':hits,'closed_source_proof':qa,'unqualified_source_proof':qb,'observation_refinement':observation_options(N)}
    # Explicit scheduler enumeration, using source per-root hazard mask
    # multiset at N=2 (one risky word 'PP') and separately enumerating words.
    names,H,p,a,b,meta=paint(4);src=prev.prev();core,r,q,f=src.gen_data()
    _,H2,_,_,_,_=paint(2);risky=collections.Counter(H2);risky[(0,0)]-=len(r['rows'])*(3**2+2*3)
    need(sum(risky.values())==336,'risky source row signature count')
    brute=collections.Counter()
    for W in itertools.product(range(4),repeat=4):
        k=W.count(0)
        if k>2:continue
        if k<2:brute[(0,0)]+=336
        else:brute.update(risky)
    need(same_sig(H,brute),'Paint explicit scheduler population oracle')
    for partial in (False,True):
        C,p,a,meta=story_family(partial);m=len(C)
        for N in (20,100):
            H,z=language_signatures(C,N);sig=H[-1];profiles_checked+=profile_oracle(m,sig)
            need(sum(sig.values())==4**N,'story complete attempted word population')
            F,k=experiments(m,sig,p,3);oracle+=k
            Q,k=experiments(m,sig,p+[a],3);oracle+=k
            if not partial:
                need(F[3]['strategies']['adaptive']['value']==0 and F[2]['strategies']['adaptive']['value']>0 and Q[2]['strategies']['adaptive']['value']==0,'exact Storybook probe budget')
                hit=full_resolution_hitting(m,sig,p);need(hit['min_cost']==3,'story nonadaptive full')
            else:
                need(all(y['strategies']['adaptive']['value']==F[0]['strategies']['adaptive']['value'] for y in F+Q),'unknown writer allows all safe responses; no guaranteed discrimination')
                hit=None
            res={'metadata':meta,'language_monitor':z,'signature_counts':hist_json(sig),'probes':p,'source_probe':a,'execution_budget_comparison':F,
                 'with_source_proof_budget_comparison':Q,'exact_full_resolution_hitting':hit}
            if partial:
                prefixes={'exec-x-after-0':('x',),'exec-x-after-3':('d3','x'),'exec-x-after-4':('d4','x')};S={}
                for x,y in itertools.permutations(prefixes.values(),2):need(x!=y[:len(x)],'cylinders not prefix-free')
                for k,v in prefixes.items():
                    x,_=language_signatures(C,N,prefix=v);S[k]=x[-1];need(sum(S[k].values())==4**(N-len(v)),'disjoint prefix cylinder size')
                W=[witness_game(m,sig,p,B,S) for B in range(4)]
                need(all(x['value']==F[0]['strategies']['adaptive']['value'] for x in W),'safe observations still no worst reduction')
                a0=W[1]['one_probe_response_gains']['exec-x-after-0']['bad']
                need(a0['new_word_lower_evidence']==4**(N-1),'bad x prefix exact cylinder gain')
                res['qualified_lower_witness_update']={'prefixes':{k:list(v) for k,v in prefixes.items()},'cylinders':{k:hist_json(v) for k,v in S.items()},'plans':W}
                res['hypothetical_source_region_proof']=source_refinement_counts(C,N)
            out['story-'+('partial' if partial else 'closed')+'@'+str(N)]=res
        for N in (0,1,3,5):
            H,_=language_signatures(C,N);need(same_sig(H[-1],raw_words(C,N)),'story raw full word oracle')
        if partial:
            for prefix in (('x',),('d3','x'),('d4','x')):
                H,_=language_signatures(C,5,prefix=prefix);need(same_sig(H[-1],raw_words(C,5,prefix)),'raw exact cylinder oracle')
    r=random.Random(11012027);rnd=0
    for j in range(120):
        m,H,Ps=random_game(r,j);profiles_checked+=profile_oracle(m,H);B=r.randint(0,5)
        z=solve(m,H,Ps,B)
        need(z['value']==independent_game(m,H,Ps,B) and verify_tree(m,H,Ps,z['plan'])[0]==z['value'],'random exact game')
        rnd+=1
    neg=0
    for fn in (lambda:profiles(2,{(1,0):1}),lambda:validate_probes(2,[{'id':'x','cost':1,'responses':{'yes':1}}]),
               lambda:full_resolution_hitting(2,{(0,1):1},[])):
        try:fn()
        except ValueError:neg+=1
        else:raise AssertionError('negative passed')
    return {'cases':out,'validation':{'source_budget_threshold_oracles':oracle,'all_candidate_subset_profile_checks':profiles_checked,'seeded_random_game_oracles':rnd,
           'story_raw_word_oracles':8,'story_raw_cylinder_oracles':3,'paint_explicit_scheduler_oracle':1,'negative_controls':neg,'no_actual_product_probe_execution':True}}
def entry():
    out=Path(sys.argv[-1]);z=compute();verify='--verify' in sys.argv
    b=(json.dumps(z,sort_keys=True,ensure_ascii=False,indent=2)+'\n').encode();p=out/'results.json'
    if verify:need(p.read_bytes()==b,'not byte identical')
    else:p.write_bytes(b)
    print(z['validation'])
if __name__=='__main__':entry()
