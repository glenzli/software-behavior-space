from pathlib import Path
import sys,json,random,math,copy,itertools,collections
from cases9 import *
from monitor import *
def hist(C,N,cap,raw_cache=None,**kwargs):return allwords(C,N,cap,old_cache=raw_cache,**kwargs)

def classify(D,blo,bhi,B):
    lo=D['lower'];hi=D['upper'];fl=bool(lo);fh=bool(hi);bl=any(z for s,z in lo);bh=any(z for s,z in hi)
    c=collections.Counter()
    k='known-lower-bad-prefix' if blo else 'unknown-prefix' if bhi else 'certified-prefix-safe';c[k]+=1;c['total_attempted_words']+=1
    if k=='certified-prefix-safe':c['safe-and-lower-complete' if fl else 'safe-upper-complete-only' if fh else 'safe-no-possible-complete']+=1
    if fl:c['lower-complete']+=1
    if fh:c['upper-complete']+=1
    if bl:c['lower-complete-bad']+=1
    if bh:c['upper-complete-bad']+=1
    if fl and not any(not z for s,z in hi):c['unavoidable-complete-bad']+=1
    return c

def oracle(raw,N,cap,only=None):
    """Independent raw product-path extension per scenario and attempted word.
    Track concrete tuples and visited-bad flags, without local monitor sets,
    bisimulation, or DP aggregation of words. Used only at small horizons."""
    keys=list(raw);A={k:raw[k]['upper']['actions'] for k in keys}
    adj={k:{p:indexed(raw[k][p]) for p in ('lower','upper')} for k in keys}
    B={k:{p:set(raw[k][p]['bad']) for p in ('lower','upper')} for k in keys}
    counts=[collections.Counter() for _ in range(N+1)];nodes=0;raw_state_steps=0;earliest={'lower':None,'upper':None}
    combos=list(itertools.product(*(sorted(raw[k]['scenarios']) for k in keys))) if only is None else [tuple(only)]
    def recurse(D,c,n,flags,history):
        nonlocal nodes,raw_state_steps
        flags={p:flags[p] or any(b for s,b in D[p]) for p in ('lower','upper')}
        for p in flags:
            if flags[p] and (earliest[p] is None or n<earliest[p]):earliest[p]=n
        counts[n].update(classify(D,flags['lower'],flags['upper'],B));nodes+=1
        if n==N:return
        recurse(D,c,n+1,flags,history+['idle'])
        for j,k in enumerate(keys):
            if cap[k] is not None and c[j]>=cap[k]:continue
            for a in A[k]:
                Z={}
                for p in ('lower','upper'):
                    T=set()
                    for s,b in D[p]:
                        raw_state_steps+=1
                        for t in adj[k][p][s[j]][a]:
                            y=s[:j]+(t,)+s[j+1:];T.add((y,b or t in B[k][p]))
                    Z[p]=T
                v=c[:j]+(c[j]+1,)+c[j+1:]
                recurse(Z,v,n+1,flags,history+[k+':'+a])
    for sc in combos:
        D={}
        for p in ('lower','upper'):
            roots=[raw[k]['scenarios'][s][p] for k,s in zip(keys,sc)]
            D[p]={(x,any(x[j] in B[k][p] for j,k in enumerate(keys))) for x in itertools.product(*roots)}
        if only is None:recurse(D,(0,)*len(keys),0,{'lower':False,'upper':False},[])
    return {'layers':[dict(sorted(x.items())) for x in counts],'earliest':earliest,'enumerated_scenario_prefix_words':nodes,'raw_product_state_action_expansions':raw_state_steps}

def lift(raw,which,sc,word):
    """Independent exact joined raw-edge path through the marked bad prefix.
    For upper quotient evidence this is only its raw abstract path."""
    keys=list(raw);adj={k:indexed(raw[k][which]) for k in keys};B={k:set(raw[k][which]['bad']) for k in keys}
    p={x:[list(x)] for x in itertools.product(*(raw[k]['scenarios'][s][which] for k,s in zip(keys,sc)))}
    for j in range(len(word)+1):
        for x,w in sorted(p.items()):
            if any(x[i] in B[k] for i,k in enumerate(keys)):return {'hit_depth':j,'joined_state_path':w}
        if j==len(word):break
        a=word[j];q={}
        if a=='idle':q={x:w+[list(x)] for x,w in p.items()}
        else:
            k,label=a.split(':',1);i=keys.index(k)
            for x,w in sorted(p.items()):
                for t in sorted(adj[k][x[i]][label]):
                    y=x[:i]+(t,)+x[i+1:];q.setdefault(y,w+[list(y)])
        p=q
    return None

def countword(n,others):return sum(math.comb(n,k)*others**(n-k) for k in range(min(2,n)+1))
def two_before_x(n):return sum((j-1)*3**(j-2)*4**(n-j) for j in range(2,n+1))

def validate_case(name,z,r):
    for n,c in enumerate(z['layers']):
        safe=c.get('certified-prefix-safe',0);bad=c.get('known-lower-bad-prefix',0);u=c.get('unknown-prefix',0);T=c['total_attempted_words']
        need(T==safe+bad+u,'partition count')
        need(safe==sum(c.get(k,0) for k in ('safe-and-lower-complete','safe-upper-complete-only','safe-no-possible-complete')),'safe feasibility partition')
        if name=='nondet':continue
        ext=name not in ('coarse-closed','refined-closed','stale-closed')
        two=math.comb(n,2)*3**(n-2) if n>=2 else 0
        no=336*countword(n,3);full=336*countword(n,4 if ext else 3)
        need(T==full,'analytic attempted word count')
        if name=='coarse-closed':need((safe,bad,u)==(no-336*two,0,336*two),'coarse independent formula')
        elif name=='refined-closed':need((safe,bad,u)==(full,0,0),'deterministic full coverage')
        elif name=='stale-closed':need((safe,bad,u)==(full-312*two,312*two,0),'known stale partition')
        elif name=='refined-unknown':need((safe,bad,u)==(no,0,full-no),'unknown writer formula')
        elif name=='stale-unknown':
            expect=312*two_before_x(n);safe0=no-312*two
            need((safe,bad,u)==(safe0,expect,full-safe0-expect),'lower witness must precede unavailable external x')
            need(c.get('lower-complete-bad',0)==312*two,'complete vs prefix bad distinction')
        elif name=='stale-upper-frame':
            # x upper is a harmless admitted step; lower unavailable.
            tw4=math.comb(n,2)*4**(n-2) if n>=2 else 0
            expect=312*two_before_x(n);need((safe,bad,u)==(full-312*tw4,expect,312*tw4-expect),'upper contraction and lower witness prefix')
        elif name=='stale-exact-frame':
            tw4=math.comb(n,2)*4**(n-2) if n>=2 else 0
            need((safe,bad,u)==(full-312*tw4,312*tw4,0),'lower expansion eliminates unknown')
    for p,w in z['earliest_bad_prefix'].items():
        if w is None:continue
        witness=lift(r,p,w['scenario'],w['actions']);need(witness is not None and witness['hit_depth']==w['depth'],'raw joined earliest witness replay')
        w['raw_joined_witness']=witness

def random_component(r,label):
    S=[str(k) for k in range(r.randint(2,5))];A=['a','b'][:r.randint(1,2)];B=[s for s in S if r.random()<.25]
    H=[];L=[]
    for s,a,t in itertools.product(S,A,S):
        if r.random()<.28:
            H.append((s,a,t))
            if r.random()<.60:L.append((s,a,t))
    LB=[s for s in B if r.random()<.60];sc={s:{'upper':[s],'lower':[s] if r.random()<.85 else []} for s in S[:2]}
    return {'scope':{'case':label},'lower':automaton(S,A,LB,L),'upper':automaton(S,A,B,H),'scenarios':sc}

def same(a,b):
    return a['layers']==b['layers'] and a['earliest_bad_prefix']==b['earliest_bad_prefix'] and a['certified_upper_safe_horizon']==b['certified_upper_safe_horizon']

def compute():
    R0={};C0={};out={};modelmeta={};cache={};checkpoints={}
    for name,coarse,wrong,s in [('coarse-closed',True,False,'closed'),('refined-closed',False,False,'closed'),('stale-closed',False,True,'closed'),
        ('refined-unknown',False,False,'unknown'),('stale-unknown',False,True,'unknown'),('stale-upper-frame',False,True,'upper-frame'),('stale-exact-frame',False,True,'exact-frame')]:
        raw={'P':paint(coarse,wrong),'S':story(s)};C={k:compile_component(m) for k,m in raw.items()};R0[name]=raw;C0[name]=C
        cp={};z,t=hist(C,100,{'P':2,'S':None},checkpoint_out=cp);checkpoints[name]=cp;validate_case(name,z,raw);out[name]=z;cache[name]=t
        modelmeta[name]={k:{'scope':m['scope'],'raw_binding':digest(m),'raw_scenarios':len(m['scenarios']),'language_quotient':{p:C[k][p] for p in ('lower','upper')},
                'raw_to_quotient':{p:C[k][p+'-map'] for p in ('lower','upper')},'scenario_projection':C[k]['scenarios'],'stats':C[k]['stats']} for k,m in raw.items()}
    # Independent raw-path enumeration on selected source roots, retaining
    # the same upper and lower relation graphs and all word prefixes.
    oracle_stats={}
    for name in ('coarse-closed','refined-closed','stale-unknown','stale-upper-frame','stale-exact-frame'):
        r=copy.deepcopy(R0[name]);p=r['P'];roots=sorted(p['scenarios'])
        # Keep representative compatible/incompatible roots, with all other
        # raw states still available as upper representatives.
        q=prev.paint('stale' in name);a=[s for s in roots if q['states'][s]['features']['compatible-derived']][:2];b=[s for s in roots if not q['states'][s]['features']['compatible-derived']][:2]
        p['scenarios']={s:p['scenarios'][s] for s in a+b}
        c={k:compile_component(v) for k,v in r.items()};d,_=hist(c,5,{'P':2,'S':None});o=oracle(r,5,{'P':2,'S':None})
        need(d['layers']==o['layers'] and {k:None if v is None else v['depth'] for k,v in d['earliest_bad_prefix'].items()}==o['earliest'],'source raw trajectory oracle')
        oracle_stats[name]={'direct':o,'monitor_state_layers':d['monitor_state_layers'],'monitor_transitions':d['monitor_transitions'],'cache':d['transition_cache']}
    # Seeded partial/nondeterministic arbitrary finite source-free graphs.
    r=random.Random(9012027);rand=0;random_nodes=0
    for j in range(80):
        raw={k:random_component(r,k+str(j)) for k in ('L','R')};C={k:compile_component(v) for k,v in raw.items()};N=r.randint(0,4);cap={k:r.choice([None,1,2]) for k in raw}
        z,_=hist(C,N,cap);o=oracle(raw,N,cap)
        need(z['layers']==o['layers'] and {k:None if v is None else v['depth'] for k,v in z['earliest_bad_prefix'].items()}==o['earliest'],'random independent raw oracle')
        random_nodes+=o['enumerated_scenario_prefix_words'];rand+=1
    # Dependency-safe incremental recomputation. Do not reuse aggregate
    # counts, re-evaluate the ordered scheduler DP with checked local rows.
    maint={}
    for before,after in [('coarse-closed','refined-closed'),('stale-unknown','stale-upper-frame'),('stale-upper-frame','stale-exact-frame'),('refined-closed','refined-unknown')]:
        unchanged=[k for k,v in R0[after].items() if digest(v)==C0[before][k]['raw_binding']]
        C={k:C0[before][k] if k in unchanged else compile_component(v) for k,v in R0[after].items()}
        need(C==C0[after],'component compile reuse differs')
        w,t=hist(C,100,{'P':2,'S':None},cache[before]);validate_case(after,w,R0[after]);need(same(w,out[after]),'incremental vs cold counts')
        maint[before+'->'+after]={'incremental':w['transition_cache'],'cold':out[after]['transition_cache'],
            'unchanged_raw_components':unchanged,'reused_component_bisimulation_row_checks':sum(sum(x['row_signature_checks'] for x in C[k]['stats'].values()) for k in unchanged),
            'same_dp_work':w['monitor_transitions']==out[after]['monitor_transitions'],'counts_recomputed_not_reused':True}
    C=C0['refined-closed'];w,_=hist(C,120,{'P':2,'S':None},cache['refined-closed'],resume=checkpoints['refined-closed']);cold,_=hist(C,120,{'P':2,'S':None});need(same(w,cold),'same relation longer horizon reuse')
    maint['unchanged-horizon-extension']={'incremental':w['transition_cache'],'cold':cold['transition_cache'],'checkpoint_depth':100,'incremental_dp_transitions':w['monitor_transitions'],'cold_dp_transitions':cold['monitor_transitions']}
    try:hist(C,120,{'P':1,'S':None},cache['refined-closed'],resume=checkpoints['refined-closed'])
    except ValueError:checkpoint_mismatch_rejected=True
    else:raise AssertionError('changed scheduler checkpoint accepted')
    # Evidence monotonicity verification on identical scenario/action universe.
    for a,b in [('coarse-closed','refined-closed'),('stale-unknown','stale-upper-frame'),('stale-upper-frame','stale-exact-frame')]:
        for x,y in zip(out[a]['layers'],out[b]['layers']):
            need(x['total_attempted_words']==y['total_attempted_words'] and x.get('certified-prefix-safe',0)<=y.get('certified-prefix-safe',0) and x.get('known-lower-bad-prefix',0)<=y.get('known-lower-bad-prefix',0) and x.get('unknown-prefix',0)>=y.get('unknown-prefix',0),'bound evidence monotonic counts')
    # Verify upper partition refinement is a simulation on actual Paint rows.
    m=prev.paint();a={s:R.projected(m,set(),s) for s in m['states']};b={s:R.projected(m,{'compatible-derived'},s) for s in m['states']};q={}
    for s in m['states']:
        need(b[s] not in q or q[b[s]]==a[s],'refined block does not project old');q[b[s]]=a[s]
    for e in R0['refined-closed']['P']['upper']['edges']:need([q[e[0]],e[1],q[e[2]]] in R0['coarse-closed']['P']['upper']['edges'],'upper projection missing')
    u0=R0['coarse-closed']['P'];u1=R0['refined-closed']['P']
    need({q[s] for s in u1['upper']['bad']}<=set(u0['upper']['bad']) and
         all({q[t] for t in v['upper']}<=set(u0['scenarios'][s]['upper']) for s,v in u1['scenarios'].items()),'upper bad/initial refinement not reflected')
    # Hypothetical Storybook qualification: upper contraction then lower expansion.
    u=R0['stale-unknown']['S'];v=R0['stale-upper-frame']['S'];w=R0['stale-exact-frame']['S']
    need(set(map(tuple,v['upper']['edges']))<=set(map(tuple,u['upper']['edges'])) and set(v['upper']['bad'])<=set(u['upper']['bad'])
        and set(map(tuple,v['lower']['edges']))<=set(map(tuple,w['lower']['edges'])),'wrong refinement polarity')
    raw={'D':nondet_demo()};C={k:compile_component(v) for k,v in raw.items()};z,_=hist(C,2,{'D':None})
    o=oracle(raw,2,{'D':None});need(z['layers']==o['layers'],'nondeterministic path-vs-word oracle')
    need(z['layers'][1]['known-lower-bad-prefix']==1 and z['layers'][1].get('unavoidable-complete-bad',0)==0 and len(raw['D']['lower']['edges'])==9,'probability counterexample')
    out['nondet']=z
    # Same nondeterministic action record has nine path outcomes but one
    # attempted action word, safety failure of universal claim, unknown mass.
    measure={'action_word':'a','word_count':1,'identified_path_records':9,'bad_path_records':1,'safe_path_records':8,'known_lower_bad_word':True,'all_upper_complete_paths_bad':False,
             'failure_probability_without_distribution':'not identified; can be any value in [0,1] if no branch-mass restriction'}
    # Missing external frame is not an independent product model.
    try:allwords(C0['stale-unknown'],2,{'P':2,'S':None},independent=False)
    except ValueError:unknown_boundary_rejected=True
    else:raise AssertionError('unqualified coupling accepted')
    # A corrupted quotient merge of different bad colors is rejected.
    m=raw['D']['lower'];q,Q,_=quotient(m);T=dict(Q);T['b']=T['g']
    try:verify_quotient(m,q,T)
    except ValueError:bad_merge_rejected=True
    else:raise AssertionError('bad merge accepted')
    return {'cases':out,'model_grounding':modelmeta,'source_small_oracles':oracle_stats,'maintenance':maint,'measure_counterexample':measure,
      'validation':{'analytic_counts_checked':7*101,'source_small_complete_path_word_oracles':len(oracle_stats),'seeded_random_raw_oracles':rand,
          'seeded_scenario_prefix_words':random_nodes,'incremental_cold_replays':len(maint),'refinement_pair_checks':3*101,'negative_projection_or_partition_controls':3,'checkpoint_mismatch_rejected':checkpoint_mismatch_rejected,
          'unknown_boundary_rejected':unknown_boundary_rejected,'bad_merge_rejected':bad_merge_rejected,'no_product_execution':True}}

def entry():
    out=Path(sys.argv[-1]);z=compute();verify='--verify' in sys.argv
    b=(json.dumps(z,sort_keys=True,ensure_ascii=False,indent=2)+'\n').encode();p=out/'results.json'
    if verify:need(p.read_bytes()==b,'not byte identical')
    else:p.write_bytes(b)
    print(z['validation'])
if __name__=='__main__':entry()
