from supervisor import *
F8=C.F8;prev=C.prev
def converted(G,ctl,env,lab,scope):
    m=blank(G['states'],ctl,env,{'source':G['scope'],'prior':digest(G),**scope})
    for k in ('initial','bad'):
        for mode in ('lo','hi'):m[k][mode]=sorted(G[k][mode])
    for k,e in G['edges']['hi'].items():add(m,k,e['from'],lab(k,e),e['to'],k in G['edges']['lo'])
    return m
def paint(ownership='intercept',demand=False,coaccess_goal=False,cancel=False,strict=False):
    _,G,_,_=F8.paint_frame('stale')
    # Both apply-direct and captured apply share one executable action label.
    # Interception is a proposed seam, not existing source ability.
    ctl=['capture','apply'] if ownership=='intercept' else ['capture']
    env=['foreign'] if ownership=='intercept' else ['foreign','apply']
    m=converted(G,ctl,env,lambda k,e:'apply' if k.startswith('apply-') else k,
       {'case':'Paint archived callback witness','control_contract':'proposed distinguishable pre-effect apply gate' if ownership=='intercept' else 'no independently enforceable apply seam (callback and captured apply uncontrollable)',
        'scope_note':'historical reentry prefix ab→abc→ba; policy synthesis does not modify source; source callback not inferred controllable; new cancel is a proposed edge only'})
    if not strict:
        m['bad']['hi']=m['bad']['lo']=['lost']
    if demand:m['groups']['idle']=[['capture']]
    if cancel:
        need(ownership=='intercept','cancel needs gate')
        m['states']=sorted(m['states']+['cancelled']);m['ctl']=sorted(m['ctl']+['cancel'])
        add(m,'proposed-cancel','edited-stale','cancel','cancelled',True)
    if coaccess_goal:m['goals']={'complete-or-cancel':['done']+(['cancelled'] if cancel else [])}
    return m
def rust():
    _,G,_,_=F8.rust_global('unrestricted')
    return converted(G,['A-clear','B-clear'],['A-true','B-true'],lambda k,e:e['label'],
       {'case':'two historical source-owned pure transforms, independent unrestricted controlled wrapper',
        'control_contract':'external per-owner clear request is disableable at action boundary; true requests uncontrollable harmless; optional dynamic constraint not an installed source guard',
        'objective':'at least one of two owners retains active flags'})
def story(required=False):
    G=prev.story_guard(20)
    m=converted(G,['deliver3','deliver4'],['external'],lambda k,e:'external' if e['label']=='external-unqualified' else k.rsplit(':',1)[-1],
       {'case':'first20 known guarded deliveries, upper-only unqualified writer after N','control_contract':'known delivery scheduling assumed controllable; unknown writer uncontrollable and not actual observed event; finite horizon counts admitted steps, no wall clock'})
    if required:
        m['groups']={s:[['deliver3','deliver4']] for s in m['states'] if s!='bad' and int(s.split(':')[0])<20}
    return m
def coaccess_control(known=True):
    m=blank(['s','t'],['go'],['wait'],{'controlled':'safe eventual reachability vs lower existence and adversarial scheduling'})
    m['initial']['lo']=m['initial']['hi']=['s'];add(m,'go','s','go','t',known);add(m,'wait','s','wait','s',True);m['goals']={'target':['t']}
    return m
def action_indivisible():
    m=blank(['s','g','b'],['a'],[],{'controlled':'one controllable action with nondeterministic upper branches; deleting one edge is not an action gate'})
    m['initial']['lo']=m['initial']['hi']=['s'];m['bad']['lo']=m['bad']['hi']=['b'];m['groups']={'s':[['a']]}
    add(m,'a-good','s','a','g',True);add(m,'a-bad','s','a','b',False)
    return m
def lower_availability():
    m=blank(['a','b','t'],['go'],[],{'controlled':'same abstract observation; one representative has lower availability, one only upper possible'})
    m['initial']['lo']=m['initial']['hi']=['a','b']
    add(m,'known','a','go','t',True);add(m,'unknown','b','go','t',False);m['groups']={'a':[['go']],'b':[['go']]}
    return m
def random_case(seed):
    import random
    r=random.Random(seed);S=[str(i) for i in range(r.randint(2,4))];m=blank(S,['a','b'],['x'],{'controlled':'seeded partial safety game','seed':seed})
    m['initial']['lo']=m['initial']['hi']=['0'];m['bad']['hi']=[s for s in S if r.random()<.24];m['bad']['lo']=[s for s in m['bad']['hi'] if r.random()<.5]
    for i in range(r.randint(4,12)):add(m,str(i),r.choice(S),r.choice(m['ctl']+m['env']),r.choice(S),r.random()<.7)
    for s in S:
        if r.random()<.35:m['groups'][s]=[r.choice([['a','b'],['a'],['b','x']])]
    if r.random()<.45:m['goals']={'goal':[s for s in S if r.random()<.4]}
    return m

def rust_persistent_protocol():
    Q,_=C.rust();W=['atomic-invalidate','recheck'];A=sorted({e['label'] for e in Q['edges']['hi'].values()})
    def id(w,s):return w+':'+s
    m=blank([id(w,s) for w in W for s in Q['states']],[],A,
       {'case':'qualification-aware controlled Rust protocol disjunction','source':Q['scope'],'guarded_prior':digest(Q),
        'scope_note':'conditional on actual fixed protocol in {recheck, atomic-invalidate}, no additional disabling ability granted; all labeled actions uncontrollable'})
    for mode in ('lo','hi'):
        for k in ('initial','bad'):
            m[k][mode]=sorted(id(w,s) for w in W for s,v in Q[k][mode].items() if v&C.bits(Q,[w]))
    for w in W:
        b=C.bits(Q,[w])
        for i,e in Q['edges']['hi'].items():
            if e['mask']&b:add(m,w+':'+i,id(w,e['from']),e['label'],id(w,e['to']),i in Q['edges']['lo'] and bool(Q['edges']['lo'][i]['mask']&b))
    return m,{s:s.split(':')[1] for s in m['states']}
