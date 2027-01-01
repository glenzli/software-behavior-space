#!/usr/bin/env python3
import random,copy,sys
from pathlib import Path
from argparse import ArgumentParser
from refinement import *
from fixtures import *
from transfer import *

def sources():
    d={'storybook-'+n:story(n) for n in ('redo','bidirectional','successful-output','event-on-throw-safety','partial-stutter','partial-availability','partial-divergence')}
    d['paint-guard-suffix']=paint(False);d['paint-stale-always-apply']=paint(True)
    return d

def controls():
    cases=['spurious-cycle','must-not-monotone','unknown-bad-upper','goal-unproved','known-divergence','inconsistent-concrete-join']
    return {k:synthetic(k) for k in cases}

def directed_source_proofs(d):
    m,p=d['storybook-redo']
    # Property-directed mathematical rank feature deduced from validated redo
    # transition. All same-rank source states share strict step decrease despite
    # clone mode; verify these rank values without asking solver for a global rank.
    q={s:atom([p[s],x['remaining']]) for s,x in m['states'].items()}
    r={q[s]:x['remaining'] for s,x in m['states'].items()}
    cert={'binding':validate(m,q),'safety':{'status':'PROVED','kind':'may-inductive-invariant','blocks':sorted(set(q.values()))},
          'progress':{'status':'PROVED','kind':'must-availability-may-ranking','ranks':r}}
    verify(m,q,cert);maxrounds=max(r[q[s]] for s in m['initial']['hi'])
    m,p=d['paint-guard-suffix']
    # Split only suffix block by the independently checked frozen guard
    # predicate; no graph reachability lookup used for the split.
    q2={s:atom([p[s],v['matches_frozen_guard']]) if v['phase']=='suffix' else p[s] for s,v in m['states'].items()}
    R=sorted({q2[s] for s,x in m['states'].items() if x['phase']=='choose' or (x['phase']=='suffix' and x['matches_frozen_guard']) or (x['phase']=='end' and x['meets_independent_requirement'])})
    cert2={'binding':validate(m,q2),'safety':{'status':'PROVED','kind':'may-inductive-invariant','blocks':R},'progress':{'status':'UNKNOWN'}}
    verify(m,q2,cert2)
    return {'storybook':{'partition':q,'certificate':cert,'rank_feature':'remaining = len(entries)-1-index', 'blocks':len(r),
                         'maximum_macrosteps_from_declared_initial':maxrounds},
            'paint':{'partition':q2,'certificate':cert2,'split_feature':'suffix action matches same frozen guard at same row','blocks':len(set(q2.values()))}}

def independent_truth(truth):
    """An independent full finite concrete path oracle. Paths maximal wrt
    the declared graph; safety checks all graph prefixes, progress stops at goal."""
    U=set(truth['init']);R=set(U)
    while U:
        u=U.pop()
        for v in truth['E'][u]:
            if v not in R:U.add(v);R.add(v)
    s_ok=not (R & truth['bad'])
    def allstop(u,path):
        if u in truth['goal']:return True
        if u in path or u in truth['diverge'] or not truth['E'][u]:return False
        return all(allstop(v,path|{u}) for v in truth['E'][u])
    p_ok=all(allstop(u,set()) for u in truth['init'])
    return s_ok,p_ok

def oracle_sweep():
    rng=random.Random(49101);counts={'cases':0,'safety_proved':0,'safety_refuted':0,'safety_unknown':0,'progress_proved':0,'progress_refuted':0,'progress_unknown':0}
    concrete_matches=0
    for t in range(180):
        S=[str(i) for i in range(rng.randrange(1,7))]
        def sample(p=2):return {s for s in S if rng.randrange(p)==0}
        actual={'init':sample() or {S[0]},'goal':sample(3),'bad':sample(4),'diverge':sample(5),'E':{s:sample(4) for s in S}}
        def bounds(k):
            v=actual[k];return (v & sample(),v | sample())
        il,ih=bounds('init');bl,bh=bounds('bad');gl,gh=bounds('goal');dl,dh=bounds('diverge')
        lo={s:actual['E'][s]&sample() for s in S};hi={s:actual['E'][s]|sample() for s in S}
        m=make({'case':'random-partial-bound-control'},dict((s,{}) for s in S),ih,bh,gh,lo,hi,ilo=il,blo=bl,glo=gl,dhi=dh,dlo=dl)
        p={s:str(rng.randrange(1+len(S)//2)) for s in S}
        r=refine(m,p);verify(m,r['partition'],r['final'])
        truth=independent_truth(actual)
        for k,val in zip(('safety','progress'),truth):
            z=r['final'][k]['status'];counts[k+'_'+z.lower()]+=1
            need(z=='UNKNOWN' or ((z=='PROVED')==val),'unsound partial relation transfer')
        exact=make({'case':'random-exact-bound-control'},dict((s,{}) for s in S),actual['init'],actual['bad'],actual['goal'],actual['E'],dhi=actual['diverge'],dlo=actual['diverge'])
        ident={s:s for s in S};z=solve(exact,ident);verify(exact,ident,z)
        need(all(z[k]['status']==('PROVED' if v else 'REFUTED') for k,v in zip(('safety','progress'),truth)),'identity exact oracle disagree')
        concrete_matches+=1;counts['cases']+=1
    counts['exact_identity_matches']=concrete_matches;return counts

def negatives(d,certs):
    out={}
    def reject(name,fn):
        try:fn()
        except (ValueError,KeyError,TypeError):out[name]='rejected'
        else:raise AssertionError('accepted false certificate '+name)
    m,p=d['storybook-redo'];r=certs['storybook-redo'];q=r['partition'];c=r['final']
    z=copy.deepcopy(c);n=max(z['progress']['ranks'],key=lambda b:z['progress']['ranks'][b]);z['progress']['ranks'][n]=0
    reject('false_rank_zero',lambda:verify(m,q,z))
    z=copy.deepcopy(c);z['progress']['ranks'].pop(n);reject('initial_rank_omitted',lambda:verify(m,q,z))
    z=copy.deepcopy(c);z['progress']['ranks'][n]=1;reject('nondecreasing_rank_edge',lambda:verify(m,q,z))
    z=copy.deepcopy(c);z['safety']['blocks']=[];reject('initial_upper_omitted',lambda:verify(m,q,z))
    z=copy.deepcopy(r['initial']);z['progress']['possible_lasso']['upper_lift']['max_complete_periods_upper']+=1;reject('false_periodic_lasso_rank',lambda:verify(m,p,z))
    bad=copy.deepcopy(m);bad['edges']['lo'].pop(next(iter(bad['states'])));reject('missing_relation_row_not_empty',lambda:validate(bad,q))
    bad=copy.deepcopy(m);bad['scope']['progress']='new changed claim';reject('stale_proof_scope',lambda:verify(bad,q,c))
    bad=copy.deepcopy(m);bad['initial']['lo']+=['outside'];reject('bad_lower_initial',lambda:validate(bad,q))
    # Old positive rank now lacks step availability, even when all possible
    # edges are identical and safe.
    m2,p2=d['storybook-partial-availability'];z=copy.deepcopy(c);z['binding']=validate(m2,q)
    reject('may_edges_are_not_availability',lambda:verify(m2,q,z))
    m3,p3=d['storybook-partial-divergence'];z=copy.deepcopy(c);z['binding']=validate(m3,q)
    reject('nonreturn_not_eliminated_by_acyclic_return_graph',lambda:verify(m3,q,z))
    v=copy.deepcopy(certs['control-inconsistent-concrete-join']['initial']);v['safety']['upper_bad_lift_count']+=1;reject('false_bad_prefix_lift_count',lambda:verify(*d['control-inconsistent-concrete-join'],v))
    m,p=d['control-inconsistent-concrete-join'];z={'binding':validate(m,p),'safety':{'status':'REFUTED','kind':'must-lifted-bad-path','path':['A','B','BAD']},'progress':{'status':'UNKNOWN'}}
    reject('inconsistent_abstract_lower_join',lambda:verify(m,p,z))
    m,p=d['control-spurious-cycle'];z={'binding':validate(m,p),'safety':{'status':'UNKNOWN'},'progress':{'status':'REFUTED','kind':'must-lasso','prefix':['N'],'cycle':['N','N']}}
    reject('may_loop_is_not_real_lasso',lambda:verify(m,p,z))
    z={'binding':validate(m,p),'safety':{'status':'UNKNOWN'},'progress':{'status':'REFUTED','kind':'concrete-lasso','prefix':['s0'],'cycle':['s0','s1','s0']}}
    reject('forged_concrete_cycle',lambda:verify(m,p,z))
    m,p=d['control-goal-unproved'];z={'binding':validate(m,p),'safety':{'status':'UNKNOWN'},'progress':{'status':'REFUTED','kind':'must-blocked','path':['X']}}
    reject('possible_goal_not_proved_nongoal',lambda:verify(m,p,z))
    m,p=d['control-unknown-bad-upper'];z={'binding':validate(m,p),'safety':{'status':'REFUTED','kind':'concrete-lower-bad-path','path':['s','z']},'progress':{'status':'UNKNOWN'}}
    reject('upper_path_not_lower_witness',lambda:verify(m,p,z))
    return out

def make_all():
    d=sources();d.update({'control-'+k:v for k,v in controls().items()})
    C={};R={}
    for k,(m,p) in d.items():
        c=refine(m,p);C[k]=c
        R[k]={'scope':m['scope'],'model_digest':digest(m),'initial_partition_digest':digest(p),'certificate_digest':digest(c),
              'before':{'safety':c['initial']['safety'],'progress':c['initial']['progress'],'statistics':c['initial']['statistics']},
              'after':{'safety':c['final']['safety'],'progress':c['final']['progress'],'statistics':c['final']['statistics']},
              'stopping_condition':c['stop']}
    T=directed_source_proofs(d)
    need(R['storybook-redo']['after']['progress']['status']=='PROVED' and T['storybook']['maximum_macrosteps_from_declared_initial']==3,'Storybook rank')
    need(R['storybook-redo']['before']['progress']['possible_lasso']['upper_lift']['max_complete_periods_upper']==2,'Storybook lasso concrete period bound')
    need(R['storybook-redo']['after']['statistics']['blocks']==4,'unnecessary source rank split')
    need(R['storybook-bidirectional']['after']['progress']['kind']=='must-lasso','real lower cycle')
    need(R['storybook-successful-output']['after']['progress']['status']=='REFUTED','physical progress wrongly promotes success')
    need(R['paint-guard-suffix']['before']['safety']['upper_bad_lift_count']==0 and R['paint-guard-suffix']['after']['safety']['status']=='PROVED','Paint correlation')
    need(R['paint-stale-always-apply']['after']['safety']['status']=='REFUTED','Paint real model lower')
    need(all(R['storybook-'+k]['after']['progress']['status']=='UNKNOWN' for k in ('partial-stutter','partial-availability','partial-divergence')),'source uncertainty promoted')
    return d,{'cases':C,'directed_source_proofs':T},{'schema':'sbs-may-must-composition-v1','cases':R,
             'directed_source_rank':{k:{x:v for x,v in z.items() if x not in ('partition','certificate')} for k,z in T.items()},
             'transfer':examples(),'independent_concrete_oracle':oracle_sweep(),'negative_controls':negatives(d,C),
             'scope':'declared finite protocol graphs from actual archived source one-step relations or explicit controls; new drivers are model compositions, not new runtime product evidence; macro-return vs strong termination distinct; no fairness assumed'}

def main():
    p=ArgumentParser();args=p.add_mutually_exclusive_group(required=True);args.add_argument('--verify',type=Path);args.add_argument('--emit',type=Path);a=p.parse_args()
    d,C,R=make_all();where=a.emit or a.verify
    if a.verify:
        saved=json.loads((where/'certificates.json').read_text());need(set(saved['cases'])==set(d),'cases changed')
        for k,c in saved['cases'].items():
            m,p=d[k];verify(m,p,c['initial']);verify(m,c['partition'],c['final'])
        for k,name in [('storybook','storybook-redo'),('paint','paint-guard-suffix')]:
            z=saved['directed_source_proofs'][k];verify(d[name][0],z['partition'],z['certificate'])
    for f,x in [('certificates.json',C),('results.json',R)]:
        b=(json.dumps(x,sort_keys=True,separators=(',',':'))+'\n').encode()
        if a.emit:(where/f).write_bytes(b)
        else:need((where/f).read_bytes()==b,'not identical '+f)
    print(f"{len(d)} composed cases, {R['independent_concrete_oracle']['cases']} partial + exact concrete oracle worlds, {len(R['negative_controls'])} negative controls, {len(R['transfer'])} transfer tests; "+('saved' if a.emit else 'stored certificates and regenerated bytes checked'))
if __name__=='__main__':main()
