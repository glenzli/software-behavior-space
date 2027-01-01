from recertify import *
def paint_cancel_loss():
    a=F.paint('intercept',True,True,True);b=copy.deepcopy(a)
    del b['edges']['lo']['proposed-cancel']
    b['scope']={**b['scope'],'change':'controlled removal of cancel lower qualification; upper response remains; no actual source regression asserted'}
    return a,b
def paint_ownership():
    return F.paint('intercept',True),F.paint('no-intercept',True)
def story_early(stage=12):
    a=F.story(True);b=copy.deepcopy(a)
    for s in b['states']:
        if s.startswith(str(stage)+':'):S.add(b,'earlier-writer:'+s,s,'external','bad',False)
    b['scope']={**b['scope'],'change':'controlled new upper-only external effect possible at stage '+str(stage)+'; not observed real writer'}
    return a,b
def story_exclude_writer():
    a=F.story(True);b=copy.deepcopy(a)
    for k in list(b['edges']['hi']):
        if b['edges']['hi'][k]['action']=='external':del b['edges']['hi'][k]
    b['scope']={**b['scope'],'change':'hypothetical qualified environmental exclusion of x; cannot obtain by deleting from model without proof'}
    return a,b
def rust_mode(mode):
    _,G,_,_=F.F8.rust_global(mode);A={e['label'] for e in G['edges']['hi'].values()}
    return F.converted(G,[],A,lambda k,e:e['label'],{'case':'controlled protocol variant over exact historical owned source','mode':mode,'control_contract':'all events uncontrollable; no newly assumed gate'})
def rust_protection():
    return rust_mode('stale-prepare'),rust_mode('recheck')
def rust_remove_clear(required=False):
    a=F.rust();b=copy.deepcopy(a)
    if required:
        s=a['initial']['hi'][0]
        for m in (a,b):m['groups'][s]=[['A-clear']]
    for mode in ('lo','hi'):
        for k in list(b['edges'][mode]):
            if b['edges'][mode][k]['action']=='A-clear':del b['edges'][mode][k]
    b['scope']={**b['scope'],'change':'controlled action feature removal; upper and lower A-clear disappear; no installed source modification'}
    return a,b
def scope_root():
    a=F.rust();s=a['initial']['hi'][0];G,_=S.compile_model(a);t=next(iter(G['lo'][s,'A-clear']))
    # Both source-derived starts qualified; new version narrows admitted
    # initial scope without changing transition or safety semantics.
    a['initial']['lo']=a['initial']['hi']=sorted([s,t])
    b=copy.deepcopy(a);b['initial']['lo']=b['initial']['hi']=[t]
    b['scope']={**b['scope'],'change':'only already-A-inactive allowed as root'}
    return a,b
def tagged(m,n,changes=None):
    M=S.blank([str(i)+':'+s for i in range(n) for s in (m if not changes or i not in changes else changes[i])['states']],m['ctl'],m['env'],
                {'controlled':'disjoint independent query instances, no product/global interleaving claim','parent':digest(m),'instances':n,'changed':sorted(changes or {})})
    for i in range(n):
        x=changes[i] if changes and i in changes else m;ident=lambda s:str(i)+':'+s
        need(x['ctl']==m['ctl'] and x['env']==m['env'] and set(x['goals'])==set(m['goals']),'tagged common schema')
        for k in ('initial','bad'):
            for mode in ('lo','hi'):M[k][mode]+=list(map(ident,x[k][mode]))
        for k,e in x['edges']['hi'].items():S.add(M,ident(k),ident(e['from']),e['action'],ident(e['to']),k in x['edges']['lo'])
        for s,G in x['groups'].items():M['groups'][ident(s)]=copy.deepcopy(G)
        for k,T in x['goals'].items():M['goals'].setdefault(k,[]).extend(map(ident,T))
    for k in ('initial','bad'):
        for mode in ('lo','hi'):M[k][mode]=sorted(M[k][mode])
    return M
def chain(n):
    a=S.blank([str(i) for i in range(n)],[],['step'],{'controlled':'predecessor propagation chain'})
    a['initial']['lo']=a['initial']['hi']=['0']
    for i in range(n-1):S.add(a,str(i),str(i),'step',str(i+1))
    b=copy.deepcopy(a);b['bad']['lo']=b['bad']['hi']=[str(n-1)]
    return a,b
def refined(m):
    states=[s+'|'+str(i) for s in m['states'] for i in (0,1)];alpha={s:s.rsplit('|',1)[0] for s in states}
    z=S.blank(states,m['ctl'],m['env'],{'controlled':'split each qualified state by irrelevant stable bit, no behavior change','source_model':digest(m)})
    for k in ('initial','bad'):
        for mode in ('lo','hi'):z[k][mode]=sorted(s for s in states if alpha[s] in m[k][mode])
    for i in (0,1):
        for k,e in m['edges']['hi'].items():S.add(z,k+'|'+str(i),e['from']+'|'+str(i),e['action'],e['to']+'|'+str(i),k in m['edges']['lo'])
    z['groups']={s:m['groups'][alpha[s]] for s in states if alpha[s] in m['groups']}
    z['goals']={k:[s for s in states if alpha[s] in T] for k,T in m['goals'].items()}
    if m['available'] is not None:z['available']={s:m['available'].get(alpha[s],[]) for s in states}
    return z,alpha
def macro():
    _,a=chain(3);b=S.blank(['0','2'],[],['macro'],{'controlled':'one macro comprises two old steps; no unit-step simulation'})
    b['initial']['lo']=b['initial']['hi']=['0'];b['bad']['lo']=b['bad']['hi']=['2'];S.add(b,'m','0','macro','2')
    return a,b
def lower_remove():
    b=F.lower_availability();a=copy.deepcopy(b);a['edges']['lo']['unknown']=a['edges']['hi']['unknown'];a['scope']={'controlled':'qualified lower availability hypothetical'}
    return a,b
def node_edit():
    a,b=chain(5)
    a['bad']['lo']=a['bad']['hi']=[];b=copy.deepcopy(a)
    b['states']=sorted(b['states']+['new-bad']);b['bad']['hi']=['new-bad']
    S.add(b,'new','4','step','new-bad',False)
    return a,b
def random_edit(seed):
    import random
    r=random.Random(seed);a=F.random_case(seed+20277);b=copy.deepcopy(a);k=seed%8
    if k==0:
        S.add(b,'added',r.choice(b['states']),r.choice(b['ctl']+b['env']),r.choice(b['states']),r.random()<.5)
    if k==1 and b['edges']['hi']:
        i=r.choice(sorted(b['edges']['hi']));del b['edges']['hi'][i];b['edges']['lo'].pop(i,None)
    if k==2 and b['edges']['lo']:del b['edges']['lo'][r.choice(sorted(b['edges']['lo']))]
    if k==3:
        s=r.choice(b['states']);b['bad']['hi']=sorted(set(b['bad']['hi'])|{s})
    if k==4:
        s=r.choice(b['states']);b['groups'][s]=[['a','b']]
    if k==5:
        b['ctl']=['a'];b['env']=['b','x']
    if k==6:
        if b['goals']:b['goals']['goal']=sorted(set(b['goals']['goal'])|{r.choice(b['states'])})
        else:b['goals']={'goal':[r.choice(b['states'])]}
    if k==7:
        s=r.choice(b['states']);b['initial']['hi']=sorted(set(b['initial']['hi'])|{s})
    return a,b
