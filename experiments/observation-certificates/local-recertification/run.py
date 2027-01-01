from cases18 import *
import json,sys
def plain(x):return json.loads(json.dumps(x,sort_keys=True))
def must_fail(f):
    try:f()
    except (ValueError,AssertionError):return 1
    raise AssertionError('tampering accepted')
def main():
    R={'predecessor_manifest_sha256':PIN,'method':'least dirty predecessor closure, fixed outside kernel/goal summaries, exact dirty greatest fixed point and event-driven horizon rank',
       'cases':{},'transfer':{},'counterexamples':{}}
    Cs={};M={};rnd=collections.Counter()
    def compare(k,a,b,record=True,brute=False):
        c=S.solve(a);d=S.solve(b);I=impact(a,b);z=local_kernel(a,b,c,I);verify_local(a,b,c,z)
        need(z['winning']==d['winning'] and z['allow']==d['allow'],'cold full kernel mismatch')
        p=contrast(a,b,c,d);A=set(I['dirty_new']);C=set(I['retained_outside'])
        changed=set(p['newly_winning'])|set(p['no_longer_winning'])|set(p['permission_changes_on_common_retained'])
        need(changed&set(b['states'])<=A,'changed outside closure')
        if brute:
            q=S.exhaustive(b,d);rnd.update(q)
        else:q=None
        o={'source_before':a['scope'],'source_after':b['scope'],'model_before':digest(a),'model_after':digest(b),
           'state_counts':[len(a['states']),len(b['states'])],'upper_edge_counts':[len(a['edges']['hi']),len(b['edges']['hi'])],
           'impact':I,'local_stats':z['stats'],'cold_structural_stats':full_cost(b,d),'before_winning':len(c['winning']),'after_winning':len(d['winning']),
           'exact_readout_delta':p,'reused_outside_state_count':len(C),'changed_readout_states':sorted(changed),'independent_exhaustive':q}
        if not a['goals'] and not b['goals']:
            oldr=rank_event(a);oa,work0=synchronous_rank(a);need(oldr['ranks']==oa,'old rank oracle')
            lr=local_rank(a,b,oldr,I);v,work=synchronous_rank(b);need(lr['ranks']==v,'new rank oracle')
            need({s for s,r in v.items() if r is None}==set(d['winning']),'rank/winning mismatch')
            delta={s:{'old':oa[s] if s in oa else 'ABSENT','new':r} for s,r in v.items() if s not in oa or oa[s]!=r}
            need(set(delta)<=A,'rank changed outside closure')
            def initial(m,r):return {s:r[s] for s in m['initial']['hi']}
            o['rank']={'old_initial':initial(a,oa),'new_initial':initial(b,v),'exact_rank_delta':delta,
                'local_rank_stats':lr['stats'],'local_computed_states':lr['computed_states'],'cold_rank_recurrence_stats':work,
                'old_cold_rank_stats':work0,'dirty_reasons':lr['dirty_finite_reasons']}
            if record:Cs[k+'-rank']={'old_rank':oldr,'local_rank':lr}
        if record:
            Cs[k]={'old':c,'local':z,'cold_model_binding':d['model']};R['cases'][k]=o;M[k]=(a,b,c,d)
        return o
    for k,fn in [('paint-cancel-lower-lost',paint_cancel_loss),('paint-apply-ownership-changed',paint_ownership),
                 ('storybook-earlier-unknown',story_early),('storybook-exclude-writer-if-qualified',story_exclude_writer),
                 ('rust-controlled-protective-recheck',rust_protection),('rust-remove-clear-feature',rust_remove_clear),
                 ('rust-remove-required-clear',lambda:rust_remove_clear(True)),('scope-narrowed-root',scope_root),('state-added-new-upper-failure',node_edit)]:
        a,b=fn();compare(k,a,b,True,k.startswith('paint') or k.startswith('state-added'))
    o=R['cases']['paint-cancel-lower-lost'];need(o['before_winning']==5 and o['after_winning']==2 and len(o['impact']['dirty_new'])==3 and not o['exact_readout_delta']['upper_added'] and not o['exact_readout_delta']['upper_removed'],'cancel lower degradation')
    a,b,c,d=M['paint-cancel-lower-lost'];compare('paint-cancel-requalified-if-proved',b,a,True,True)
    o=R['cases']['storybook-earlier-unknown'];need(o['before_winning']==o['after_winning']==3 and o['rank']['old_initial']=={'0:0':21} and o['rank']['new_initial']=={'0:0':13} and len(o['rank']['exact_rank_delta'])==39,'quantitative regression without W change')
    a,b,_,_=M['storybook-earlier-unknown'];compare('storybook-restore-original-frame-if-qualified',b,a)
    o=R['cases']['storybook-exclude-writer-if-qualified'];need(o['rank']['new_initial']=={'0:0':None} and o['exact_readout_delta']['sufficient_protective_direction'],'conditional protective environment')
    o=R['cases']['rust-controlled-protective-recheck'];need(o['exact_readout_delta']['sufficient_protective_direction'] and o['before_winning']==16 and o['after_winning']==48 and o['rank']['old_initial']=={'111100':4} and o['rank']['new_initial']=={'111100':None},'controlled guard protection')
    o=R['cases']['rust-remove-clear-feature'];need(o['exact_readout_delta']['sufficient_protective_direction'] and o['before_winning']==o['after_winning'] and not o['rank']['exact_rank_delta'] and o['exact_readout_delta']['permission_changes_on_common_retained'],'protection vs opportunity')
    a,b,c,d=M['rust-remove-clear-feature'];I=set(a['initial']['hi']);A=S.reachable(a,I,c['allow'],'lo');B=S.reachable(b,I,d['allow'],'lo')
    need(any(s[1]=='0' for s in A) and not any(s[1]=='0' for s in B),'feature lower target loss')
    R['counterexamples']['safety-not-feature-preservation']={'old_A_inactive_choice':True,'new':False,'both_indefinitely_safe':True,
       'with_required_clear_new_rank':R['cases']['rust-remove-required-clear']['rank']['new_initial'],'meaning':'protective upper contraction preserves safety, removes legal lower behavior; choice obligation must be evaluated separately'}
    need(not R['cases']['scope-narrowed-root']['impact']['dirty_new'] and R['cases']['scope-narrowed-root']['exact_readout_delta']['removed_scope_roots'],'scope only')
    # Larger independent, disjoint qualified query instances, one local
    # earlier upper-only writer. No Cartesian product or app-wide claim.
    a,b=story_early();A=tagged(a,12);B=tagged(a,12,{5:b});o=compare('tagged-12-storybook-queries',A,B)
    need(len(o['impact']['dirty_new'])==39 and o['state_counts']==[804,804] and len(o['rank']['exact_rank_delta'])==39,'instance locality')
    a,b=chain(50);o=compare('controlled-global-predecessor-cascade',a,b)
    need(len(o['impact']['dirty_new'])==50 and o['rank']['new_initial']=={'0':49},'backward impact worst case')
    R['counterexamples']['local-change-global-effect']={'only_changed_state':o['impact']['changed_local_signatures'],'dirty_count':len(o['impact']['dirty_new']),
       'initial_rank':o['rank']['new_initial'],'meaning':'marking only changed state or forward descendants would miss every predecessor; reverse closure can be whole relation'}
    # Quantitative simulation across version state refinements (one event
    # corresponds to one old event). Independently compute true new ranks.
    m=F.rust();alpha={s:s[1] for s in m['states']};q=S.quotient(m,alpha);r0=rank_event(q);r1=rank_event(m)
    t=transfer_rank(q,m,alpha,r0['ranks'],r1['ranks'])
    t['stronger_new_states']=sorted(s for s,t0 in alpha.items() if r0['ranks'][t0] is not None and r1['ranks'][s] is None)
    need(t['stronger_new_states'],'coarse old bound can be weaker')
    R['transfer']['rust-coarse-to-full']=t
    m=F.story(True);q,alpha=refined(m);r0=rank_event(m);r1=rank_event(q);t=transfer_rank(m,q,alpha,r0['ranks'],r1['ranks'])
    need(all(r1['ranks'][s]==r0['ranks'][v] for s,v in alpha.items()),'exact split horizons')
    t['all_equal']=True;R['transfer']['storybook-inert-bit-refinement']=t
    # Upper relation simulation alone does not preserve choice lower evidence.
    a,b=lower_remove();x=rank_event(a);y=rank_event(b)
    neg=must_fail(lambda:transfer_rank(a,b,{s:s for s in b['states']},x['ranks'],y['ranks']))
    need(x['ranks']['b'] is None and y['ranks']['b']==1,'missing uniform lower evidence')
    R['counterexamples']['upper-simulation-not-choice-transfer']={'upper_equal':a['edges']['hi']==b['edges']['hi'],'before':x['ranks']['b'],'after':y['ranks']['b']}
    a,b=macro();x=rank_event(a);y=rank_event(b);neg+=must_fail(lambda:transfer_rank(a,b,{s:s for s in b['states']},x['ranks'],y['ranks']))
    need(x['ranks']['0']==2 and y['ranks']['0']==1,'macro horizon')
    R['counterexamples']['macro-unit-change']={'old_first_lost_horizon':2,'new':1,'old_max_safe':1,'new_max_safe':0,
        'reason':'one new macro spans two old events; one-step transport does not apply. Old H=1 only gives floor(1/2)=0 under separately checked expansion/contract.'}
    # Random source-like edits, exhaustive new policy domain for tiny models.
    for i in range(64):
        a,b=random_edit(i+808);o=compare('random',a,b,False,True);rnd['versions']+=1
        rnd['dirty_states']+=len(o['impact']['dirty_new']);rnd['outside_states']+=o['reused_outside_state_count']
        if 'rank' in o:rnd['rank_pairs']+=1;rnd['rank_changes']+=len(o['rank']['exact_rank_delta'])
    R['random_oracle']=dict(sorted(rnd.items()))
    # Reject changed model, missing cone, forged rank, fabricated local
    # permission and a source-certificate boundary mismatch.
    a,b,c,d=M['paint-apply-ownership-changed'];z=Cs['paint-apply-ownership-changed']['local']
    t=copy.deepcopy(z);t['impact']['dirty_new'].pop();neg+=must_fail(lambda:verify_local(a,b,c,t))
    t=copy.deepcopy(z);t['allow']['idle']=['capture'];neg+=must_fail(lambda:verify_local(a,b,c,t))
    t=copy.deepcopy(b);t['scope']['unexpected']='different';neg+=must_fail(lambda:verify_local(a,t,c,z))
    t=copy.deepcopy(Cs['paint-apply-ownership-changed-rank']['local_rank']['ranks']);t['idle']=None;neg+=must_fail(lambda:verify_rank(b,t))
    t=copy.deepcopy(Cs['paint-apply-ownership-changed-rank']['local_rank']);t['dirty_finite_reasons']['idle']={'kind':'upper-bad'}
    neg+=must_fail(lambda:verify_reasons(b,t['ranks'],t['dirty_finite_reasons'],set(z['impact']['dirty_new'])))
    R['negative_checks']=neg;R['scope']='mathematical semantic delta check conditional on independently qualified old/new source relations and action interfaces; no app/source patch applied'
    return plain(R),plain(Cs)
if __name__=='__main__':
    r,c=main();root=Path(sys.argv[-1]) if len(sys.argv)>1 else Path('.')
    for name,o in [('results.json',r),('certificates.json',c)]:
        b=(json.dumps(o,sort_keys=True,indent=2)+'\n').encode()
        if '--verify' in sys.argv:need((root/name).read_bytes()==b,'byte replay '+name)
        else:(root/name).write_bytes(b)
    print(json.dumps({'cases':len(r['cases']),'random':r['random_oracle'],'negative':r['negative_checks'],'transfers':len(r['transfer'])},sort_keys=True))
