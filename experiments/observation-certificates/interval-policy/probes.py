"""Trace-guided finite fixture probes, not product reachability or universal test coverage."""
from interval import *
from source_models import qualify,as_interval,witness,exact_cover
import copy
def directed(x,max_rounds=32):
    U=exact_cover(x);M=[{**b,'sure':[]} for b in U]
    rows=x['original_rows'];by={r['id']:r for r in rows}
    L=[];logged=[];probed=set();tried_actions=0
    # Reuse independently qualified mathematical upper certificate only as
    # target cost for assessment, not during probe selection. Candidate
    # lower policies are synthesized entirely from selected concrete witnesses.
    full=as_interval(x,U,[],{})
    qualify(x,full);target=synth_upper(full)
    for i in range(max_rounds):
        unknown=as_interval(x,M,L,{'qualification':'coverage of admitted source rows only, all action guarantees withheld'})
        res=combine(unknown);check(unknown,res)
        Lp=res['lower']
        if Lp and Lp['status']!='CERTIFIED_OPTIMUM':break
        lo=Lp['worst'] if Lp else 0
        if target is not None and lo>=target[0]:break
        opt=Lp['policy'] if Lp else None
        complete=cover_missing(unknown,opt);obs=requests(unknown,complete)
        # Deterministic, structure-driven selection: choose the first unresolved
        # leaf/box obligation, concretize in the declared source domain, and
        # select an untested point. Prioritize as-yet unprobed boxes over repeats.
        def distance(r,s):
            return sum(x['cost'][f] for f in x['cost'] if atom(r['obs'][f])!=atom(s['obs'][f]))
        candidates=[]
        for ob in obs:
            b=next(b for b in M if b['id']==ob['box'])
            eligible=[r for r in rows if r['id'] not in probed and contains(b,r['obs'])
                      and all(atom(r['obs'][f])==v for f,v in ob['path'].items())]
            anchor=[by[w] for w in sorted(probed) if contains(b,by[w]['obs'])]
            negative=[r for r in anchor if ob['action'] not in r['allowed']]
            # A known rejection elsewhere in the same symbolic box is a useful
            # *heuristic*, not a proof of this leaf. Try a near boundary variant.
            # Then untested boxes, then exploration with maximum distance from
            # previous same-box evidence. Never inspect candidate action verdict.
            for r in eligible:
                if negative:score=(0,min(distance(r,s) for s in negative),len(anchor),r['id'])
                elif not anchor:score=(1,0,len(ob['path']),r['id'])
                else:score=(2,-min(distance(r,s) for s in anchor),len(anchor),r['id'])
                candidates.append((score,ob,r))
        chosen=None
        if candidates:
            _,ob,r=min(candidates,key=lambda t:t[0]);chosen=(ob,r)
        if not chosen:break
        ob,r=chosen;probed.add(r['id']);tried_actions+=len(x['actions'])
        true=list(r['allowed'])
        # This source-model oracle compares every finite suffix for the sampled
        # declared row. In a runtime test one may only exclude an action using
        # actual forbidden outcome, never conclude positivity from sample pass.
        # The experiment only promotes exclusions into the lower action bound;
        # it never fills any box guarantee from probes.
        L.append(witness(r))
        logged.append({'optimistic_worst_before':lo,'box':ob['box'],'path':ob['path'],'action_in_candidate':ob['action'],
                       'concrete_row':r['id'],'sample_action_result':'allowed_in_finite_fixture' if ob['action'] in true else 'rejected_in_finite_fixture',
                       'observed_optimistic_allowed_upper':true,'box_guarantee_added':False})
    I=as_interval(x,M,L,{'method':'probe-only optimistic witness set; guarantees withheld'})
    qualify(x,I);partial=combine(I);check(I,partial)
    closing=as_interval(x,U,L,{'method':'independently requalify previously withheld semantic box guarantees; no promotion from successful tests'})
    qual=qualify(x,closing);final=combine(closing);check(closing,final)
    return {'status':final['status'],'selected_source_model_rows':len(probed),'declared_source_model_rows':len(rows),'point_action_queries':tried_actions,
            'target_upper_budget':target[0] if target else None,'learned_lower_budget':partial.get('worst_lower'),'probe_only_status':partial['status'],
            'closed_status':final['status'],'source_proof_qualification':qual,'logs':logged,'final_lower_witnesses':L}
