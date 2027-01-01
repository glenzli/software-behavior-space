from pathlib import Path
import sys,math,random,itertools,collections,copy,json
from fixtures10 import *
from transport import *
def raw_eval(old,new,f,phi,cert,N,H):
    """Independent path-record sets and direct enumeration of NEW attempted
    words; no triple monitor, compression or DP grouping."""
    od={p:indexed(old[p]) for p in ('lower','upper')};nd={p:indexed(new[p]) for p in ('lower','upper')}
    ob={p:set(old[p]['bad']) for p in ('lower','upper')};nb={p:set(new[p]['bad']) for p in ('lower','upper')}
    P=('lower','upper');allcounts=[collections.Counter() for _ in range(N+1)]
    jobs=0
    def step(T,a,d,B):return {(t,b or t in B) for s,b in T for t in d[s][a]}
    def visit(oo,nn,flags,h,n):
        nonlocal jobs
        ml,mh,bl,bh,nl,nh=flags;C=allcounts[n];jobs+=1
        pair={'new_population':1,'old_micro_bad_lower_preimage':ml,'old_micro_bad_upper_preimage':mh,
              'old_boundary_bad_lower_preimage':bl,'old_boundary_bad_upper_preimage':bh,'old_certified_safe_preimage':not mh,
              'new_lower_complete':bool(nn['lower']),'new_upper_complete':bool(nn['upper']),
              'new_safe':not nh,'new_lower_bad':nl,'new_unknown':nh and not nl,'old_horizon_eligible':h<=H,
              'old_micro_bad_not_boundary_liftable':ml and not bl,'new_safe_but_no_upper_completion':not nh and not nn['upper']}
        ps=h<=H and cert['upper']['status']=='CERTIFIED' and not mh
        pb=h<=H and cert['lower']['status']=='CERTIFIED' and bl
        pair.update(transported_safe=ps,transported_lower_bad=pb,safe_model_not_transported=not nh and not ps,bad_model_not_transported=nl and not pb)
        C.update({k:int(v) for k,v in pair.items()})
        if n==N:return
        for a,W in phi.items():
            O={};J={};mu=[];bb=[];jj=[]
            for p in P:
                end=set();hit=any(b for s,b in oo[p])
                for word in W:
                    X=oo[p]
                    for x in word:
                        X=step(X,x,od[p],ob[p]);hit|=any(b for s,b in X)
                    end|=X
                O[p]=end;J[p]=step(nn[p],a,nd[p],nb[p]);mu.append(hit);bb.append(any(b for s,b in end));jj.append(any(b for s,b in J[p]))
            F=tuple(v or w for v,w in zip(flags,mu+bb+jj))
            visit(O,J,F,h+max(map(len,W)),n+1)
    for s,t in f.items():
        oo={p:{(x,x in ob[p]) for x in old['scenarios'][t][p]} for p in P};nn={p:{(x,x in nb[p]) for x in new['scenarios'][s][p]} for p in P}
        a,b=(any(v for x,v in oo[p]) for p in P);c,d=(any(v for x,v in nn[p]) for p in P)
        visit(oo,nn,(a,b,a,b,c,d),0,0)
    return {'layers':[dict(sorted(c.items())) for c in allcounts],'enumerated_new_scenario_prefix_words':jobs}

def random_old(r,j):
    S=[str(i) for i in range(r.randint(2,5))];A=['a','b'];B=[s for s in S if r.random()<.3];H=[];L=[]
    for s,a,t in itertools.product(S,A,S):
        if r.random()<.23:
            H.append((s,a,t))
            if r.random()<.7:L.append((s,a,t))
    LB=[s for s in B if r.random()<.7]
    return {'scope':{'case':'seeded'+str(j)},'upper':automaton(S,A,B,H),'lower':automaton(S,A,LB,L),
            'scenarios':{s:{'upper':[s],'lower':[s] if r.random()<.9 else []} for s in S[:2]}}

def compute():
    F={'story-macro':story_versions(),'story-variable':story_versions(True),'paint-coarse-refine':paint_versions('coarse-refine'),
       'paint-fixed-stale':paint_versions('fixed-to-stale'),'paint-stale-fixed':paint_versions('stale-to-fixed'),'paint-compatible-region':paint_compatible_slice(),
       'rust-atomic-stale':rust_versions('stale-prepare'),'rust-atomic-recheck':rust_versions('recheck'),'rust-atomic-invalidate-all-states':rust_versions('atomic-invalidate'),
       'rust-atomic-invalidate-invariant':rust_inv_slice(),'rust-stale-recheck':rust_fix(),'storybook-stronger-property':stronger_property(),'silent-hidden-bad':silent_bad()}
    results={};cert={};oracle_nodes=0;model_boundary={}
    for k,(o,n,f,phi,r) in F.items():
        c=bridges(o,n,f,phi,r);N=100 if k.startswith(('story-macro','story-variable','rust')) else 5;H=100 if N==100 else 5
        z=evaluate(o,n,f,phi,c,N,H);small=evaluate(o,n,f,phi,c,4,H);w=raw_eval(o,n,f,phi,c,4,H)
        need(small['layers']==w['layers'],'independent raw new word oracle '+k);oracle_nodes+=w['enumerated_new_scenario_prefix_words']
        z['old_earliest_graph_bad']={p:earliest(o,p) for p in ('lower','upper')};z['new_earliest_graph_bad']={p:earliest(n,p) for p in ('lower','upper')}
        results[k]=z;cert[k]=c;model_boundary[k]={'old_scope':o['scope'],'new_scope':n['scope'],'scenario_mapping':f,'expansions':phi,
            'relation':r,'old_graph_counts':{p:[len(o[p]['states']),len(o[p]['edges'])] for p in ('lower','upper')},
            'new_graph_counts':{p:[len(n[p]['states']),len(n[p]['edges'])] for p in ('lower','upper')},'raw_word_oracle':w}
        need(all(v['new_safe']+v['new_lower_bad']+v['new_unknown']==v['new_population'] for v in z['layers']),'new population partition')
    # Closed form for deterministic Storybook macro aliases and incomplete
    # last chunk; verify all depths, including the variable-length old H.
    z=results['story-macro']
    for n,v in enumerate(z['layers']):
        choose=lambda k:math.comb(2*n,k) if k<=2*n else 0
        T=2*4**n;safe=2*sum(choose(k) for k in range(3))
        boundary=2*sum((math.comb(2*j-2,1)+2*math.comb(2*j-2,2))*4**(n-j) for j in range(1,n+1))
        gap=2*sum(math.comb(2*j-2,2)*4**(n-j) for j in range(1,n+1))
        elig=2*sum(choose(k) for k in range(min(2*n,100)+1))
        need(v['new_population']==T and v['old_certified_safe_preimage']==safe and v['new_lower_bad']==boundary and v['old_micro_bad_not_boundary_liftable']==gap and v['new_safe']==safe+gap and v['old_horizon_eligible']==elig,'macro analytic preimage/boundary formula')
        need(v['new_lower_complete']==2*sum(choose(k) for k in range(4)),'macro full completion count')
    # Explicit transport conditions outcomes.
    need(cert['story-macro']['upper']['status']==cert['story-macro']['lower']['status']=='CERTIFIED','exact completed macro bridge')
    need(cert['story-variable']['upper']['status']==cert['story-variable']['lower']['status']=='CERTIFIED','variable expansion complete chunks')
    need(cert['paint-coarse-refine']['upper']['status']==cert['paint-coarse-refine']['lower']['status']=='CERTIFIED','same source refinement')
    need(results['paint-coarse-refine']['layers'][2]['transported_safe']==0 and results['paint-coarse-refine']['layers'][2]['new_safe']==336,'old unknown not old safe proof')
    need(cert['paint-fixed-stale']['upper']['status']=='UNKNOWN' and results['paint-fixed-stale']['layers'][2]['new_lower_bad']==312,'changed policy invalidates old safe')
    need(cert['paint-stale-fixed']['lower']['status']=='UNKNOWN' and results['paint-stale-fixed']['layers'][2]['old_micro_bad_lower_preimage']==312 and results['paint-stale-fixed']['layers'][2]['new_lower_bad']==0,'old witness removed by policy')
    need(cert['paint-compatible-region']['upper']['status']=='CERTIFIED' and results['paint-compatible-region']['layers'][2]['transported_safe']==24,'retained compatible region')
    need(cert['rust-atomic-stale']['upper']['status']=='UNKNOWN' and cert['rust-atomic-recheck']['upper']['status']=='CERTIFIED','boundary simulation via current recheck')
    need(cert['rust-atomic-invalidate-all-states']['upper']['status']=='UNKNOWN' and cert['rust-atomic-invalidate-invariant']['upper']['status']=='CERTIFIED','inductive permitted-domain bridge')
    need(cert['rust-stale-recheck']['upper']['status']=='CERTIFIED' and cert['rust-stale-recheck']['lower']['status']=='UNKNOWN','old stale witnesses do not persist')
    need(results['storybook-stronger-property']['layers'][1]['new_lower_bad']>0 and results['storybook-stronger-property']['layers'][1]['old_micro_bad_upper_preimage']==0 and cert['storybook-stronger-property']['upper']['status']=='UNKNOWN','property reflection new requirement')
    need(cert['silent-hidden-bad']['upper']['status']=='UNKNOWN','silent does not imply preservation')
    # Seeded source-free signed partial finite automata and variable macro
    # expansions. Complete chunk maps independently replayed by explicit word
    # enumeration against compressed automata and proof transport counts.
    r=random.Random(10012027);count=0;fc=0;rc=0;words=0
    for j in range(90):
        o=random_old(r,j);phi={'x':[['a']],'y':[['b'],['a','a']],'z':[[]]}
        n=arbitrary_macro(o,phi);f={s:s for s in n['scenarios']};rr=mapper_identity(o,n);c=bridges(o,n,f,phi,rr)
        need(c['upper']['status']=='CERTIFIED','exact upper completed macro must simulate')
        z=evaluate(o,n,f,phi,c,r.randint(0,4),r.randint(0,4));w=raw_eval(o,n,f,phi,c,z['horizon_new'],z['horizon_old_certificate'])
        need(z['layers']==w['layers'],'random raw transducer oracle')
        count+=1;fc+=c['upper']['status']=='CERTIFIED';rc+=c['lower']['status']=='CERTIFIED';words+=w['enumerated_new_scenario_prefix_words']
    # Negative controls: invalid scenario map/action map, missing property
    # reflection, and noninductive domain slice.
    neg=0
    def rejected(fn):
        nonlocal neg
        try:fn()
        except ValueError:neg+=1;return
        raise AssertionError('negative accepted')
    rejected(lambda:rust_inv_slice('stale-prepare'))
    o,n,f,phi,rr=story_versions()
    q=dict(phi);q['double']=[['not-an-old-action']];rejected(lambda:bridges(o,n,f,q,rr))
    h=dict(f);h[next(iter(h))]='unknown';rejected(lambda:bridges(o,n,h,phi,rr))
    q=dict(phi);q['double']=[]
    rejected(lambda:bridges(o,n,f,q,rr))
    # Removing a required source edge mapping never authorizes the transport.
    q={**phi,'double':[['r']]};c=bridges(o,n,f,q,rr);need(c['upper']['status']=='UNKNOWN','under-expanded macro should not simulate');neg+=1
    # Composition of two verified bridges across independently declared
    # complete source macro layers. Substitution deduplicates equal expansion
    # words. Complete chunk lifting composes; intermediate truncated chunks
    # are still not counted as completed new macro endpoints.
    o,m,f10,phi10,r10=story_versions(True)
    psi={'quad':[['double','double']],'mixed':[['variable','redo-1'],['redo-alias','double']],'pause':[['bookkeeping']]}
    n=arbitrary_macro(m,psi);f21={s:s for s in n['scenarios']};r21=mapper_identity(m,n)
    c10=bridges(o,m,f10,phi10,r10);c21=bridges(m,n,f21,psi,r21)
    f,phi,rr=compose_maps(o,m,n,f10,phi10,r10,f21,psi,r21);c=bridges(o,n,f,phi,rr)
    need(all(z[p]['status']=='CERTIFIED' for z in (c10,c21,c) for p in ('upper','lower')),'bridge composition')
    v=evaluate(o,n,f,phi,c,20,100);a=raw_eval(o,n,f,phi,c,5,100);b=evaluate(o,n,f,phi,c,5,100)
    need(a['layers']==b['layers'],'nested macro word oracle')
    direct=arbitrary_macro(o,phi)
    for p in ('lower','upper'):
        need(set(map(tuple,direct[p]['edges']))==set(map(tuple,n[p]['edges'])),'direct nested completed macro language differs')
    results['three-version-chain']=v;cert['three-version-chain']={'first':c10,'second':c21,'composite':c}
    model_boundary['three-version-chain']={'composed_scenario_mapping':f,'composed_expansions':phi,'composed_relation':rr,'two_layer_oracle':a,'note':'complete chunk semantics, expanded old words are set-valued'}
    # Same old count at h=100 is 2*2^100, not the new preimage even if
    # every letter embeds; expansion max length2 per macro.
    population={'old_alphabet':['r','i'],'old_scenarios':2,'standalone_old_exact_length100_population':2*2**100,
                'new_exact_length100_population':results['story-macro']['layers'][100]['new_population'],
                'new_words_with_all_expansions_le_old100':results['story-macro']['layers'][100]['old_horizon_eligible'],
                'new_safe_transport_at100':results['story-macro']['layers'][100]['transported_safe']}
    return {'results':results,'bindings_and_source_scopes':model_boundary,'population_comparison':population,'validation':{'source_or_control_version_pairs':len(F),
        'independent_source_word_oracles':len(F),'source_small_enumerated_new_words':oracle_nodes,'seeded_partial_version_oracles':count,
        'seeded_upper_simulations':fc,'seeded_reverse_lower_simulations':rc,'seeded_new_scenario_prefix_words':words,
        'analytic_macro_layers':101,'three_version_composed_bridge_oracle':1,'negative_controls':neg,'no_product_execution':True}},cert
def entry():
    out=Path(sys.argv[-1]);z,c=compute();verify='--verify' in sys.argv
    for name,obj in [('results.json',z),('certificates.json',c)]:
        b=(json.dumps(obj,sort_keys=True,ensure_ascii=False,indent=2)+'\n').encode();p=out/name
        if verify:need(p.read_bytes()==b,name+' not byte-identical')
        else:p.write_bytes(b)
    print(z['validation'])
if __name__=='__main__':entry()
