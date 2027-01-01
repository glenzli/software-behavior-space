"""Generate and independently replay the finite evidence; no app runs."""
from pathlib import Path
import sys,json,copy,itertools,random
from region import *
import cases

def reject(fn):
    try:fn()
    except ValueError:return True
    raise AssertionError('negative control accepted')

def explicit_paths(m,C,N,mode):
    _,A=selection(m,C);I,E=domain(m,A,mode)
    p={(s,) for s in I};s=set(p);cur={x:x[0] for x in p}
    for _ in range(N):
        nxt={}
        for x,z in cur.items():
            for k,e in E.items():
                if e['from']==z:nxt[x+(k,)]=e['to']
        cur=nxt;s|=set(cur)
    return s,cur

def random_case(r,j):
    n=r.randrange(3,7);f={'f'+str(k):r.randrange(1,5) for k in range(r.randrange(1,5))}
    m=cases.blank({'case':'seeded-finite-oracle-'+str(j)},f)
    for i in range(n):
        s=str(i);b=i!=0 and r.random()<.3
        cases.add_state(m,s,[r.randrange(3)],{k:r.randrange(3) for k in f},i==0 or r.random()<.2,bad=b,upper_bad=not b and i!=0 and r.random()<.2)
    for s,t in itertools.product(m['states'],repeat=2):
        if r.random()<.24:cases.add_edge(m,s+':'+t,s,t,lo=r.random()<.65)
    m['anchors']=[{'initial':'0','edges':[]}]
    for k in range(r.randrange(1,4)):
        rr={s for s in m['initial']['hi'] if r.random()<.25};ee={i for i in m['edges']['hi'] if r.random()<.30}
        cases.assume(m,'a'+str(k),'seeded scope restriction',lambda s:s in rr,lambda i,e:i in ee)
    return m

def summarize(m,c):
    F,A,forbidden=validate(m);N=c['horizon'];front=scope_front(m,c)
    for v in front:
        v['upper_paths']=path_counts(m,v['selection'],N)
        v['lower_paths']=path_counts(m,v['selection'],N,'lo')
        Fs,_=selection(m,v['selection'])
        blocks=len({projected(m,Fs,x) for x in m['states']})
        p=shortest(m,v['selection'],max(0,blocks-1))
        v['quotient_blocks']=blocks
        v['certified_maximal_upper_safe_horizon']='all-finite-prefixes-of-declared-graph' if p is None else len(p['edges'])-1
        # Independently replay finite simple-path radius for unbounded label.
        if p is None:need(direct_verify(m,v['selection'],max(0,blocks-1)),'finite radius closure')
    form=[sorted(x) for x in mins([set(x)&A for x in c['minimal_pairs']])]
    return {'binding':digest(m),'scope':m['scope'],'horizon':N,'state_count':len(m['states']),
            'edge_counts':{k:len(v) for k,v in m['edges'].items()},'eligible_choices':len(F|A-forbidden),
            'all_selection_subsets':2**len(F|(A-forbidden)),'anchors':m['anchors'],'forbidden_assumptions':sorted(forbidden),
            'minimal_pairs':c['minimal_pairs'],'minimal_cost':min((v['cost'] for v in front),default=None),
            'minimal_assumption_choice_sets':form,'cost_and_scope_frontier':front,
            'pareto_indices':[i for i,v in enumerate(front) if not v['dominated_by_indices']],
            'witness_types':{'stitched':sum(not w['concrete_upper_path'] for w in c['witnesses']),
                'upper_only_joined':sum(w['concrete_upper_path'] and not w['concrete_lower_witness'] for w in c['witnesses']),
                'concrete_lower':sum(w['concrete_lower_witness'] for w in c['witnesses'])},
            'upper_bad_without_choices':shortest(m,[],N),'concrete_upper_bad_without_assumptions':shortest(m,[],N,'hi',True),
            'concrete_lower_bad_without_assumptions':shortest(m,[],N,'lo',True),
            'oracle_calls':c['oracle_calls'],'seed_count':c['seed_count'],'conflict_count':len(c['witnesses'])}

def compute():
    F=cases.family();F.update({'story-guard100':cases.story_guard(100),'rust-incomparable':cases.rust_at_least_one(),
        'rust-dynamic':cases.rust_at_least_one(True),'rust-dynamic-anchors':cases.rust_at_least_one(True,True),
        'rising':cases.rising(24),'rising-derived':cases.rising(24,True)})
    horizons={'paint-correct':[1,2],'paint-anchors':[2],'paint-stale':[1,2],'storybook':[0,1,2,3],
              'story-guard20':[20,21,100],'story-guard100':[100,101],'rust':[0,1,20,100],
              'rust-alias':[1,2],'rust-opaque':[1,2],'missing-feature':[1,2],
              'rust-incomparable':[1,2,100],'rust-dynamic':[1,2,100],'rust-dynamic-anchors':[1,2,100],
              'rising':[1,4,24],'rising-derived':[1,4,24]}
    cert={};res={};oracles=0
    for k,m in F.items():
        prev=[]
        for n in horizons[k]:
            name=k+'@'+str(n);c=solve(m,n,prev);check(m,c);cold=solve(m,n)
            need(c['minimal_pairs']==cold['minimal_pairs'],'old-horizon conflict reuse unsound')
            cert[name]=c;z=summarize(m,c);z['cold_oracle_calls']=cold['oracle_calls']
            if not k.startswith('rising'):
                need(exhaust(m,n)==c['minimal_pairs'],'independent complete finite subset oracle');oracles+=1
            else:
                exact=([['aggregate-valid'],sorted('f'+str(j) for j in range(1,n+1))] if k=='rising-derived' else [sorted('f'+str(j) for j in range(1,n+1))])
                need(c['minimal_pairs']==exact,'general distinct singleton seam family')
            res[name]=z;prev=[w['path'] for w in c['witnesses']]
    # Independent property expected from actual frozen models.
    def result(k,n):return res[k+'@'+str(n)]
    need(result('paint-correct',2)['minimal_pairs']==[['compatible-derived'],['currentWord'],['memberMask'],['hasA','hasB','layerCount']],'Paint min supports')
    need(result('paint-stale',2)['concrete_lower_bad_without_assumptions'] is not None and ['cut-compatible'] in result('paint-stale',2)['minimal_pairs'],'Paint exact stale path/conditional sufficiency')
    need(result('storybook',1)['minimal_cost']==1 and result('storybook',2)['minimal_cost']==2 and not result('storybook',3)['minimal_pairs'],'source horizon support scaling')
    for n in (20,100):
        z=result('story-guard'+str(n),n);need(z['minimal_pairs']==[[]] and z['cost_and_scope_frontier'][0]['upper_paths']['length_N']==2**n,'known callback combinatorics')
        z=result('story-guard'+str(n),n+1);need(z['minimal_pairs']==[['only-known-delivery-frames']] and z['concrete_lower_bad_without_assumptions'] is None and z['concrete_upper_bad_without_assumptions'] is not None,'opaque writer uncertainty')
    need(all(x['upper_paths']['length_N']==8*3**100 for x in result('rust',100)['cost_and_scope_frontier']),'Rust source repeated action count')
    need(result('rust-incomparable',100)['minimal_assumption_choice_sets']==[['keep-A'],['keep-B']],'nonunique weakest assumption sets')
    # Incomparable scopes: each permits an independent clear forbidden by the other.
    g=F['rust-incomparable'];sig=[trace_signature(g,[k],100) for k in ['keep-A','keep-B']]
    need(sig[0][1]-sig[1][1] and sig[1][1]-sig[0][1],'not genuinely incomparable')
    g=F['rust-dynamic'];sig=[trace_signature(g,[k],100) for k in ['keep-A','keep-B','coordination-guard']]
    need(all(sig[i][0]<=sig[2][0] and sig[i][1]<sig[2][1] for i in (0,1)),'proposed dynamic guard must be weaker')
    need(result('rust-dynamic-anchors',100)['minimal_pairs']==[['coordination-guard']],'admissible anchor restriction')

    r=random.Random(7012027);random_oracles=0;trace_checks=0;horizon_checks=0
    for j in range(144):
        m=random_case(r,j);n=r.randrange(0,4);c=solve(m,n);check(m,c)
        need(c['minimal_pairs']==exhaust(m,n),'seeded independent exhaustive oracle')
        c1=solve(m,n+1,[w['path'] for w in c['witnesses']]);check(m,c1);need(c1['minimal_pairs']==exhaust(m,n+1),'seeded horizon oracle')
        need(all(any(set(x)<=set(y) for x in c['minimal_pairs']) for y in c1['minimal_pairs']),'horizon monotonicity')
        horizon_checks+=1;random_oracles+=2
        fs,aa,bad=validate(m);L=sorted(fs|(aa-bad))
        for _ in range(4):
            a={k for k in L if r.random()<.4};b={k for k in L if r.random()<.4}
            for mode in ('lo','hi'):
                pa,fa=explicit_paths(m,a,n,mode);pb,fb=explicit_paths(m,b,n,mode)
                sa=trace_signature(m,a,n,mode);sb=trace_signature(m,b,n,mode)
                need((pa<=pb)==(sa[0]<=sb[0] and sa[1]<=sb[1]),'trace inclusion equivalence')
                pc=path_counts(m,a,n,mode);need(pc['length_N']==len(fa) and pc['all_prefixes_le_N']==len(pa),'path count exact')
                cc=shortest(m,a,n,mode,True);all_safe=all((x[0] if len(x)==1 else m['edges'][mode][x[-1]]['to']) not in m['bad'][mode] for x in pa)
                need((cc is None)==all_safe,'concrete path witness oracle')
                trace_checks+=1
    # Proof reuse versus source/horizon churn. A frozen source change must
    # invalidate model binding; only explicit contraction permits conditional
    # proof transfer, and old negative paths must remain replayable.
    maint={}
    m=F['paint-correct'];c=cert['paint-correct@2'];k=c['minimal_pairs'][0]
    new=copy.deepcopy(m);new['scope']={**new['scope'],'controlled_change':'remove one known edge'};i=next(i for i in new['edges']['hi'] if i not in new['anchors'][0]['edges']);del new['edges']['hi'][i];new['edges']['lo'].pop(i,None)
    need(reject(lambda:check(new,c)) and contraction(m,new,k,2,2) and direct_verify(new,k,2),'contraction transfer')
    maint['upper_contraction']={'old_binding_rejected':True,'conditional_transfer':True,'chosen':k,'removed_edge':i}
    old=F['rust'];new=F['rust-alias'];k=['A-true-requests'];need(not contraction(old,new,k,20,20),'unsafe alias transfer')
    need(not direct_verify(new,k,20) and shortest(new,k,20,'lo',True) is not None,'related semantic alias interference')
    maint['new_alias']={'conditional_transfer':False,'concrete_lower_path':shortest(new,k,20,'lo',True)}
    old=F['storybook'];k=['gt0'];need(direct_verify(old,k,1) and not direct_verify(old,k,2) and not contraction(old,old,k,1,2),'horizon extension must recheck')
    maint['horizon_extension']={'old_horizon':1,'new_horizon':2,'new_upper_stitch':shortest(old,k,2),'lower_bad_does_not_exist':shortest(old,k,2,'lo',True) is None}
    m=F['missing-feature'];c=cert['missing-feature@2'];new=copy.deepcopy(m);new['features']['split-hidden']={'cost':1}
    for s,v in new['states'].items():v['features']['split-hidden']=s=='y'
    old=copy.deepcopy(c['witnesses'][0]['path']);need(conflict(m,old,2)['clause']==[] and conflict(new,old,2)['clause']==['split-hidden'],'feature grammar changes conflict')
    c2=solve(new,2,[old]);check(new,c2)
    maint['new_observable']={'old_binding_rejected':reject(lambda:check(new,c)),'recomputed_front':c2['minimal_pairs'],'old_path_requalified':True}
    # Invalid witness and adversarial certificate corruption.
    m=F['storybook'];c=cert['storybook@2'];neg=0
    def corrupt(mut):
        nonlocal neg
        q=copy.deepcopy(c);mut(q);reject(lambda:check(m,q));neg+=1
    corrupt(lambda q:q.update(model_binding='bad'))
    corrupt(lambda q:q['witnesses'][0].update(clause=[]))
    corrupt(lambda q:q['witnesses'][0]['path'].update(initial='other'))
    corrupt(lambda q:q['witnesses'][0].update(concrete_lower_witness=True))
    corrupt(lambda q:q['witnesses'][0].update(seams=[]))
    corrupt(lambda q:q['minimal_pairs'].pop())
    corrupt(lambda q:q['minimal_pairs'].append(['gt0','gt1','layout']))
    corrupt(lambda q:q.update(witnesses=[],minimal_pairs=[[]]))
    corrupt(lambda q:q.update(horizon=3))
    corrupt(lambda q:q.update(horizon=0))
    reject(lambda:shortest(F['paint-anchors'],['cut-compatible'],2));neg+=1
    reject(lambda:shortest(F['rust-dynamic-anchors'],['keep-B'],2));neg+=1
    need(not cert['missing-feature@2']['minimal_pairs'] and shortest(F['missing-feature'],[],2,'hi',True) is None,'empty clause is not concrete bad')
    return cert,{'cases':res,'maintenance':maint,'validation':{'source_and_control_horizon_cases':len(res),'independent_subset_oracles':oracles,'seeded_independent_subset_oracles':random_oracles,
        'seeded_horizon_monotonicity_checks':horizon_checks,'bounded_path_language_count_and_inclusion_oracles':trace_checks,
        'independent_symbolic_rising_cases':6,'tampering_and_anchor_negative_controls':neg,
        'maintenance_cases':len(maint),'no_new_product_execution':True}}

def entry():
    out=Path(sys.argv[-1]);verify='--verify' in sys.argv
    c,r=compute()
    for name,obj in [('certificates.json',c),('results.json',r)]:
        b=(json.dumps(obj,sort_keys=True,ensure_ascii=False,indent=2)+'\n').encode();p=out/name
        if verify:need(p.read_bytes()==b,name+' not byte-identical')
        else:p.write_bytes(b)
    print(r['validation'])
if __name__=='__main__':entry()
