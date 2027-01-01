#!/usr/bin/env python3
from planner import *
from cases import *
from maintenance import experiments as maintenance_experiments
import copy,random
from argparse import ArgumentParser

B=(0,1,2,3,4,8)

def root_recommendation(m,r,short=False):
    T=r['budget_frontier']['1']['tree'] if short else r.get('tree')
    if T is None or 'probe' not in T:
        # A positive possible gain is not a guaranteed discriminator.
        return {'kind':'no guaranteed gain at one-unit budget' if short else 'no-guaranteed-plan','candidate_ranking_only':r.get('first_probe_ranking',[])[:1]}
    p=next(q for q in m['probes'] if q['id']==T['probe']);H={w['id']:w['goal'] for w in m['worlds']}
    out={}
    for h,v in p['responses'].items():
        for x in v:out.setdefault(atom(x),[]).append(h)
    pairs=lambda a:sum(H[i]!=H[j] for i in a for j in a if i<j)
    return {'kind':'first action minimizing one-unit worst residual' if short else 'first action of optimum finite-family plan','id':p['id'],'probe_kind':p['kind'],'cost':p['cost'],
            'input':p['input'],'evidence_contract':p['evidence_contract'],
            'initial_pairs':pairs(list(H)),'worst_residual_pairs':max(pairs(K) for K in out.values()),
            'responses':{v:{'remaining_worlds':sorted(K),'eliminated_worlds':sorted(set(H)-set(K)),'remaining_conflicting_pairs':pairs(K)} for v,K in sorted(out.items())}}

def wave_lower(m,r):
    # A mathematical lower bound on the *baseline reply branch* of any plan.
    # All controlled widened variants require out-of-original-range probes;
    # no probe can expose two single-axis expansions. Narrowed variants require
    # accepted baseline inputs and at most one endpoint per axis per probe.
    wide={h['id'] for h in m['worlds'] if h['id']!='base' and (h['id'].endswith('lo:-1') or h['id'].endswith('hi:+1'))}
    narrow={h['id'] for h in m['worlds'] if h['id']!='base'}-wide
    need(len(wide)==len(narrow)==6,'controlled endpoint family')
    wseen=set();nseen=set()
    for p in m['probes']:
        a=p['responses']['base'];d={h for h in wide|narrow if p['responses'][h]!=a}
        if a==[False]:
            need(d<=wide and len(d)<=1,'two widened single-axis alternatives exposed at same invalid point')
            wseen|=d
        else:
            need(a==[True] and d<=narrow and len({h.split(':')[0] for h in d})==len(d)<=3,'narrow endpoint grouping')
            nseen|=d
    need(wseen==wide and nseen==narrow and r['min_worst_cost']==8,'Wave lower proof')
    return {'baseline_branch_required_widening_points':6,'baseline_branch_required_narrowing_points':2,'minimum':8,
            'analytical_bound':'baseline-invalid points expose at most one single widened endpoint; baseline-valid points expose at most one narrowed endpoint on each of 3 axes; these test types are disjoint'}

def small_oracles():
    rng=random.Random(99118);cnt=0;statuses={}
    for _ in range(80):
        H=[world(str(i),bool(rng.randrange(2)),'controlled nondeterministic') for i in range(rng.randrange(2,7))]
        m=base('small-nondeterministic-fixture',{},H)
        for i in range(4):
            p=probe('p'+str(i),'effect-observation',rng.randrange(1,4),{},'declared finite response sets',{h['id']:0 for h in H})
            for h in H:
                R=[z for z in ['yes','no','unknown'] if rng.randrange(2)]
                p['responses'][h['id']]=R if R else ['unknown']
            m['probes'].append(p)
        r=analyze(m,(0,1,2,3));independent(m,r);cnt+=1;statuses[r['status']]=statuses.get(r['status'],0)+1
    return {'trials':cnt,'independently_checked_set_bellman':statuses}

def negative(ms,cs):
    ans={}
    def reject(name,fn):
        try:fn()
        except(ValueError,KeyError,TypeError):ans[name]='rejected'
        else:raise AssertionError('invalid plan admitted: '+name)
    x=ms['storybook'];p=cs['storybook'];z=copy.deepcopy(p);z['tree']['on'].pop(next(iter(z['tree']['on'])));reject('omitted_possible_effect_response',lambda:independent(x,z))
    z=copy.deepcopy(p);z['min_worst_cost']-=1;reject('forged_optimum',lambda:independent(x,z))
    z=copy.deepcopy(p);z['budget_frontier']['1']['worst_residual_pairs']-=1;reject('false_residual_bound',lambda:independent(x,z))
    z=copy.deepcopy(p);z['first_probe_ranking'][0]['guaranteed_gain']+=1;reject('exaggerated_probe_information',lambda:independent(x,z))
    z=copy.deepcopy(x);z['probes'][0]['responses'].pop('base');reject('unknown_outcome_not_absent',lambda:analyze(z))
    z=copy.deepcopy(x);z['probes'][0]['cost']+=1;reject('changed_cost_stale_plan',lambda:independent(z,p))
    z=copy.deepcopy(x);z['worlds'][0]['goal']='differs';reject('changed_contract_stale_plan',lambda:independent(z,p))
    z=copy.deepcopy(x);z['stable']=False;r=analyze(z);independent(z,r);need(r['status']=='UNQUALIFIED_CUT','cut changed');ans['unstable_cut']='UNQUALIFIED_CUT'
    z=copy.deepcopy(x);z['probes']=[q for q in z['probes'] if q['input']['channel']=='return'];r=analyze(z,B);independent(z,r)
    need(r['min_worst_cost'] is None,'return-only falsely covers clear effect');ans['storybook_return_only_never_discriminates']='NO_GUARANTEED_DISCRIMINATION_IN_FAMILY'
    z=copy.deepcopy(ms['rust']);z['probes']=[q for q in z['probes'] if q['input']['channel']=='booleans'];r=analyze(z,B);independent(z,r)
    need(r['min_worst_cost'] is None,'Boolean-only falsely guarantees record frame');ans['rust_boolean_only_never_discriminates']='NO_GUARANTEED_DISCRIMINATION_IN_FAMILY'
    z=base('exceeds-reference-cap',{},[world(str(i),bool(i%2),'synthetic') for i in range(19)]);r=analyze(z);independent(z,r);need(r['status']=='UNKNOWN_SEARCH_SCOPE','cap ignored');ans['large_unbounded_search']='UNKNOWN_SEARCH_SCOPE'
    # A small test can yield a strong negative (different token or actual effect
    # witness) on one branch; cannot guarantee that branch will occur.
    for name in ['stable-weak','effect-unknown']:
        r=cs[name];need(r['min_worst_cost'] is None and r['first_probe_ranking'][0]['possible_gain']==1 and r['first_probe_ranking'][0]['guaranteed_gain']==0,'weak channel mistaken')
    ans['weak_probe_possible_gain_not_guaranteed']=True
    return ans

def produce():
    M=all_cases();C={};reports={}
    for k,m in M.items():
        r=analyze(m,B);c=independent(m,r);b=blind(m,B);C[k]={'model':m,'plan':r}
        reports[k]={'scope':m['scope'],'worlds':len(m['worlds']),'status':r['status'],'plan_digest':dig(r),'model_digest':dig(m),
                    'initial_conflicting_pairs':r['initial_conflicting_pairs'],'guaranteed_optimum':r['min_worst_cost'],
                    'representatives':r['candidate_response_quotient'],'optimal_budget_residual':{b:z['worst_residual_pairs'] for b,z in r['budget_frontier'].items()},
                    'reference_fixed_enumeration':b,'independent_check':c,'recommendation':root_recommendation(m,r),'one_unit_budget_recommendation':root_recommendation(m,r,True)}
    need([reports[x]['guaranteed_optimum'] for x in ['paint','storybook','rust','wave']]==[4,8,2,8],'changed benchmark')
    w=wave_lower(M['wave'],C['wave']['plan'])
    return C,{'schema':'sbs-probe-evidence-planner-v1','cases':reports,'wave_structural_lower_bound':w,
              'independent_random_controls':small_oracles(),'negative_and_boundary_controls':negative(M,{k:b['plan'] for k,b in C.items()}),
              'maintenance':maintenance_experiments(),
              'scope':'controlled finite candidate families bound to archived original slices; no runtime product probes, no production coverage or empirical latency claim; proof-oracle controls explicitly hypothetical'}

def main():
    p=ArgumentParser();g=p.add_mutually_exclusive_group(required=True);g.add_argument('--verify',type=Path);g.add_argument('--emit',type=Path);a=p.parse_args();d=a.verify or a.emit
    C,R=produce()
    if a.verify:
        prev=json.loads((d/'plans.json').read_text());need(set(prev)==set(C),'missing family')
        for k,z in prev.items():
            need(dig(z['model'])==dig(C[k]['model']),'source or hypotheses drift')
            independent(z['model'],z['plan'])
    for f,v in [('plans.json',C),('results.json',R)]:
        b=(json.dumps(v,sort_keys=True,separators=(',',':'))+'\n').encode()
        if a.emit:(d/f).write_bytes(b)
        else:need((d/f).read_bytes()==b,'replay bytes mismatch')
    print('9 controlled source-bound/abstract families, 80 small independent games, '+str(len(R['negative_and_boundary_controls']))+' probe controls, '+str(len(R['maintenance']))+' maintenance cases; '+('saved' if a.emit else 'stored plans and regenerated bytes checked'))
if __name__=='__main__':main()
