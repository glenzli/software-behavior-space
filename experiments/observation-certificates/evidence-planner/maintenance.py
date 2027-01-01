"""Incremental *checker* reuse; source evidence is separately requalified.
Scope is the frozen typed observation grammar, not arbitrary source edits.
"""
import copy,sys
from planner import need,atom,dig
from cases import INTERVAL,data
sys.path.insert(0,str(INTERVAL))
import interval as oldcore
import source_models as source

def structural_signature(x,b,T):
    # No cost (cost is not safety); no allowed action set (each leaf action
    # obligation is checked against current guarantee independently).
    return dig({'domain_values':x['domains'],'predicate':b['restrict'],'tree':T})

def paths(x,b,T):
    D=x['domains'];out=[]
    def walk(t,trail):
        if set(t)=={'act'}:
            out.append({'path':trail,'action':t['act']});return
        f=t['read'];need(f in D and f not in trail,'bad read')
        for v in b['restrict'].get(f,D[f]):
            j=atom(v);p={**trail,f:j}
            if j in t['if']:walk(t['if'][j],p)
            else:out.append({'path':p,'action':None})
    walk(T,{})
    return out

def source_gate(old,x,oracle):
    # Current adapter validates source provenance, coverage and action evidence.
    # In experiments cost is a separately supplied revised query assumption;
    # same original source relation is allowed to be priced differently.
    if not x['stable']:return 'UNQUALIFIED_CUT'
    if x['scope']!=old['scope']:return 'SOURCE_OR_CONTRACT_CHANGED_REQUALIFY_REQUIRED'
    try:
        q=copy.deepcopy(oracle);q['cost']=x['cost']
        source.qualify(q,x);oldcore.validate(x)
    except(ValueError,KeyError,TypeError):return 'UNQUALIFIED_EVIDENCE'
    return 'QUALIFIED_SAME_SOURCE_MODEL'

def initial_receipts(x,T):
    oldcore.verify_upper(x,T)
    return {b['id']:{'structure':structural_signature(x,b,T),'paths':paths(x,b,T)} for b in x['upper']}

def worst_tree(T,x):
    if 'act'in T:return 0
    return x['cost'][T['read']]+max(worst_tree(t,x) for t in T['if'].values())

def revise(old,oldproof,receipts,new,oracle):
    # Old proof and cached receipt paths themselves must already be verified.
    # This function checks every receipt once before reuse; an actual persistent
    # trusted receipt cache can skip rechecking unchanged semantic path content,
    # but this small experiment measures candidate reuse, not total clock.
    source.qualify(oracle,old);oldcore.check(old,oldproof)
    need(oldproof['upper'] is not None,'no original policy')
    T=oldproof['upper']['policy'];need(receipts==initial_receipts(old,T),'untrusted cache')
    gate=source_gate(old,new,oracle)
    if gate!='QUALIFIED_SAME_SOURCE_MODEL':
        return {'status':'UNKNOWN_REQUALIFICATION_REQUIRED','gate':gate,'upper':None,'lower':None}
    done={};lost=[];reused=0;recomputed=0;actions_checked=0
    for b in new['upper']:
        id=b['id'];sig=structural_signature(new,b,T);oldr=receipts.get(id)
        if oldr and oldr['structure']==sig:
            ob=oldr['paths'];reused+=1
        else:ob=paths(new,b,T);recomputed+=1
        for o in ob:
            actions_checked+=1
            if o['action'] not in b['sure']:
                lost.append({'box':id,'path':o['path'],'action':o['action'],
                             'obligation':'missing possible observation branch' if o['action'] is None else 'need guaranteed action for all actual states in this block and path (or shrink coverage by proof)'})
        done[id]={'structure':sig,'paths':ob}
    # Actual worst over possibly occupied leaves; computing over entire original
    # tree is a conservative bound. When only pruning old cells, no greater cost.
    hi=None if lost else worst_tree(T,new)
    newL={w['id']:w for w in new['lower']};oldL={w['id']:w for w in old['lower']}
    surviving=[]
    for i,w in oldL.items():
        if i in newL and atom(newL[i]['obs'])==atom(w['obs']) and set(newL[i]['maybe'])<=set(w['maybe']):surviving.append(i)
    prices= set(new['cost'])==set(old['cost']) and all(new['cost'][f]>=old['cost'][f] for f in old['cost'])
    oldLproof=oldproof['lower']
    transfer=prices and len(surviving)==len(oldL) and oldLproof is not None and oldLproof['status']=='CERTIFIED_OPTIMUM'
    lo=oldLproof['worst'] if transfer else 0
    # Independent full old-policy replay for the *new* interval where it is
    # still proved, and independent recomputation from current witness table.
    if hi is not None:
        val,_=oldcore.verify_upper(new,T);need(val<=hi,'reused paths missed unsafe branch or costs')
    fresh=oldcore.combine(new);oldcore.check(new,fresh)
    nlo=fresh.get('worst_lower',0)
    need(lo<=nlo,'false transferred lower bound')
    need(hi is None or fresh.get('worst_upper') is not None and fresh['worst_upper']<=hi,'wrong reused upper')
    return {'status':'RETAINED_OPTIMUM' if hi is not None and lo==hi else 'SAFE_POLICY_RETAINED_WITH_BOUND_GAP' if hi is not None else 'UNKNOWN_LOCAL_OBLIGATIONS',
            'gate':gate,'upper':hi,'lower':lo,'reused_box_path_structures':reused,'recomputed_box_path_structures':recomputed,
            'local_action_obligations_checked':actions_checked,'unresolved':lost,
            'lower_transfer':{'retained':transfer,'lost_or_changed_witness_ids':sorted(set(oldL)-set(surviving)), 'costs_nondecreasing':prices},
            'fresh_recheck_status':fresh['status'],'fresh_recheck_bounds':[fresh.get('worst_lower'),fresh.get('worst_upper')]}

def experiments():
    ds=data();oracle=source.finite_originals()
    old=ds['paint-preserve-and-serve']['interval'];p=ds['paint-preserve-and-serve']['proof'];q=oracle['paint-preserve-and-serve']
    orig=initial_receipts(old,p['upper']['policy']);changes={}
    x=copy.deepcopy(old);b=x['upper'][0]
    x['upper']=x['upper'][1:]+[{**b,'id':'B0-F','restrict':{**b['restrict'],'metadataBit':[False]}},{**b,'id':'B0-T','restrict':{**b['restrict'],'metadataBit':[True]}}]
    changes['split_one_cover_block']=x
    x=copy.deepcopy(old);x['upper'][3]['sure']=[];changes['withdraw_one_guarantee']=x
    x=copy.deepcopy(old);x['cost']['metadataBit']+=7;changes['unused_observation_price_increases']=x
    x=copy.deepcopy(old);x['cost']['layerCount']=1;changes['active_observation_price_decreases']=x
    x=copy.deepcopy(old);x['lower'].pop();changes['one_witness_lost']=x
    x=copy.deepcopy(old);x['stable']=False;changes['snapshot_stability_lost']=x
    x=copy.deepcopy(old);x['scope']['relation_digest']='other-source-same-visible-table';changes['source_identity_changed_no_bridge']=x
    x=copy.deepcopy(old);x['upper'].pop(3);changes['coverage_claim_missing']=x
    ans={k:revise(old,p,orig,x,q) for k,x in changes.items()}
    need((ans['split_one_cover_block']['reused_box_path_structures'],ans['split_one_cover_block']['recomputed_box_path_structures'])==(3,2),'split recheck')
    need(ans['withdraw_one_guarantee']['status']=='UNKNOWN_LOCAL_OBLIGATIONS' and len(ans['withdraw_one_guarantee']['unresolved'])==1,'withdrawal not local')
    need(ans['unused_observation_price_increases']['status']=='RETAINED_OPTIMUM','cost-only rebind')
    need(not ans['active_observation_price_decreases']['lower_transfer']['retained'],'decreased costs cannot transfer lower')
    need(not ans['one_witness_lost']['lower_transfer']['retained'],'lost lower witness cannot transfer')
    need(all(ans[k]['status']=='UNKNOWN_REQUALIFICATION_REQUIRED' for k in ('snapshot_stability_lost','coverage_claim_missing','source_identity_changed_no_bridge')),'bad requalification gate')
    # Tampered cache is rejected. Actual cache can be trusted only on an
    # integrity-verified previous certificate, not arbitrary receipt bytes.
    bad=copy.deepcopy(orig);bad['B0']['paths'][0]['action']='apply-old'
    try:revise(old,p,bad,old,q)
    except ValueError:ans['tampered_cache']='rejected'
    else:raise AssertionError('accepted forged cache')
    return ans
