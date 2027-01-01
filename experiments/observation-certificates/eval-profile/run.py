#!/usr/bin/env python3
import copy,random
from pathlib import Path
from argparse import ArgumentParser
import json,itertools
import logic
import profile as ep
import cases as cs
import design as ds
import design_cases as dc
import horizon as hz
from logic import need,digest,atom

def direct_concrete(C):
    # Prior independently accepted may/must exact checker, identity partition.
    dc.prior();import refinement as mm
    m=copy.deepcopy(C);m['edges']={k:{s:sorted({t for _,t in es}) for s,es in D.items()} for k,D in C['edges'].items()}
    p={s:s for s in m['states']};r=mm.solve(m,p);mm.verify(m,p,r)
    return {k:r[k]['status'] for k in ('safety','progress')}

def one_probe_examples(models,certs):
    out={}
    for k in ['paint','storybook','rust','wave']:
        m=models[k];c=certs[k];r=c['one_step_antichain_frontier']
        opts=[]
        for v in r:
            p=next(q for q in m['probes'] if q['id']==v['representative_probe'])
            opts.append({'probe':p['id'],'input':p['input'],'cost':v['cost'],'guaranteed_resolved':v['guaranteed_resolved'],
                         'worst_unresolved_sets':v['worst_unresolved_sets'],'strict_progress_any_label':v['strict_progress_any_label']})
        out[k]={'nondominated_first_options':opts,
                'budget1_guaranteed_frontier':c['guaranteed_set_frontiers']['1'],
                'budget2_guaranteed_frontier':c['guaranteed_set_frontiers']['2'],
                'complete_profile_worst_cost':c['full_resolution_cost'],'initial_qualified_candidate_profile':ep.snapshot(m,set(m['worlds']))}
    # Prior best single probe under global yes/no contract discrimination in
    # Wave was lower endpoints simultaneously. Baseline reply rules out three
    # narrowing variants but leaves each separate endpoint still undecided
    # (its expansion is still possible). This is a controlled model response.
    m=models['wave'];p=next(p for p in m['probes'] if p['id']=='cutcell-093');v=p['responses']['base'][0]
    K=[h for h in m['worlds'] if v in p['responses'][h]]
    ambiguous=[o['id'] for o in m['obligations'] if len({m['truth'][h][o['id']] for h in K})>1]
    need(len(K)==10 and len(ambiguous)==6,'Wave binary vs obligation result')
    out['wave_previous_best_binary_probe']={'id':p['id'],'input':p['input'],'controlled_baseline_reply':v,'candidate_worlds_before':13,'after':len(K),
                                           'unresolved_obligations_after':ambiguous,'note':'eliminated candidates without resolving named endpoint guarantee',
                                           'evidence_update_replay':ep.update(m,set(m['worlds']),p['id'],v,True)}
    return out

def antichain_exhaustion():
    # Exhaustive proof check: for all antichains on three unknown labels,
    # set-cover dominance iff every principal monotone loss has no worse worst.
    U=range(8);As={ep.normalize_masks(q) for q in logic.powerset(U) if q};n=0
    for A,B in itertools.product(As,repeat=2):
        v=all(max(int(t&a==t) for a in A)<=max(int(t&b==t) for b in B) for t in U)
        need(v==ep.at_least(A,B),'adverse antichain order')
        n+=1
    return n

def independent_strategy_enumeration(m,b):
    # Tiny oracle enumerating strategies (not Bellman optimality/substitution)
    # allows self-return probes and arbitrary choices. Compare all reached
    # adverse information profiles after explicit cost budget.
    H=frozenset(m['worlds']);O=[o['id'] for o in m['obligations']]
    def un(K):return sum(1<<i for i,o in enumerate(O) if len({m['truth'][h][o] for h in K})>1)
    def plans(K,cap):
        out=[{un(K)}]
        for p in m['probes']:
            if p['cost']>cap:continue
            parts={}
            for h in K:
                for v in p['responses'][h]:parts.setdefault(atom(v),set()).add(h)
            for children in itertools.product(*(plans(frozenset(s),cap-p['cost']) for s in parts.values())):
                out.append(set().union(*children))
        return out
    return ep.antichains(ep.normalize_masks(a) for a in plans(H,b))

def random_profiles():
    rng=random.Random(170107);count=0
    for _ in range(72):
        H=[str(i) for i in range(rng.randrange(2,5))];O=['A','B','C']
        m={'scope':{'case':'random finite profile'},'worlds':H,'obligations':[{'id':o} for o in O],
           'truth':{h:{o:bool(rng.randrange(2)) for o in O} for h in H},'probes':[]}
        for j in range(3):
            resp={}
            for h in H:
                v=[a for a in ('yes','no','unknown') if rng.randrange(2)]
                resp[h]=v or ['unknown']
            m['probes'].append({'id':str(j),'cost':1,'responses':resp})
        c=ep.solve(m);ep.independent(m,c)
        for b in [0,1,2]:
            want=independent_strategy_enumeration(m,b)
            raw=c['budget_adverse_profile_frontiers'][str(b)]['nondominated_adverse_profiles']
            got=tuple(sorted(tuple(sorted(sum(1<<O.index(o) for o in s) for s in A)) for A in raw))
            need(got==want,'whole strategy profile oracle disagreement')
        count+=1
    return {'random_world_families':count,'complete_tiny_strategy_budget_checks':count*3}

def random_bridge_oracles():
    rng=random.Random(99123);count=0;pos={'safety':0,'progress':0}
    D=dc.coarse_redo()
    for t in range(90):
        S=[str(i) for i in range(4)]
        def choose():return [s for s in S if rng.randrange(3)==0]
        I=choose() or [S[0]];G=choose();Bad=choose();Div=choose()
        C={'scope':{'case':'explicit random design bridge'},'states':{s:{} for s in S},
           'initial':{'lo':I,'hi':I},'goal':{'lo':G,'hi':G},'bad':{'lo':Bad,'hi':Bad},'diverge':{'lo':Div,'hi':Div},'edges':{'lo':{},'hi':{}}}
        A={s:str(rng.randrange(4)) for s in S};r={s:rng.randrange(3) for s in S}
        for s in S:
            z=[[rng.choice(['step','internal']),v] for v in choose()]
            C['edges']['lo'][s]=z;C['edges']['hi'][s]=z.copy()
        l={j for v in C['edges']['hi'].values() for j,_ in v};B={'alpha':A,'tau_rank':r,'effects':{v:('advance' if v=='step' else 'tau') for v in l}}
        # Some cases are guaranteed to exercise actual positive transfer.
        if t%4==0:
            A={s:s for s in S};B['alpha']=A;B['effects']={'step':'advance'}
            I=['3'];G=['0'];C['initial']={'lo':I,'hi':I};C['goal']={'lo':G,'hi':G};C['bad']={'lo':[],'hi':[]};C['diverge']={'lo':[],'hi':[]}
            E={s:([['step',str(int(s)-1)]] if s!='0' else []) for s in S};C['edges']={'lo':E,'hi':E}
        z=ds.bridge(D,C,B);ds.verify(D,C,B,z);w=direct_concrete(C)
        for k,v in [('coarse_safety_transfer','safety'),('strong_progress_transfer','progress')]:
            if z['status'][k]=='PROVED':need(w[v]=='PROVED','false design transfer');pos[v]+=1
        count+=1
    return {'trials':count,'positive_results_crosschecked':pos}

def horizon_random():
    import collections
    rng=random.Random(81032);count=0
    for _ in range(120):
        S=[str(i) for i in range(rng.randrange(1,6))]
        def v():return set(x for x in S if rng.randrange(2))
        I=v();B=v();E={s:v() for s in S}
        m={'scope':{'case':'random finite partial horizon'},'states':{s:{} for s in S},
           'initial':{'lo':sorted(I&v()),'hi':sorted(I|v())},'bad':{'lo':sorted(B&v()),'hi':sorted(B|v())},
           'edges':{'lo':{s:sorted(E[s]&v()) for s in S},'hi':{s:sorted(E[s]|v()) for s in S}}}
        r=hz.solve(m);hz.verify(m,r)
        K=set(I);d=None
        # Independent exact unrolling for at most |S|-1 edges; any shortest
        # real bad prefix can be made simple.
        for n in range(len(S)):
            if K&B:d=n;break
            K={t for s in K for t in E[s]}
        a=r['shortest_possible_upper_bad'];b=r['shortest_witnessed_lower_bad']
        val=lambda x:10**6 if x is None else x
        need(val(a)<=val(d)<=val(b),'false horizon interval');count+=1
    return count

def negative(m,c,dd,cp,hm,hh):
    out={}
    def reject(name,fn):
        try:fn()
        except(ValueError,KeyError,TypeError):out[name]='rejected'
        else:raise AssertionError('unsound acceptance '+name)
    x=m['paint'];r=copy.deepcopy(c['paint']);r['target_costs'][-1]['worst_cost']=1;reject('forged_target_set_budget',lambda:ep.independent(x,r))
    r=copy.deepcopy(c['paint']);r['one_step_antichain_frontier'].pop();reject('incomparable_first_option_omitted',lambda:ep.independent(x,r))
    r=copy.deepcopy(c['paint']);r['one_step_antichain_frontier'][0]['guaranteed_resolved']=[];reject('wrong_guaranteed_identity',lambda:ep.independent(x,r))
    x=m['wave'];r=copy.deepcopy(c['wave']);r['guaranteed_set_frontiers']['1']['maximal_guaranteed_resolved_sets']=[['attack:lo']];reject('binary_gain_promoted_to_endpoint_verdict',lambda:ep.independent(x,r))
    x=copy.deepcopy(m['paint']);x['truth']['base']['B0']=False;reject('changed_requirement_truth_stale_profile',lambda:ep.independent(x,c['paint']))
    x=m['rust'];r=copy.deepcopy(c['rust']);r['full_resolution_tree']['on'].pop(next(iter(r['full_resolution_tree']['on'])));reject('omitted_measurement_response',lambda:ep.independent(x,r))
    D,C,B=dd['redo-design-refined-bookkeeping'];r=copy.deepcopy(cp['redo-design-refined-bookkeeping']);r['macrostep_upper_bound']=2;reject('forged_refinement_progress_bound',lambda:ds.verify(D,C,B,r))
    D,C,B=dd['redo-design-possible-infinite-stutter'];r=copy.deepcopy(cp['redo-design-possible-infinite-stutter']);r['status']['strong_progress_transfer']='PROVED'
    reject('forward_simulation_alone_not_progress',lambda:ds.verify(D,C,B,r))
    D,C,B=dd['redo-design-stronger-success-requirement'];r=copy.deepcopy(cp['redo-design-stronger-success-requirement']);r['status']['strong_progress_transfer']='PROVED'
    reject('physical_goal_not_success',lambda:ds.verify(D,C,B,r))
    D,C,B=dd['paint-phase-design-stale-more-demanding-property'];r=copy.deepcopy(cp['paint-phase-design-stale-more-demanding-property']);r['status']['coarse_safety_transfer']='PROVED'
    reject('coarse_phase_not_fine_safety',lambda:ds.verify(D,C,B,r))
    D,C,B=dd['redo-design-missing-effect-map'];r=copy.deepcopy(cp['redo-design-missing-effect-map']);r['status']['behavior_conformance']='PROVED'
    reject('opaque_effect_not_silent',lambda:ds.verify(D,C,B,r))
    h=copy.deepcopy(hh['prefix-20']);h['certified_all_sequences_safe_through_depth']=100;reject('sample_or_short_horizon_not_100_step_cover',lambda:hz.verify(hm['prefix-20'],h))
    h=copy.deepcopy(hh['prefix-100']);h['upper_distance_certificate'].pop('bad');reject('omitted_possible_bad_tail',lambda:hz.verify(hm['prefix-100'],h))
    h=copy.deepcopy(hh['prefix-20']);h['shortest_witnessed_lower_bad']=21;h['lower_witness_path']=h['upper_candidate_path'];reject('upper_possible_path_not_real_lower',lambda:hz.verify(hm['prefix-20'],h))
    x=m['wave'];K=set(x['worlds']);p=x['probes'][0]['id']
    u=ep.update(x,K,p,'uncalibrated-response',False)
    need(u['state']=='UNQUALIFIED_OBSERVATION_NO_UPDATE' and set(u['remaining_worlds'])==K,'unqualified sample promoted')
    u=ep.update(x,K,p,'not-in-family-reply',True)
    need(u['state']=='CANDIDATE_FAMILY_OR_EFFECT_QUALIFICATION_FAILED','empty candidate set promoted')
    out['unqualified_or_inconsistent_observation_never_vacuously_proves']=True
    # One-step equal unresolved profile does not mean future plans equivalent.
    x=m['parity-memory'];r=ep.solve(x);need(r['full_resolution_cost']==2,'parity + A')
    y=copy.deepcopy(x);y['probes']=[p for p in y['probes'] if p['id']!='parity'];q=ep.solve(y)
    need(q['full_resolution_cost'] is None,'constant+A somehow resolves B')
    out['equal_one_step_unknown_status_different_future_information']=True
    return out

def produce():
    M=cs.source_profiles();M.update(cs.contrived());C={};R={}
    for k,m in M.items():
        c=ep.solve(m);v=ep.independent(m,c);C[k]=c
        R[k]={'scope':m['scope'],'worlds':len(m['worlds']),'obligations':[o['id'] for o in m['obligations']],
              'initial_unknown':c['initial_unknown'],'full_resolution_cost':c['full_resolution_cost'],
              'one_step_frontier_count':len(c['one_step_antichain_frontier']),
              'budget_adverse_frontier_counts':{b:len(r.get('nondominated_adverse_profiles',[])) for b,r in c['budget_adverse_profile_frontiers'].items()},
              'target_set_budget_frontiers':c['guaranteed_set_frontiers'],'independent_checker':v,'certificate_digest':digest(c)}
    dd=dc.cases();designcert={};designr={}
    for k,(D,x,B) in dd.items():
        z=ds.bridge(D,x,B);ds.verify(D,x,B,z);v=direct_concrete(x)
        for a,b in [('coarse_safety_transfer','safety'),('strong_progress_transfer','progress')]:need(z['status'][a]!='PROVED' or v[b]=='PROVED','transfer compared with exact model oracle')
        designcert[k]=z;designr[k]={'status':z['status'],'bound':z['macrostep_upper_bound'],'design_digest':z['design']['design_digest'],
              'profile_gaps':z['unknown_or_failed_obligation_counts'],'first_gaps':z['first_failed_or_unknown'],
              'direct_concrete_evaluation':v,'lower_nonconformance':z['actual_lower_nonconformance_witnesses'],'certificate_digest':digest(z)}
    hm=hz.controls();hm.update(hz.paint_horizons());hc={};hr={}
    for k,x in hm.items():
        h=hz.solve(x);hz.verify(x,h);hc[k]=h
        hr[k]={'scope':x['scope'],'safe_horizon':h['certified_all_sequences_safe_through_depth'],'first_witnessed_bad':h['shortest_witnessed_lower_bad'],'unknown_horizons':h['unknown_horizons'],'states':len(x['states']),'certificate_digest':digest(h)}
    need(designr['redo-design-source']['design_digest']==designr['redo-design-refined-bookkeeping']['design_digest'] and designr['redo-design-refined-bookkeeping']['bound']==6,'design reuse')
    need(hr['prefix-100']['safe_horizon']==100 and hr['prefix-100']['unknown_horizons']==[101,'unbounded'],'scope horizon')
    need(C['wave']['full_resolution_cost']==8 and len(C['wave']['guaranteed_set_frontiers']['2']['maximal_guaranteed_resolved_sets'])==6,'profile budget')
    return M,dd,hm,{'profiles':C,'design_bridges':designcert,'horizons':hc},{'schema':'sbs-evaluation-profile-v1',
              'profiles':R,'design_bridges':designr,'horizons':hr,'targeted_examples':one_probe_examples(M,C),'factor_evaluability':cs.certified_factor_profiles(),
              'logic_exhaustive':logic.exhaustive(),'logic_controls':logic.controls(),'granularity_controls':logic.granularity_controls(),
              'antichain_order_exhaustive':antichain_exhaustion(),'independent_strategy_oracle':random_profiles(),
              'random_exact_design_transfer_oracle':random_bridge_oracles(),'random_exact_horizon_oracle':horizon_random(),
              'negative_controls':negative(M,C,dd,designcert,hm,hc),'scope':'finite declared candidate worlds and source-conditioned protocol bridges only; no black-box empirical assurance or universal score'}

def main():
    p=ArgumentParser();g=p.add_mutually_exclusive_group(required=True);g.add_argument('--verify',type=Path);g.add_argument('--emit',type=Path);a=p.parse_args()
    M,D,H,C,R=produce();where=a.emit or a.verify
    if a.verify:
        old=json.loads((where/'certificates.json').read_text());need(set(old['profiles'])==set(M) and set(old['design_bridges'])==set(D) and set(old['horizons'])==set(H),'scope list drift')
        for k,c in old['profiles'].items():ep.independent(M[k],c)
        for k,c in old['design_bridges'].items():ds.verify(*D[k],c)
        for k,c in old['horizons'].items():hz.verify(H[k],c)
    for f,x in [('certificates.json',C),('results.json',R)]:
        b=(json.dumps(x,sort_keys=True,separators=(',',':'))+'\n').encode()
        if a.emit:(where/f).write_bytes(b)
        else:need((where/f).read_bytes()==b,'replay bytes differ '+f)
    print(f"{len(M)} profile families, {len(D)} design bridges, {len(H)} horizon cases; 72 strategy, 90 concrete-design, 120 horizon oracles; "+('saved' if a.emit else 'checked plans/certificates + replay bytes'))
if __name__=='__main__':main()
