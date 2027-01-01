"""Selective reuse of local mathematical proofs on independently supplied models."""
import copy
from contracts import *
from fixtures import rust,story,guard_correlation,rust_shared_gate

def reuse(old,c,new,qualified_model_pair=False):
    # Caller must independently qualify both complete supplied relations at
    # their respective scopes. This is a mathematical local proof cache, not
    # source extraction or automatic source-version approval.
    verify(old,c);validate(new)
    if not qualified_model_pair:
        return {'status':'SOURCE_QUALIFICATION_REQUIRED'}
    F=factor_map(new);A=action_map(new);D=adj(new);ret=[];redo=[];added=[];lost=[]
    oldpairs={(id,f) for id,ps in c['obligations'].items() for f in ps}
    newpairs={(id,f) for id,ids in D.items() for f in ids}
    for p in sorted(oldpairs-newpairs):lost.append(list(p))
    qs={}
    for id,ids in D.items():
        qs[id]={}
        for f in ids:
            a=A[id];g=F[f];o=c['obligations'].get(id,{}).get(f)
            # Only positive local claims transfer by exact projected domain/
            # target-effect/rely identity. Source claim and global induction
            # still need the new graph closure.
            can=(o is not None and o['status']=='PROVED_LOCAL' and set(o['rely'])<=set(F) and o['dependency']==dependency(new,a,g,o['rely']))
            if can:
                ret.append([id,f]);qs[id][f]=copy.deepcopy(o)
            else:
                if o is None:added.append([id,f])
                redo.append([id,f]);qs[id][f]=solve_pair(new,a,g)
    z=[p for ps in qs.values() for p in ps.values()];st=[x['status'] for x in z]
    verdict='REFUTED_INDUCTIVENESS_LOWER' if 'REFUTED_INDUCTIVENESS_LOWER' in st else 'PROVED_INDUCTIVE' if all(s=='PROVED_LOCAL' for s in st) else 'UNKNOWN'
    c2={'binding':digest(new),'status':verdict,'obligations':qs,
        'statistics':{'nonframe_pairs':len(newpairs),'frame_pairs':len(F)*len(A)-len(newpairs)}}
    verify(new,c2)
    # Independent complete recomputation in this reference experiment, to
    # cross-check transfer only; not measured as a saved wall-clock procedure.
    fresh=solve(new);verify(new,fresh);need(fresh['status']==verdict,'reuse vs fresh status')
    return {'status':verdict,'retained_projected_proofs':ret,'recomputed_local_proofs':redo,
            'new_interference_obligations':added,'retired_interference_obligations':lost,
            'retained_count':len(ret),'recomputed_count':len(redo),
            'new_frame_pairs':len(F)*len(A)-len(newpairs),'fresh_check':fresh['status'],
            'joint_inductive_factor_ids_after_change':evaluability(new,c2)['joint_inductive_factor_ids']}

def controls():
    out={}
    a=rust(24);p=solve(a);n=copy.deepcopy(a)
    n['scope']={**n['scope'],'controlled_change':'one isolated action virtual omission of enabled/bypassed clearing, no real source edit'}
    for op in n['actions']:
        if op['id']=='set-7-0':
            for r in op['rows']:
                for k in ('lo','hi'):r[k]=[{'set':{'r7.present':False},'havoc':[]}]
    out['single_local_record_mutation']=reuse(a,p,n,True)
    need(len(out['single_local_record_mutation']['joint_inductive_factor_ids_after_change'])==23,'unaffected independent guarantees lost')
    need(out['single_local_record_mutation']['retained_count']==47 and out['single_local_record_mutation']['recomputed_count']==1 and out['single_local_record_mutation']['status']=='REFUTED_INDUCTIVENESS_LOWER','single block effect change')
    out['unqualified_source_change']=reuse(a,p,n,False)
    a=rust(2);p=solve(a);n=rust(2,True)
    r=reuse(a,p,n,True);need(len(r['new_interference_obligations'])==4 and r['new_frame_pairs']==0,'alias coupling not discovered')
    out['alias_remap']=r
    a=story();p=solve(a);n=story('mutant');r=reuse(a,p,n,True)
    need(r['retained_count']==4 and r['recomputed_count']==2 and r['status']=='REFUTED_INDUCTIVENESS_LOWER','projection local invalidation')
    out['storybook_virtual_guard_write']=r
    # Withdraw a relied-upon factor; other local proofs conditioned on it
    # cannot be retained simply because target effect relation did not change.
    n=copy.deepcopy(a);n['scope']={**n['scope'],'controlled_change':'remove publishing rely factor'};n['factors']=[f for f in n['factors'] if f['id']!='guard-held']
    r=reuse(a,p,n,True);need(r['retained_count']==0 and r['recomputed_count']==4 and r['status']=='UNKNOWN','relies not invalidated')
    out['withdraw_shared_rely']=r
    a=guard_correlation();p=solve(a);n=copy.deepcopy(a);n['scope']={**n['scope'],'controlled_change':'weaken hidden bridge factor'}
    f=next(v for v in n['factors'] if v['id']=='bridge-false');f['allowed'].append([True])
    r=reuse(a,p,n,True);need(r['status']=='REFUTED_INDUCTIVENESS_LOWER' and r['recomputed_count']==1,'hidden factor dependency')
    out['hidden_bridge_weakened']=r
    a=rust_shared_gate(24);p=solve(a);n=rust_shared_gate(24,False)
    r=reuse(a,p,n,True)
    need(r['retained_count']==120 and r['recomputed_count']==24 and len(r['retired_interference_obligations'])==24 and r['status']=='REFUTED_INDUCTIVENESS_LOWER','shared gate invalidation')
    out['shared_gate_atomic_contract_removed']=r
    return out
