"""Proof reuse after certified refinements or changed *declared evidence*.
Actual cross-source semantics require a separate source qualification bridge."""
import copy
from refinement import *

def finer(p,q):
    if set(p)!=set(q):return None
    par={}
    for s,b in q.items():
        if b in par and par[b]!=p[s]:return None
        par[b]=p[s]
    return par

def lift_refinement(m,p,q,c):
    verify(m,p,c);par=finer(p,q);need(par is not None,'not a refinement')
    a={'binding':validate(m,q),'safety':{'status':'UNKNOWN'},'progress':{'status':'UNKNOWN'}}
    if c['safety']['status']=='PROVED':
        R=set(c['safety']['blocks']);a['safety']={'status':'PROVED','kind':'may-inductive-invariant','blocks':sorted(b for b in par if par[b] in R)}
    if c['progress']['status']=='PROVED':
        r=c['progress']['ranks'];go=set(m['goal']['lo'])
        a['progress']={'status':'PROVED','kind':'must-availability-may-ranking',
            'ranks':{b:(0 if all(s in go for s in q if q[s]==b) else r[par[b]]) for b in par if par[b] in r}}
    verify(m,q,a)
    # For a lifted negative, retain OLD abstraction as a valid proof of the
    # same semantics, not automatically promote its must edges into children.
    return {'new_upper_certificate':a,'retained_old_negative_proofs':{k:c[k] for k in ('safety','progress') if c[k]['status']=='REFUTED'},
            'negative_reuse_condition':'immutable concrete model and independently retained old partition identity; no asserted child must edge'}

def recheck_revision(old,p,c,new):
    verify(old,p,c)
    if old['scope']!=new['scope'] or old['states']!=new['states']:
        return {'status':'REQUALIFY_SOURCE_OR_SCOPE','safety':'UNKNOWN','progress':'UNKNOWN'}
    # Same declared state/field identity; changed bounds must be separately
    # source-qualified. This function rechecks proof obligations, not their
    # real implementation validity. Unknown old results stay unknown.
    k=validate(new,p);out={'status':'SAME_DECLARED_SCOPE_OBLIGATION_RECHECK','retained':{}}
    for name in ('safety','progress'):
        x=c[name];a={'binding':k,'safety':{'status':'UNKNOWN'},'progress':{'status':'UNKNOWN'}}
        if x['status']=='UNKNOWN':out['retained'][name]='UNKNOWN_OLD';continue
        a[name]=copy.deepcopy(x)
        if name=='progress' and x['status']=='PROVED':
            G=set(new['goal']['lo'])
            for b in a[name]['ranks']:
                if all(s in G for s in p if p[s]==b):a[name]['ranks'][b]=0
        try:verify(new,p,a)
        except ValueError as e:out['retained'][name]='WITHDRAWN';out[name+'_obligation']=str(e)
        else:out['retained'][name]=x['status'];out[name+'_certificate']=a[name]
    return out

def examples():
    from fixtures import synthetic,story
    out={}
    # Old uniform A->C edge does not automatically induce A->C0 or A->C1.
    m,p=synthetic('must-not-monotone');c=solve(m,p);verify(m,p,c)
    q={**p,'c':'C0','d':'C1'};z=lift_refinement(m,p,q,c)
    need(c['progress']['kind']=='must-lasso' and 'progress' in z['retained_old_negative_proofs'],'old must proof retained')
    b,hi,lo,_=graph(m,q);need('C0' not in lo['A'] and 'C1' not in lo['A'],'must falsely monotonic')
    fake={'binding':validate(m,q),'safety':{'status':'UNKNOWN'},'progress':{'status':'REFUTED','kind':'must-lasso','prefix':['A'],'cycle':['A','C0','A']}}
    try:verify(m,q,fake)
    except ValueError:out['must_edge_split']={'parent_lasso':'retained','naive_child_must_lasso':'rejected'}
    else:raise AssertionError('forged must edge')
    # Existing positive ranks and invariants transfer to arbitrary finer
    # observation (no change in true state/semantics).
    m,p0=story('redo');step=refine(m,p0);p=step['partition'];c=step['final']
    q={s:atom([p[s],m['states'][s]['layout']]) for s in p};z=lift_refinement(m,p,q,c)
    need(z['new_upper_certificate']['progress']['status']==z['new_upper_certificate']['safety']['status']=='PROVED','refined transfer')
    out[' positive_partition_transfer'.strip()]={'old_blocks':len(set(p.values())),'refined_blocks':len(set(q.values())),'safety':'retained','progress':'retained'}
    # Universal safety survives removal of an edge; strong progress does not
    # unless actual availability is retained. Old concrete non-goal cycle
    # witnesses need real edges; possible absence of transition not a witness.
    m,p=synthetic('spurious-cycle');p={s:s for s in p};c=solve(m,p);verify(m,p,c)
    n=copy.deepcopy(m);n['edges']['lo']['s1']=[];n['edges']['hi']['s1']=[]
    z=recheck_revision(m,p,c,n);f=solve(n,p);verify(n,p,f)
    need(z['retained']=={'safety':'PROVED','progress':'WITHDRAWN'} and f['progress']['status']=='REFUTED','contracting relation deadlock')
    out['edge_removed_creates_deadlock']={'old':c['progress']['status'],'retained':z['retained'],'new':f['progress']}
    # Merely removing availability evidence, without disproving edges, is unknown.
    n=copy.deepcopy(m);n['edges']['lo']['s1']=[]
    z=recheck_revision(m,p,c,n);f=solve(n,p);verify(n,p,f)
    need(z['retained']['progress']=='WITHDRAWN' and f['progress']['status']=='UNKNOWN','missing edge proof not absence')
    out['lower_availability_evidence_lost']={'retained':z['retained'],'new':f['progress']['status']}
    # Add a may-only loop: upper rank fails, lower no infinite witness.
    n=copy.deepcopy(m);n['edges']['hi']['s1'].append('s1')
    z=recheck_revision(m,p,c,n);f=solve(n,p);verify(n,p,f)
    need(z['retained']['progress']=='WITHDRAWN' and f['progress']['status']=='UNKNOWN','new possible loop')
    out['may_loop_added']={'retained':z['retained'],'new':f['progress']['status']}
    # If new upper includes only a truly irrelevant edge from unreachable
    # state, safety proof may still pass; no blanket invalidation required.
    m,p=synthetic('inconsistent-concrete-join');r=refine(m,p);q=r['partition'];c=r['final'];n=copy.deepcopy(m);n['edges']['hi']['b2']+=['end']
    z=recheck_revision(m,q,c,n);need(z['retained']['safety']=='PROVED','unrelated may expansion discarded')
    out['unreachable_upper_edge_added']={'retained':z['retained']}
    n['scope']['case']='new-source';z=recheck_revision(m,q,c,n);need(z['status']=='REQUALIFY_SOURCE_OR_SCOPE','wrong source reused')
    out['unqualified_scope_change']=z
    return out
