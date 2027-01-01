from cases16 import *
import json,sys

def plain(x):return json.loads(json.dumps(x,sort_keys=True))
def must_fail(f):
    try:f()
    except (ValueError,AssertionError):return 1
    raise AssertionError('tampering accepted')
def minimize(S):
    A=set(map(frozenset,S))
    return {x for x in A if not any(y<x for y in A)}
def main():
    R={'predecessor_manifest_sha256':PIN,'method':'persistent qualification guards over finite semantic model alternatives; exact dual reach masks; conditional proof package closure and hitting sets',
       'cases':{},'soundness_counterexamples':{},'compositions':{},'negative_checks':0}
    Cs={};Models={};raw_total=collections.Counter();plans_total=0
    def case(k,m,H=None):
        c=solve(m,H);check(m,c);Cs[k]=c;Models[k]=m;a=audit(m,c);raw_total.update(a)
        K=allmask(m)
        R['cases'][k]={'scope':m['scope'],'model_binding':c['model'],'H':H,'worlds':m['worlds'],'state_count':len(m['states']),
            'edge_counts':{u:len(m['edges'][u]) for u in ('lo','hi')},'upper_bad_worlds':names(m,c['hi']['candidate_bad']),'lower_bad_worlds':names(m,c['lo']['candidate_bad']),
            'safe_worlds':names(m,K&c['hi']['root_mask']&~c['hi']['candidate_bad']),'whole_region_status':readout(c,K),
            'stats':{u:c[u]['stats'] for u in ('lo','hi')},'proof_checks':c['proof_checks'],'independent_oracle':a,
            'first_bad':{u:{w:next((i for i,z in enumerate(c[u]['bad_cumulative']) if z&bits(m,[w])),None) for w in m['worlds']} for u in ('lo','hi')}}
        return c
    def plan(k,m,c,P,seed,K=None):
        nonlocal plans_total
        K=allmask(m) if K is None else K
        o=minimal_plans(m,c,P,K,seed);n=oracle_plans(m,c,P,K,seed,o);o['oracle_subsets']=n;plans_total+=n
        R['cases'][k].setdefault('conditional_plans',{})[seed]=o
        R['cases'][k]['proposed_packages']={j:{**v,'truthful_success_worlds':names(m,v['mask'])} for j,v in P.items()}
        return o
    m,P=paint();c=case('paint-callback-admission',m)
    need(names(m,c['hi']['candidate_bad'])==names(m,c['lo']['candidate_bad'])==['11'],'Paint conditional actual source path')
    for seed in ('00','01','10'):plan('paint-callback-admission',m,c,P,seed)
    p=R['cases']['paint-callback-admission'];p['source_witness_world11']=raw(m,'11','lo',None)[3]
    need(p['source_witness_world11']==['capture','foreign','apply-captured'],'archived Paint path')
    # Nonvacuity of ordinary apply anchor in every hypothetical scope.
    for w in m['worlds']:
        b=bits(m,[w]);need(all(m['edges']['lo'][e]['mask']&b for e in ['capture','apply-direct']),'normal Paint anchor removed')
    p['preserved_ordinary_anchor']=['capture','apply-direct']
    # Sequential exact seam transfer in the Boolean guard algebra:
    # the first segment reaches captured in all worlds, the second
    # goes via foreign and stale apply in the intersection only.
    A=m['edges']['lo']['capture']['mask']
    B=m['edges']['lo']['foreign']['mask']&m['edges']['lo']['apply-captured']['mask']
    need(A&B==c['lo']['candidate_bad'],'qualified seam composition')
    R['compositions']['paint-exact-seam']={'prefix_guard':names(m,A),'suffix_guard':names(m,B),'composed':names(m,A&B),'seam':'captured, retained fixed qualification identity'}

    m,P=story();c=case('storybook-unknown-external',m,21);d=case('storybook-before-external',m,20)
    need(not d['hi']['candidate_bad'] and c['hi']['candidate_bad'].bit_count()==7 and not c['lo']['candidate_bad'],'Story qualified/upper-only coverage')
    need(all((w in names(m,c['hi']['candidate_bad']))==(v['admit'] and not(v['guard'] and v['reference'] and v['floor'])) for w,v in m['worlds'].items()),'analytic Story conditional formula')
    for seed in names(m,allmask(m)&~c['hi']['candidate_bad']):plan('storybook-unknown-external',m,c,P,seed)
    R['cases']['storybook-unknown-external']['successful_budget_frontiers']=[budget_frontier(m,c,P,allmask(m),'1111',b) for b in (2,3,4)]
    R['cases']['storybook-unknown-external']['known_exact_unsafe_completion_still_unresolved']=readout(c,bits(m,['1110']))
    need(readout(c,bits(m,['1110']))=='UNRESOLVED','upper-only to lower promotion')
    absent={k:v for k,v in P.items() if k in ('prove-guard','prove-reference')}
    obstruction=minimal_plans(m,c,absent,allmask(m),'1111');n=oracle_plans(m,c,absent,allmask(m),'1111',obstruction);plans_total+=n
    need(not obstruction['solutions'] and obstruction['obstruction_world']=='1110','source qualification obstruction')
    R['soundness_counterexamples']['cannot_certify_missing-floor']={**obstruction,'oracle_subsets':n,
       'meaning':'even successful guard/reference proofs leave admitted floor-breaking possibility; no absence from tests'}
    # One-sided attempt outcomes: failure/inconclusive is identity, no
    # synthetic complement. A fully truthful source test would need explicit
    # qualification for both outcomes.
    R['soundness_counterexamples']['inconclusive-not-exclusion']={'before':names(m,allmask(m)),
       'successful-packed-with-binding':names(m,P['packed-frame']['mask']),'inconclusive':names(m,allmask(m)),
       'statuses':[readout(c,P['packed-frame']['mask']),readout(c,allmask(m))],
       'meaning':'attempt success is hypothetical; inconclusive cannot prove the complement or narrow candidate set; worst-case no universal improvement'}
    # Exact OR bad composition and qualification-package families for
    # separately qualified safety factors sharing the same model identities.
    Z={f:case('storybook-factor-'+f,story_factor(m,f),21) for f in ('guard','reference','floor')}
    union=0
    for z in Z.values():union|=z['hi']['candidate_bad']
    need(union==c['hi']['candidate_bad'],'factor bad set union')
    out={}
    for seed in ('1111','0111'):
        local={f:plan('storybook-factor-'+f,Models['storybook-factor-'+f],z,P,seed) for f,z in Z.items()}
        joint=minimize([set().union(*(set(x['packages']) for x in A)) for A in itertools.product(*(v['solutions'] for v in local.values()))])
        direct={frozenset(x['packages']) for x in R['cases']['storybook-unknown-external']['conditional_plans'][seed]['solutions']}
        need(joint==direct,'minimal closed composition')
        out[seed]={'local':{f:[v['packages'] for v in z['solutions']] for f,z in local.items()},
           'global_minima':[sorted(S) for S in sorted(joint,key=lambda x:sorted(x))],
           'global_costs':sorted(sum(P[k]['cost'] for k in S) for S in joint)}
    R['compositions']['storybook-factor-conjunction']=out
    # Shared source identity persists across every edge. Both controlled
    # fixed protocol variants are safe; erasing identity invents a bad path.
    m,P=rust();c=case('rust-fixed-protocol-unknown',m)
    need(names(m,c['hi']['candidate_bad'])==names(m,c['lo']['candidate_bad'])==['stale-prepare'],'Rust guarded source relation')
    for seed in ('atomic-invalidate','recheck'):plan('rust-fixed-protocol-unknown',m,c,P,seed)
    K=bits(m,['atomic-invalidate','recheck']);need(readout(c,K)=='CERTIFIED_SAFE','disjunctive qualification')
    z=forget_guards(m,K);q=case('rust-forget-persistent-mode',z)
    _,d,_,path,_=raw(z,'merged','hi',None);need(d==4 and q['hi']['candidate_bad']==1,'union false bad')
    support=K;steps=[]
    for i in path:
        e=m['edges']['hi'][i];step=e['mask']&K;support&=step
        steps.append({'id':i,'from':e['from'],'to':e['to'],'label':e['label'],'possible_fixed_modes':names(m,step)})
    need(not support and all(x['possible_fixed_modes'] for x in steps),'path qualifier seam lost')
    R['soundness_counterexamples']['persistent-identity-forgotten']={'safe_disjunctive_mode_set':names(m,K),'union_bad_length':d,'mixed_path':steps,'shared_world_intersection':names(m,support),
      'meaning':'joining independently feasible upper edges loses their common implementation identity; if real implementation can change mode, that is a different model requiring source evidence'}
    # Pure controlled proof planning. Greedy greatest eliminated worlds per
    # cost picks P first but requires both Q and R afterwards.
    m,P=greedy_case();c=case('controlled-greedy',m);o=plan('controlled-greedy',m,c,P,'0')
    g=greedy(m,c,P,allmask(m),'0');need(g['packages']==['P','Q','R'] and o['solutions'][0]['packages']==['Q','R'],'greedy example')
    R['soundness_counterexamples']['greedy-cost']={'greedy':g,'optimal':o['solutions'],'conditional_budget_frontiers':[budget_frontier(m,c,P,allmask(m),'0',b) for b in (1,2)],
       'meaning':'counts are distinct declared semantic alternatives, not probabilities; exact minimal hitting sets avoid greedy overlap'}
    m,P=inconsistent_case();c=case('controlled-no-cover',m);o=plan('controlled-no-cover',m,c,P,'0');need(o['obstruction_world']=='6','missing cover obstruction')
    m,P=rootless_case();c=case('controlled-rootless',m);o=plan('controlled-rootless',m,c,P,'normal')
    need(readout(c,P['exclude-bad-effect']['mask'])=='MISSING_ADMITTED_ROOT' and readout(c,0)=='INCONSISTENT_QUALIFICATION','nonvacuity')
    need(o['solutions'][0]['packages']==['exclude-bad-effect','qualify-admitted-root'],'separate root obligation')
    R['soundness_counterexamples']['vacuous-safety']={'exclude-bad-but-rootless':readout(c,P['exclude-bad-effect']['mask']),'empty-worlds':readout(c,0),'needed':o['solutions']}
    # Exponential number of incomparable minimal proof plans.
    widths=[]
    for N in range(1,8):
        m,P=exponential(N);c=solve(m);o=minimal_plans(m,c,P,allmask(m),'0');need(len(o['solutions'])==2**N and all(x['cost']==N for x in o['solutions']),'exponential proofs')
        n=oracle_plans(m,c,P,allmask(m),'0',o) if N<=5 else 0;plans_total+=n
        widths.append({'independent_unknown_effects':N,'packages':2*N,'minimum_proof_sets':len(o['solutions']),'expanded':o['expanded'],'oracle_subsets':n})
    R['soundness_counterexamples']['exponential-minimal-plans']=widths
    # Random partial guarded graphs + independent subset oracle, include
    # prerequisite dependencies and incomplete package languages.
    rnd=collections.Counter()
    for seed in range(88):
        m,P=random_case(seed+79201);H=None if seed%2 else seed%5;c=solve(m,H);check(m,c);rnd.update(audit(m,c))
        o=minimal_plans(m,c,P,allmask(m),'0');n=oracle_plans(m,c,P,allmask(m),'0',o);plans_total+=n
        rnd['graphs']+=1;rnd['subset_oracle']+=n;rnd['plan_solutions']+=len(o['solutions']);rnd['obstructed']+=not bool(o['solutions'])
    R['random_checks']=dict(sorted(rnd.items()))
    # Mutation negatives: stale model, polarity mismatch, incomplete reach,
    # corrupted lower/upper bad result, and cyclic proof prerequisite.
    m=Models['rust-fixed-protocol-unknown'];c=Cs['rust-fixed-protocol-unknown'];neg=0
    t=copy.deepcopy(c);t['hi']['layers'].pop();neg+=must_fail(lambda:check(m,t))
    t=copy.deepcopy(c);t['lo']['candidate_bad']=0;neg+=must_fail(lambda:check(m,t))
    t=copy.deepcopy(m);t['scope']['guard']='changed';neg+=must_fail(lambda:check(t,c))
    t=copy.deepcopy(m);i=next(iter(t['edges']['lo']));del t['edges']['hi'][i];neg+=must_fail(lambda:solve(t))
    m,P=greedy_case();P['P']['requires']=['Q'];P['Q']['requires']=['P'];neg+=must_fail(lambda:packs(m,P))
    R['negative_checks']=neg
    R['total_independent_world_polarities']=raw_total['world_polarities']+rnd['world_polarities']
    R['total_independent_subset_checks']=plans_total
    R['qualification_status']='proposed conditionals only; no package evidence acquired, source correction installed, application probe executed or mean success probability claimed'
    return plain(R),plain(Cs)
if __name__=='__main__':
    r,c=main();root=Path(sys.argv[-1]) if len(sys.argv)>1 else Path('.')
    for name,o in [('results.json',r),('certificates.json',c)]:
        b=(json.dumps(o,sort_keys=True,indent=2)+'\n').encode()
        if '--verify' in sys.argv:need((root/name).read_bytes()==b,'byte replay '+name)
        else:(root/name).write_bytes(b)
    print(json.dumps({'cases':len(r['cases']),'random':r['random_checks'],'world_polarities':r['total_independent_world_polarities'],'subsets':r['total_independent_subset_checks'],'negative':r['negative_checks']},sort_keys=True))
