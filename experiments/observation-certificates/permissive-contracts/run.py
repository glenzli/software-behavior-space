from cases17 import *
import json,sys
def plain(x):return json.loads(json.dumps(x,sort_keys=True))
def must_fail(f):
    try:f()
    except (ValueError,AssertionError):return 1
    raise AssertionError('tampering accepted')
def main():
    R={'predecessor_manifest_sha256':PIN,'method':'maximal permissive action supervisor under declared controllability; upper safety and qualified lower obligations','cases':{},'counterexamples':{},'abstraction':{}}
    Cs={};M={};counts=collections.Counter()
    def case(k,m,brute=False):
        c=solve(m);verify(m,c);Cs[k]=c;M[k]=m;X=set(c['winning']);G,V=compile_model(m)
        I=set(m['initial']['hi']);A=I&X;P=c['allow'];reached=reachable(m,A,P);need(reached<=X,'action gate reach escaped winning')
        R['cases'][k]={'scope':m['scope'],'model_binding':digest(m),'states':len(m['states']),'edges':{r:len(m['edges'][r]) for r in ('lo','hi')},
           'controllable':m['ctl'],'uncontrollable':m['env'],'groups':m['groups'],'goals':m['goals'],'initial':m['initial'],
           'winning':c['winning'],'allowed':P,'excluded_initial':c['excluded_upper_initial'],'admitted_lower_initial':c['admitted_lower_initial'],
           'reachable_from_retained_initial':sorted(reached),'stats':c['stats'],
           'disabled_control_pairs_in_fixed_winning_region':sum(1 for s in X for a in m['ctl'] if G['hi'].get((s,a)) and a not in P[s])}
        if brute:
            n=exhaustive(m,c);counts.update(n);R['cases'][k]['independent_exhaustive']=n
        return c
    for k,m in [
       ('paint-proposed-apply-gate',paint()),('paint-no-interception',paint('no-intercept')),
       ('paint-must-capture-without-interception',paint('no-intercept',True)),
       ('paint-apply-gate-required-completion',paint('intercept',True,True)),
       ('paint-proposed-safe-cancel',paint('intercept',True,True,True)),
       ('paint-strict-permit-with-apply-gate',paint('intercept',True,False,False,True))]:
        case(k,m,True)
    c=Cs['paint-proposed-apply-gate'];need(c['allow']['idle']==['capture'] and c['allow']['captured']==['apply'] and c['allow']['edited-stale']==[],'proposed action gate')
    need(Cs['paint-no-interception']['allow']['idle']==[] and Cs['paint-must-capture-without-interception']['excluded_upper_initial']==['idle'],'enforceability')
    need(Cs['paint-apply-gate-required-completion']['excluded_upper_initial']==['idle'] and not Cs['paint-proposed-safe-cancel']['excluded_upper_initial'],'lower completion vs safe deadlock')
    need(Cs['paint-strict-permit-with-apply-gate']['excluded_upper_initial']==['idle'],'stronger demand')
    R['counterexamples']['paint-control-boundary']={'meaning':'same historical concrete bad path; ability to intercept application is a new semantic mechanism, not automatically available because verifier sees separate edges. Without it, necessary capture action cannot be safely offered.'}
    m=rust();c=case('rust-max-permissive',m);X=set(c['winning']);P=c['allow'];I=set(m['initial']['hi']);s=next(iter(I));G,V=compile_model(m)
    need(len(X)==12 and c['allow'][s]==['A-clear','B-clear'],'Rust source controlled kernel')
    # Mechanically verify a compact Boolean guard expression on all retained
    # concrete states. Both activities must be represented, not full fields.
    for x in X:
        expect=sorted([a for a,ok in [('A-clear',x[3]=='1'),('B-clear',x[1]=='1')] if ok])
        need(P[x]==expect,'guard synthesis formula')
    S=static(m);need(S==[['A-clear'],['B-clear']],'static incomparable maxima')
    R['cases']['rust-max-permissive']['executable_guard']='permit A-clear iff B active; permit B-clear iff A active; true requests uncontrollable'
    R['cases']['rust-max-permissive']['static_maxima']=S
    N=100;D=word_counts(m,I,P,N);need(all(v==2*3**n-2**n for n,v in enumerate(D)),'analytic safe word count')
    stat=[]
    goals={'A-inactive':{x for x in m['states'] if x[1]=='0'},'B-inactive':{x for x in m['states'] if x[3]=='0'}}
    reach=reachable(m,I,P,'lo');need(all(reach&T for T in goals.values()),'initial separate lower choices')
    for A in S:
        SP={x:A for x in m['states']};W=word_counts(m,I,SP,N);need(all(v==3**n for n,v in enumerate(W)),'analytic static word count')
        Z=reachable(m,I,SP,'lo')
        stat.append({'enabled_labels':A,'words_N20':W[20],'words_N100':W[100],'initial_lower_choice_obligations':{k:bool(T&Z) for k,T in goals.items()}})
    R['cases']['rust-max-permissive']['admitted_words']={'dynamic_N20':D[20],'dynamic_N100':D[100],'static':stat,
        'dynamic_initial_lower_choice_obligations':{k:bool(T&reach) for k,T in goals.items()},'semantics':'deterministic admitted event words at exact length N; count not traffic probability'}
    z=copy.deepcopy(m);z['goals']={k:sorted(T) for k,T in goals.items()};q=case('rust-excessive-every-state-both-choice',z)
    need(q['excluded_upper_initial']==list(I),'irreversible choice cannot remain separately reachable from every state')
    R['counterexamples']['initial-vs-every-state-choice']={'initial_each_separately_reachable':True,'persistent_every_state_both_feasible':False,'reason':'after clearing one owner no source action restores its active flags; existence of both alternative initial choices not eventual ability to reach both from all retained states'}
    # Exact activity quotient and coarser safe-but-restrictive projection.
    for name,A in [('two-activity-bits',{s:s[1]+s[3] for s in m['states']}),('only-A-activity',{s:s[1] for s in m['states']})]:
        z=quotient(m,A);q=case('rust-quotient-'+name,z,True);W,L=lift_check(m,z,A,q)
        need(W<=X and all(L[s]<=set(P[s]) for s in W),'abstract safe policy outside exact')
        R['abstraction'][name]={'abstract_states':len(z['states']),'concrete_lift_states':len(W),'concrete_winning_states':len(X),
           'concrete_lift_controls':sum(map(len,L.values())),'full_controls':sum(map(len,P.values())),'same_maximum':W==X and all(L[s]==set(P[s]) for s in W),
           'initial_allowed':sorted(L[s]),'upper_simulation_and_direct_lower_check':True}
    need(R['abstraction']['two-activity-bits']['same_maximum'] and not R['abstraction']['only-A-activity']['same_maximum'],'precision-dependent permissiveness')
    # Belief memory: event labels and observation available; initial state
    # known. Constant observation alone is not enough if history forgotten.
    A={x:'all' for x in m['states']};z=belief(m,I,A);q=case('rust-history-belief',z)
    W=word_counts(z,z['initial']['hi'],q['allow'],N);need(W==D,'known initial + observed event history recovers exact policy language')
    R['abstraction']['history-belief']={'belief_states':len(z['states']),'winning_beliefs':len(q['winning']),'same_word_language_count_N0_to100':True,'initial_known':True,'all_action_labels_observed':True}
    IU={next(iter(G['lo'][s,a])) for a in m['ctl']}
    for name,obs in [('coarse',A),('refined',{x:x[1]+x[3] for x in m['states']})]:
        z=belief(m,IU,obs,[m['ctl']]);q=case('rust-uncertain-belief-'+name,z)
        R['abstraction']['uncertain-belief-'+name]={'initial_actual_candidates':sorted(IU),'belief_roots':z['initial']['hi'],
            'excluded':q['excluded_upper_initial'],'belief_states':len(z['states']),
            'required_group':'retain at least one selectable clear request; may be idempotent, not required active owner loss'}
    need(R['abstraction']['uncertain-belief-coarse']['excluded'] and not R['abstraction']['uncertain-belief-refined']['excluded'],'partial-observation uniform availability')
    # Carry the round-16 *qualified disjunction* through the supervisor.
    # No additional control seam: all actions uncontrollable.
    m,A=rust_persistent_protocol();c=case('rust-qualified-protocol-disjunction',m);need(not c['excluded_upper_initial'],'fixed qualified disjunction')
    z=belief(m,m['initial']['hi'],A);q=case('rust-qualified-hidden-mode-belief',z);need(not q['excluded_upper_initial'],'qualified hidden identity')
    u=quotient(m,A);v=case('rust-qualified-forgotten-mode-quotient',u);need(v['excluded_upper_initial']==['111100'],'erasing persistent qualification lost closure')
    R['abstraction']['persistent-qualification']={'exact_states':len(m['states']),'hidden_beliefs':len(z['states']),'forgotten_mode_states':len(u['states']),
        'fixed_disjunction_initial_safe':True,'mode_hidden_belief_initial_safe':True,'mode_erased_may_union_initial_excluded':True,
        'meaning':'no added controllable gate; retaining a qualified fixed latent implementation identity avoids fictitious intervention. If actual mode can change, new semantics needed.'}
    m=story();c=case('storybook-optional-delivery',m);X=reachable(m,m['initial']['hi'],c['allow'])
    depth=max(int(s.split(':')[0]) for s in X if s!='bad');need(depth==19,'long-term safe stopping boundary')
    R['cases']['storybook-optional-delivery']['maximum_reachable_known_calls']=depth
    m=story(True);c=case('storybook-required-delivery',m);f=finite(m,21)
    s=m['initial']['hi'][0];need(s in f['layers'][20] and s not in f['layers'][21] and s in c['excluded_upper_initial'],'finite/unbounded distinction')
    n=finite_oracle(m,21,f);counts['finite_policy_trials']+=n
    R['cases']['storybook-required-delivery']['finite_readout']={'safe_initial_horizons':[h for h,A in enumerate(f['layers']) if s in A],'H20_initial_allowed':f['allow_by_remaining_horizon'][20].get(s),
        'H21_initial_allowed':f['allow_by_remaining_horizon'][21].get(s),'independent_finite_policy_trials':n}
    Cs['storybook-required-delivery-finite']=f
    # Safe yet no guaranteed eventual progress; upper-only action to a
    # target does not discharge lower existential reach.
    for name,k in [('controlled-coaccess-known',True),('controlled-coaccess-upper-only',False)]:
        m=coaccess_control(k);c=case(name,m,True)
        if k:need(not c['excluded_upper_initial'] and 'go' in c['allow']['s'],'known coaccess')
        else:need(c['excluded_upper_initial']==['s'],'upper-only availability')
    R['counterexamples']['coaccess-not-liveness']={'known_lower_go_path':['go'],'infinite_admitted_env_wait':['wait','wait','…'],'coaccess':True,'guaranteed_eventual_goal':False}
    m=action_indivisible();c=case('controlled-indivisible-action',m,True);need(c['excluded_upper_initial']==['s'],'edge deletion incorrectly permitted')
    z=copy.deepcopy(m);del z['edges']['hi']['a-bad'];q=case('controlled-upper-contraction-only-if-qualified',z,True)
    need(not q['excluded_upper_initial'],'qualified upper contraction permits action')
    R['counterexamples']['edge-vs-action']={'old':'a includes lower-good and upper-bad outcomes; gate cannot choose outcomes','new':'upper contraction to eliminate bad outcome would require new true source evidence; deleting bad edge artificially is not an admissible supervisor action','old_initial_excluded':c['excluded_upper_initial'],'new_initial_excluded':q['excluded_upper_initial']}
    m=lower_availability();c=case('controlled-lower-availability',m,True);A={'a':'s','b':'s','t':'t'};z=quotient(m,A);q=case('controlled-uniform-lower-quotient',z,True)
    need('s' in q['excluded_upper_initial'],'existential lower is not common availability')
    bad=copy.deepcopy(z);i=next(k for k,e in bad['edges']['hi'].items() if e['from']=='s');bad['edges']['lo'][i]=bad['edges']['hi'][i];bad['available']['s']=['go']
    q=case('controlled-unsound-existential-lift',bad,True);need(not q['excluded_upper_initial'],'forged existential quotient')
    R['counterexamples']['existential-lower-lift']={'correct':'b lacks lower go, so common abstract go not qualified','forged':'existential lower from a treated as common; abstract appears feasible, concrete lift fails'}
    neg=must_fail(lambda:lift_check(m,bad,A,q))
    # Reachable belief width can be inherently exponential. Each successful
    # observed filter_i event rules out i; unavailable attempts not modeled.
    width=[]
    for n in range(1,8):
        S=[str(i) for i in range(n)];m=blank(S,['filter'+s for s in S],[],{'controlled':'observed successful filtering event; unavailable attempts excluded'})
        m['initial']['hi']=S
        for i in S:
            for j in S:
                if i!=j:add(m,i+':'+j,i,'filter'+j,i)
        z=belief(m,S,{s:'all' for s in S})
        need(len(z['states'])==2**n-1,'belief width')
        width.append({'concrete_states':n,'reachable_beliefs':len(z['states']),'upper_edges':len(z['edges']['hi'])})
    R['counterexamples']['exponential-belief-width']=width
    # Random exhaustive policy+region oracle and separate finite horizon
    # action subset oracle.
    rnd=collections.Counter()
    for seed in range(48):
        m=random_case(seed+1617);c=solve(m);verify(m,c);rnd.update(exhaustive(m,c));rnd['graphs']+=1
        z=copy.deepcopy(m);z['goals']={};f=finite(z,4);rnd['finite_policy_trials']+=finite_oracle(z,4,f)
    R['random_checks']=dict(sorted(rnd.items()))
    m=M['paint-proposed-apply-gate'];c=Cs['paint-proposed-apply-gate']
    t=copy.deepcopy(c);t['allow']['edited-stale']=['apply'];neg+=must_fail(lambda:verify(m,t))
    t=copy.deepcopy(c);t['layers'].pop();neg+=must_fail(lambda:verify(m,t))
    t=copy.deepcopy(m);t['ctl']=['capture'];t['env']=['apply','foreign'];neg+=must_fail(lambda:verify(t,c))
    t=copy.deepcopy(m);del t['edges']['hi']['foreign'];neg+=must_fail(lambda:solve(t))
    R['negative_checks']=neg;R['total_exhaustive_policy_region_trials']=counts['policies_and_regions']+rnd['policies_and_regions'];R['finite_action_subset_trials']=counts['finite_policy_trials']+rnd['finite_policy_trials']
    R['scope']='source-pinned finite slices; control seams and wrappers proposed as explicit implementability contracts; no application execution or source patch'
    return plain(R),plain(Cs)
if __name__=='__main__':
    r,c=main();root=Path(sys.argv[-1]) if len(sys.argv)>1 else Path('.')
    for name,o in [('results.json',r),('certificates.json',c)]:
        b=(json.dumps(o,sort_keys=True,indent=2)+'\n').encode()
        if '--verify' in sys.argv:need((root/name).read_bytes()==b,'byte replay '+name)
        else:(root/name).write_bytes(b)
    print(json.dumps({'cases':len(r['cases']),'random':r['random_checks'],'exhaustive_policy_region_trials':r['total_exhaustive_policy_region_trials'],'finite_action_subset_trials':r['finite_action_subset_trials'],'negative':r['negative_checks']},sort_keys=True))
