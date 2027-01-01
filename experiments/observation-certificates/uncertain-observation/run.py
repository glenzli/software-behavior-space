from pathlib import Path
import sys,json,itertools,collections,random
from cases14 import *
from uncertain import *

def add_witness(q,c,z):
    if z['status']!='QUALIFIED_REGION':return z
    return {**z,'upper_candidate_path':witness(q,c,z['upper_bad_candidate'],'upper'),
            'known_candidate_lower_path':witness(q,c,z['known_attainable_bad_candidate'],'lower')}
def obs_summary(q,c,F,L,HL,center,kinds,h,radii,target=None):
    f,D=boundary(c,F,center,kinds,h,L,HL,target);n=verify_box(c,D,h,L,HL,f)
    rows=[]
    for e in radii:
        U=box(D,e);z=add_witness(q,c,region(c,U,U&set(L),HL));rows.append({'closed_radius_vector':list(e),'result':z})
    return {'boundary':f,'radii':rows,'independent_box_checks':n}

def direct_nonadaptive(c,U,HL,Ps):
    # Enumerate all admissible response tuples for selected fields and
    # check all compatible state sets have a singleton exact distance.
    D=c['distance'];good=[]
    X=sorted(U)
    for i in range(1<<len(Ps)):
        ss=[p for j,p in enumerate(Ps) if i>>j&1];by={}
        for s in X:
            for r in itertools.product(*(p['response_support'][s] for p in ss)):
                by.setdefault(r,set()).add(s)
        if all(len({D['upper'][s] for s in v}|{D['lower'][s] if s in HL else c['H']+1 for s in v})==1 for v in by.values()):
            good.append({p['id'] for p in ss})
    return [sorted(x) for x in R.mins(good)]
def exhaustive_width(c,U,HL,Ps,B):
    # Independent complete decision-tree game on small states, directly
    # form all outcome-compatible subsets and query actual interval width.
    from functools import lru_cache
    D=c['distance']
    def val(X):return max(D['lower'][s] if s in HL else c['H']+1 for s in X)-min(D['upper'][s] for s in X)
    @lru_cache(None)
    def v(X,b):
        z=val(X)
        for p in Ps:
            if p['cost']>b:continue
            outcomes=set(y for s in X for y in p['response_support'][s])
            z=min(z,max(v(frozenset(s for s in X if y in p['response_support'][s]),b-p['cost']) for y in outcomes))
        return z
    return v(frozenset(U),B)
def compute():
    out={};cert={};boxchecks=0;games=0
    q,c,F,scope=paint(True);U=set(F);o=obs_summary(q,c,F,U,U,{'hasA':True,'hasB':True,'layerCount':2},{'hasA':'discrete','hasB':'discrete','layerCount':'int'},2,[(0,0,0),(0,0,1),(0,1,0),(1,0,0),(1,1,1)],(3,3))
    need(o['boundary']['possible_bad_radius_antichain']==[[0,0,1],[0,1,0],[1,0,0]],'Paint exact three-axis boundary')
    need(o['radii'][0]['result']['upper_count']==24 and o['radii'][0]['result']['certified_all_compatible_safe_through']==2,'known compatible state region')
    need(all(x['result']['earliest_known_candidate_lower_bad']==2 for x in o['radii'][1:]),'one unit error admits actual modeled bad')
    # If the same error box is only an upper measurement bound rather
    # than a qualified attainable outcome relation, no compatible lower
    # root may be asserted solely from the numeric bound.
    _,D=boundary(c,F,{'hasA':True,'hasB':True,'layerCount':2},{'hasA':'discrete','hasB':'discrete','layerCount':'int'},2,U,U)
    X=box(D,[1,1,1]);v=region(c,X,set(),U)
    need(v['earliest_upper_possible_bad']==2 and v['earliest_known_candidate_lower_bad']==3,'upper sensor bound is not lower attainability')
    out['paint-compatible-observation']={'scope':scope,**o,'same_box_upper_measurement_only':v};boxchecks+=o['independent_box_checks'];cert['paint']=c
    o=obs_summary(q,c,F,U,U,{'hasA':True,'hasB':True,'layerCount':0},{'hasA':'discrete','hasB':'discrete','layerCount':'int'},2,[(0,0,0),(1,1,1)])
    need(o['radii'][0]['result']['status']=='INCONSISTENT_OBSERVATION','impossible sensor output');out['paint-inconsistent-center']=o;boxchecks+=o['independent_box_checks']
    K={s for s,v in F.items() if v['layerCount']==2};Ps=[probe(F,K,'hasA',1),probe(F,K,'hasB',1),probe(F,K,'memberMask',4),probe(F,K,'currentWord',6),
         probe(F,K,'lateRefSame',1),probe(F,K,'hasA',1,1),probe(F,K,'hasB',1,1)]
    z=separations(c,K,K,Ps);need(z['minimal_observer_sets']==direct_nonadaptive(c,K,K,Ps),'Paint support exact exhaustive')
    V=[observable_choices(c,K,K,Ps,b,K) for b in range(5)];games+=5
    need(V[0]['initial_width']==1 and V[1]['best_worst_width']==1 and V[2]['best_worst_width']==0,'Paint budget minimum')
    noisy=[p for p in Ps if p['id'].endswith('r1')];z2=separations(c,K,K,noisy);need(z2['status']=='NO_RESOLUTION_IN_ADMITTED_PRODUCT_MEASUREMENT_LIBRARY','same coarse measurement does not resolve')
    out['paint-missing-membership']={'initial':add_witness(q,c,region(c,K,K,K)),'minimal_nonadaptive':z,'adaptive_budget':V,'noisy_only':z2}
    # Same measurement geometry, different question/policy. The actual
    # correct guard driver needs no observation at all for this safety claim.
    q2,c2,F2,scope2=paint(False);U2=set(F2);need(region(c2,U2,U2,U2)['certified_all_compatible_safe_through']==2,'correct source guaranteed all roots')
    out['paint-correct-all-observation']={'scope':scope2,'robust_region':region(c2,U2,U2,U2)};cert['paint-correct']=c2
    # Storybook actual source retained state scenarios, not arbitrary private
    # field combinations assumed feasible. Metric in represented redo index.
    q,c,F,L,scope=story();U=set(F);HL=U
    o=obs_summary(q,c,F,L,HL,{'remaining':2},{'remaining':'int'},1,[(0,),(1,),(2,)],(2,2))
    need(o['radii'][1]['result']['actual_hidden_state_distance_interval']==[1,3] and o['radii'][1]['result']['certified_all_compatible_safe_through']==0,'one step error exact radius')
    out['storybook-remaining-noise']={'scope':scope,**o};boxchecks+=o['independent_box_checks'];cert['story']=c
    K={s for s,v in F.items() if v['index']==1};Ps=[probe(F,K,'length',2),probe(F,K,'remaining',2),probe(F,K,'top',1),probe(F,K,'last_result',1),
      probe(F,K,'length',1,1,'int'),probe(F,K,'remaining',1,1,'int')]
    zz=separations(c,K,HL,Ps);need(zz['minimal_observer_sets']==direct_nonadaptive(c,K,HL,Ps),'Storybook exact support oracle')
    V=[observable_choices(c,K,HL,Ps,b,K&L) for b in range(4)];games+=4
    out['storybook-known-index-unknown-length']={'initial':add_witness(q,c,region(c,K,K&L,HL)),'minimal_nonadaptive':zz,'adaptive_budget':V}
    # Delay: exact initial remaining=3 (length four root), known admitted
    # redo calls. At most k actual represented steps during the read age.
    root={s for s in q['lower']['initial'] if F[s]['remaining']==3};need(len(root)==2,'Storybook source roots')
    delay=[]
    for k in range(4):
        A=image(q['upper'],root,k,True);B=image(q['lower'],root,k,True)
        a=image(q['upper'],root,k,False);b=image(q['lower'],root,k,False)
        z=region(c,A,B,HL);zz=region(c,a,b,HL)
        need(z['earliest_upper_possible_bad']==3-k and zz['actual_hidden_state_distance_interval']==[3-k,3-k],'delayed cursor exact source recurrence')
        delay.append({'age_upper_steps':k,'bounded_delay':z,'exact_delay':zz})
    out['storybook-stale-read']={'old_remaining':3,'age_profiles':delay,'scope':'same source fixed owner isolated redo driver; delay bound in qualified represented invocations, not seconds'}
    # Missing lower source action availability is structural, not sensor error.
    q,c,F,L,scope=story(True);U=set(q['upper']['initial']);Ps=[probe(F,U,k,1) for k in ('remaining','index','length','layout')]
    V=observable_choices(c,U,U,Ps,4,U);games+=1;need(V['best_worst_width']==V['irreducible_structural_width_lower']==1,'measurement cannot create lower source evidence')
    out['storybook-structural-unknown']={'initial':region(c,U,U,U),'adaptive':V,'resolution':separations(c,U,U,Ps),'scope':scope};cert['story-partial']=c
    # Archived true reentry cut: preserving the old captured word at t does
    # not establish next-apply precondition after possible foreign callback.
    q,c,d,scope=paint_delay();root={'captured'};z=region(c,root,root,root)
    U=image(d,root,1,True);w=add_witness(q,c,region(c,U,U,U))
    need(z['certified_all_compatible_safe_through']==1 and w['earliest_known_candidate_lower_bad']==1,'actual boundary invalidates stale read')
    out['paint-stale-read']={'before_callback':z,'after_at_most_one_callback':w,
        'unknown_timing_upper_only':region(c,U,set(),U),'scope':scope,'archived_actual_callback_states':['captured','edited-stale','lost']};cert['paint-delay']=c
    # Correlated measurement outcomes with identical marginal supports.
    c,U,p,j=coupled_noise();v=observable_choices(c,U,U,p,4,U);w=observable_choices(c,U,U,[j],2,U);games+=2
    need(v['best_worst_width']==1 and w['best_worst_width']==0,'joint measurement correlation')
    out['joint-error-support']={'marginal_only':v,'qualified_joint_probe':w,'marginal_nonadaptive':separations(c,U,U,p),
        'declared_joint_nonadaptive':separations(c,U,U,[j]),'scope':'joint parity-correlated measurement support is specified, not inferred; individual readings both fully ambiguous'}
    # Arbitrarily close numeric observables do not imply comparable radius.
    # Rational unit rescaling of integer metric illustrates: state 0 vs state
    # 1/10^6 apart, safety threshold can still jump H+1 to 0.
    S=['x','y'];q=query(S,[],[],['y'],['y'],S,S,100,'controlled-no-Lipschitz');cc=certified(q)
    out['no-generic-Lipschitz']={'distance_units':'|integer coordinate difference| * 10^-6','feature_values':{'x':0,'y':1},'readout':cc['distance'],
       'distance_between_observations_exact':'1/1000000','capped_bad_distance_jump':101,'note':'arbitrary scale can shrink separation; no continuity/Lipschitz of program behavior inferred from numeric closeness'}
    # Seeded interval partial evidence and noisy product measurement oracle.
    rng=random.Random(14012027);rnd=0;nonadapt=0
    for j in range(90):
        S=[str(k) for k in range(rng.randint(2,6))];E=[(s,'a',t) for s,t in itertools.product(S,repeat=2) if rng.random()<.23]
        lo=[e for e in E if rng.random()<.7];B=[s for s in S if rng.random()<.4];Bl=[s for s in B if rng.random()<.8];H=rng.randint(0,4)
        q=query(S,lo,E,Bl,B,S,S,H,'seeded'+str(j));c=certified(q);U=set(S);HL={s for s in S if rng.random()<.8}
        F={s:{'n':rng.randrange(4),'b':bool(rng.randrange(2))} for s in S};f,D=boundary(c,F,{'n':rng.randrange(4),'b':bool(rng.randrange(2))},{'n':'int','b':'discrete'},rng.randint(0,H),U,HL)
        boxchecks+=verify_box(c,D,f['query_horizon'],U,HL,f)
        Ps=[probe(F,U,'n',2,0,'int'),probe(F,U,'n',1,1,'int',False),probe(F,U,'b',1),probe(F,U,'b',1,1,'discrete',False)]
        budget=rng.randint(0,4);z=observable_choices(c,U,HL,Ps,budget,U);need(z['best_worst_width']==exhaustive_width(c,U,HL,Ps,budget),'seeded adaptive width')
        rnd+=1
        if all(s in HL and c['distance']['upper'][s]==c['distance']['lower'][s] for s in U):
            a=separations(c,U,HL,Ps);need(a['minimal_observer_sets']==direct_nonadaptive(c,U,HL,Ps),'seeded product observer minimality');nonadapt+=1
    # Additional exact finite arbitrary readout/measurement tables assure
    # enough product support cases with no structural gap for hitting oracle.
    for j in range(48):
        S=[str(k) for k in range(rng.randint(2,6))];H=4;d={s:rng.randint(0,H+1) for s in S};c={'H':H,'distance':{'upper':d,'lower':d}}
        U=set(S);F={s:{'n':rng.randrange(4),'b':bool(rng.randrange(2))} for s in S};Ps=[probe(F,U,'n',2,0,'int'),probe(F,U,'n',1,1,'int'),probe(F,U,'b',1),probe(F,U,'b',1,1)]
        z=separations(c,U,U,Ps);need(z['minimal_observer_sets']==direct_nonadaptive(c,U,U,Ps),'exact readout product oracle');nonadapt+=1
    neg=0
    for fn in (lambda:region(c,{'not-a-state'},set(),set()),lambda:box({'a':(1,)},[-1]),lambda:metric(True,1,'int')):
        try:fn()
        except ValueError:neg+=1
        else:raise AssertionError('negative accepted')
    return {'results':out,'validation':{'independent_integer_box_checks':boxchecks,'source_and_control_adaptive_games':games,'seeded_adaptive_width_oracles':rnd,
        'nonadaptive_product_exhaustive_oracles':nonadapt+2,'negative_controls':neg,'no_actual_product_execution':True}},cert
def entry():
    o=Path(sys.argv[-1]);z,c=compute()
    for k,v in [('results.json',z),('certificates.json',c)]:
        b=(json.dumps(v,sort_keys=True,ensure_ascii=False,indent=2)+'\n').encode();p=o/k
        if '--verify' in sys.argv:need(p.read_bytes()==b,'byte mismatch '+k)
        else:p.write_bytes(b)
    print(z['validation'])
if __name__=='__main__':entry()
