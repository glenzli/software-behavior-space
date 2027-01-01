#!/usr/bin/env python3
import copy,random
from pathlib import Path
from argparse import ArgumentParser
from contracts import *
from fixtures import *
from maintenance import controls as maintenance_cases

def exact_oracle(m):
    # Independent full product oracle on intentionally small domains.
    # Evaluate original full effect descriptors, do not project state or use
    # factor join/conditional pair check. Counts concern this supplied model.
    D=m['domains'];V=list(D);allow=[(f['vars'],{tuple(map(key,r)) for r in f['allowed']}) for f in m['factors']]
    def good(x):return all(tuple(key(x[v]) for v in vs) in ok for vs,ok in allow)
    nr=nh=nl=0;rows=0;badupper=False;badlower=False
    action_tables=[]
    for a in m['actions']:
        action_tables.append((a['reads'],{tuple(map(key,r['pre'])):r for r in a['rows']}))
    for t in product(*(D[v] for v in V)):
        x=dict(zip(V,t));nr+=1
        if not good(x):continue
        rows+=1
        for R,T in action_tables:
            row=T[tuple(key(x[v]) for v in R)]
            for kind in ('lo','hi'):
                for e in row[kind]:
                    for ns in product(*(D[v] for v in e['havoc'])):
                        y=dict(x);y.update(e['set']);y.update(dict(zip(e['havoc'],ns)))
                        bad=not good(y)
                        if kind=='hi':nh+=1;badupper|=bad
                        else:nl+=1;badlower|=bad
    return {'status':'REFUTED_INDUCTIVENESS_LOWER' if badlower else 'UNKNOWN' if badupper else 'PROVED_INDUCTIVE',
            'whole_product_points':nr,'invariant_states':rows,'upper_transitions':nh,'lower_transitions':nl}

def oracles():
    out={}
    for m in [rust(n,amount_domain=[0,1]) for n in [1,2,3]]+[rust(2,True,[0,1]),rust(2,False,[0,1],unknown=True),
                                    story(),story('mutant'),story('unknown'),paint(),paint('invalidate'),guard_correlation(),rust_shared_gate(2,True,[0,1]),rust_shared_gate(2,False,[0,1])]:
        p=solve(m);verify(m,p);r=exact_oracle(m)
        need(r['status']==p['status'],'full product oracle mismatch')
        out[m['scope']['case']]=r
    return out

def random_models():
    rng=random.Random(991202);ans={}
    for i in range(100):
        D={v:[False,True] for v in 'abcd'};m=blank({'case':'controlled-random-finite-factor'},D)
        for j in range(rng.randrange(2,5)):
            vs=sorted(rng.sample(list(D),rng.randrange(1,4)))
            chosen={tuple(False for _ in vs)}|{x for x in product((False,True),repeat=len(vs)) if rng.randrange(2)}
            factor(m,'F'+str(j),vs,lambda x,vs=vs,chosen=chosen:tuple(x[v] for v in vs) in chosen)
        for j in range(3):
            rs=sorted(rng.sample(list(D),rng.randrange(0,3)));ws=sorted(rng.sample(list(D),rng.randrange(1,3)))
            tab={}
            for pre in product((False,True),repeat=len(rs)):
                H=[];L=[]
                for z in product((False,True),repeat=len(ws)):
                    E=effect(dict(zip(ws,z)))
                    if rng.randrange(2):
                        H.append(E)
                        if rng.randrange(2):L.append(E)
                tab[pre]=(L,H)
            action(m,'a'+str(j),rs,lambda x,rs=rs,tab=tab:tab[tuple(x[v] for v in rs)],'supplied finite effect table')
        p=solve(m);verify(m,p);r=exact_oracle(m);need(r['status']==p['status'],'random complete inductiveness oracle discrepancy')
        ans[r['status']]=ans.get(r['status'],0)+1
    return ans

def negative(M,C):
    out={}
    def reject(name,fn):
        try:fn()
        except(ValueError,KeyError,TypeError):out[name]='rejected'
        else:raise AssertionError('false proof accepted '+name)
    m=M['rust-scale'];c=C['rust-scale']
    z=copy.deepcopy(c);z['obligations']['set-0-0'].pop('valid-0');reject('omitted_nonframe_obligation',lambda:verify(m,z))
    z=copy.deepcopy(m);z['actions'][0]['rows']=[];reject('missing_row_not_disabled',lambda:validate(z))
    z=copy.deepcopy(m);z['initial_good']['r0.enabled']=True;reject('empty_or_unproved_initial_factor',lambda:validate(z))
    z=copy.deepcopy(m);z['alias_binding']['r1.present']='r0.present';reject('changed_alias_binding_certificate',lambda:verify(z,c))
    z=copy.deepcopy(m);z['actions'][0]['rows'][0]['lo'][0]['set']['r0.present']=True;reject('lower_effect_outside_upper',lambda:validate(z))
    a=M['rust-alias'];r=C['rust-alias']
    z=copy.deepcopy(r);z['obligations']['set-0-0'].pop('valid-1');reject('logical_names_hide_actual_alias',lambda:verify(a,z))
    z=copy.deepcopy(r);z['status']='PROVED_INDUCTIVE';reject('local_failure_hidden_by_other_valid_factors',lambda:verify(a,z))
    z=copy.deepcopy(r)
    for ps in z['obligations'].values():
        for c0 in ps.values():
            if c0['status']=='REFUTED_INDUCTIVENESS_LOWER':
                c0['witness']['complete_pre']['shared.present']=False;break
        else:continue
        break
    reject('forged_global_extension',lambda:verify(a,z))
    a=M['chain'];r=C['chain']
    z=copy.deepcopy(r);q=z['obligations']['copy-right-to-left']['left-false'];q['history'][0]['incompatible_factor_core']=['bridge-right'];reject('false_join_unsat_core',lambda:verify(a,z))
    z=copy.deepcopy(r);q=z['obligations']['copy-right-to-left']['left-false'];q['rely']=['bridge-right'];q['dependency']=dependency(a,action_map(a)['copy-right-to-left'],factor_map(a)['left-false'],q['rely'])
    reject('missing_hidden_rely_factor',lambda:verify(a,z))
    a=M['story-unknown'];r=C['story-unknown'];z=copy.deepcopy(r)
    q=z['obligations']['unclosed-async-writer']['guard-held'];q['status']='REFUTED_INDUCTIVENESS_LOWER';q['witness']['actual_lower_bad']={'effect':q['witness']['possible_bad']['effect'],'post_factor':q['witness']['possible_bad']['post_factor']}
    reject('possible_havoc_not_real_lower',lambda:verify(a,z))
    a=M['paint-stale'];r=C['paint-stale'];z=copy.deepcopy(r);z['status']='PROVED_INDUCTIVE'
    reject('using_failed_rely_as_joint_theorem',lambda:verify(a,z))
    a=blank({'case':'alias-conflict'}, {'cell':[False,True]}, {'x':'cell','y':'cell'})
    reject('conflicting_aliased_write_requires_ordered_lowering',lambda:action(a,'bad',[],lambda x:exact(effect({'x':True,'y':False})),'unordered controlled descriptor'))
    # If first upper-only bad occurs in one region and actual lower bad in
    # another, independent lower search must try the second viable witness.
    a=blank({'case':'lower-search-polarity'}, {'a':[False,True],'b':[False,True]})
    factor(a,'a-false',['a'],lambda x:not x['a'])
    def e(x):
        v=effect({'a':True})
        return exact(v) if x['b'] else ([],[v])
    action(a,'op',['b'],e,'controlled');c=solve(a);verify(a,c)
    need(c['status']=='REFUTED_INDUCTIVENESS_LOWER','stopped first upper-only ambiguity and missed actual witness')
    out['later_actual_lower_witness_after_upper_unknown']='REFUTED_INDUCTIVENESS_LOWER'
    return out

def make():
    M={'rust-scale':rust(24),'rust-alias':rust(2,True),'rust-unknown':rust(2,unknown=True),'story-original':story(),
       'story-mutant':story('mutant'),'story-unknown':story('unknown'),'paint-stale':paint(),'paint-invalidate':paint('invalidate'),'chain':guard_correlation(),
       'rust-gate-atomic':rust_shared_gate(24),'rust-gate-premature':rust_shared_gate(24,False)}
    C={};R={}
    for name,m in M.items():
        c=solve(m);verify(m,c);C[name]=c
        pop=1
        for D in m['domains'].values():pop*=len(D)
        R[name]={'scope':m['scope'],'population':pop,'status':c['status'],'statistics':c['statistics'],
             'source_model_digest':digest(m),'certificate_digest':digest(c),'evaluability':evaluability(m,c),
             'dependent_lemmas':{a:{f:{'status':v['status'],'rely':v['rely'],'dependency':v['dependency']} for f,v in ps.items()} for a,ps in c['obligations'].items()}}
    T={}
    T['paint_archived_prefix_projection']=qualification_traces(M['paint-stale'],['capture-guard','listener-foreign-edit','apply-captured'])
    T['paint_model_alternative_prefix']=qualification_traces(M['paint-invalidate'],['capture-guard','listener-foreign-edit'])
    xt=T['paint_model_alternative_prefix']['states'][-1];need(not row_for(action_map(M['paint-invalidate'])['apply-captured'],xt)['hi'],'stale apply not invalidated')
    T['paint_model_alternative_prefix']['old_apply_afterward']='disabled; service progress not established'
    T['storybook_original_two_deliveries']=qualification_traces(M['story-original'],['deliver-3','deliver-4'])
    T['storybook_mutant_first_delivery']=qualification_traces(M['story-mutant'],['deliver-3'])
    need(T['storybook_original_two_deliveries']['states'][-1]=={'active':True,'publishing':True,'nativeRef':'E','expectedRef':'E','deferred':4,'floor':0},'archived original')
    need(T['storybook_mutant_first_delivery']['states'][-1]['publishing']==False and T['storybook_mutant_first_delivery']['violations'],'archived mutant')
    need(R['rust-scale']['population']==2**264 and R['rust-scale']['statistics']['nonframe_pairs']==48 and R['rust-scale']['statistics']['frame_pairs']==1104,'scale')
    need(R['story-original']['status']==R['paint-invalidate']['status']==R['chain']['status']==R['rust-scale']['status']=='PROVED_INDUCTIVE','positive expected')
    need(R['story-mutant']['status']==R['paint-stale']['status']==R['rust-alias']['status']=='REFUTED_INDUCTIVENESS_LOWER','negative expected')
    need(R['story-unknown']['status']==R['rust-unknown']['status']=='UNKNOWN','unknown promoted')
    need(R['rust-gate-atomic']['population']==2**265 and R['rust-gate-atomic']['statistics']['nonframe_pairs']==168 and R['rust-gate-atomic']['status']=='PROVED_INDUCTIVE','shared bounded coupling scale')
    need(R['rust-gate-premature']['status']=='REFUTED_INDUCTIVENESS_LOWER','non-atomic shared change not detected')
    need(len(R['rust-gate-premature']['evaluability']['joint_inductive_factor_ids'])==24 and not R['story-mutant']['evaluability']['joint_inductive_factor_ids'],'partial evaluability closure')
    return M,{'cases':C,'traces':T},{'schema':'sbs-local-contracts-v1','cases':R,'model_traces':T,'independent_whole_product_oracles':oracles(),
                     'independent_random_full_product_oracles':random_models(),'negative_controls':negative(M,C),'maintenance':maintenance_cases(),
                     'scope':'fixed archived source local slices and explicit product/alias/mutation/driver hypotheses; conditional simultaneous inductiveness, no real app full coverage or liveness, no fresh native execution or timing guarantee'}

def main():
    p=ArgumentParser();g=p.add_mutually_exclusive_group(required=True);g.add_argument('--emit',type=Path);g.add_argument('--verify',type=Path);a=p.parse_args()
    M,C,R=make();dst=a.emit or a.verify
    if a.verify:
        saved=json.loads((dst/'certificates.json').read_text());need(set(saved['cases'])==set(M),'source model list changed')
        for k,c in saved['cases'].items():verify(M[k],c)
        need(saved['traces']==C['traces'],'saved trace drift')
    for f,x in [('certificates.json',C),('results.json',R)]:
        b=(json.dumps(x,sort_keys=True,separators=(',',':'))+'\n').encode()
        if a.emit:(dst/f).write_bytes(b)
        else:need((dst/f).read_bytes()==b,'not identical '+f)
    print(f"{len(M)} scope factors; {len(R['independent_whole_product_oracles'])} source/small-product oracles + {sum(R['independent_random_full_product_oracles'].values())} random product oracles; {len(R['negative_controls'])} adversarial controls; {len(R['maintenance'])} maintenance experiments; "+('saved' if a.emit else 'checked archived certificates and replay bytes'))
if __name__=='__main__':main()
