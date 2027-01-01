"""Profile refinements of already-qualified controlled source families."""
from pathlib import Path
import hashlib,json
from logic import *
ARCH=Path.home()/'lab/code-formalization/experiments/observation-certificates'
PINS={'evidence-planner/plans.json':'4894fff1808bc9b98d9ba5d305a4d399e62439ba13f2a429b7381628bdc0a5d9',
'evidence-planner/results.json':'73edfb631c74b32b50fcb5291c509483eee17599eed44c167d1111c73ec8a2b3',
'local-contracts/certificates.json':'0585a854b44a3378584aebd2c64c5151727c39c3fd93087e85bb97039b91e046',
'local-contracts/results.json':'6ac23e76366946a12ca629046cdb75909420e0acc8c8e6ba35f1f38900f6eba3'}
def read(f):
    p=ARCH/f
    if not p.is_file() and f.startswith('local-contracts/'):p=Path('/tmp/sbs-local-contracts.C2PLWRYs')/p.name
    b=p.read_bytes();need(hashlib.sha256(b).hexdigest()==PINS[f],'upstream certificate drift');return json.loads(b)

def source_profiles():
    prior=read('evidence-planner/plans.json');res=read('evidence-planner/results.json');out={}
    for n in ['paint','storybook','rust','wave','stable-weak','coverage-weak','effect-unknown']:
        m=prior[n]['model'];need(digest(m)==res['cases'][n]['model_digest'],'source family identity')
        H=[h['id'] for h in m['worlds']];P=m['probes'];truth={h:{} for h in H};O=[];scope=m['scope']
        def add(id,text,fn):
            O.append({'id':id,'question':text,'qualification':'controlled family semantic truth only; not production coverage'})
            for h in H:truth[h][id]=bool(fn(h))
        def same(h,ps):return all(p['responses'][h]==p['responses']['base'] for p in ps)
        if n=='paint':
            for b in sorted({p['input']['box'] for p in P}):
                ps=[p for p in P if p['input']['box']==b]
                # Scope: whole listed source model block, probe truth obtained
                # from all its frozen listed points in the *controlled family*.
                add(b,f'{b}: all declared block point verdicts agree with original action predicate',lambda h,ps=ps:same(h,ps))
        elif n=='storybook':
            for b in sorted({p['input']['box'] for p in P}):
                for ch in ('return','clear'):
                    ps=[p for p in P if p['input']['box']==b and p['input']['channel']==ch]
                    need(ps,'effect channel not covered')
                    add(b+':'+ch,f'{b}: all declared {ch} observations match source relation',lambda h,ps=ps:same(h,ps))
        elif n=='rust':
            ps=[p for p in P if p['input']['channel']=='whole-record']
            for f in ['present','enabled','bypassed','amount_percent','model']:
                # These are exact for the prior finite family of symbolic
                # postcondition modifications (one designated field); the
                # full-record channels include a representative exposing each.
                add(f,'whole-record response field '+f+' matches baseline on all declared probe representatives',lambda h,f=f:all(p['responses'][h][0][f]==p['responses']['base'][0][f] for p in ps))
        elif n=='wave':
            bounds=scope['candidate_bounds']
            for i,f in enumerate(['threshold','attack','release']):
                for j,e in enumerate(['lo','hi']):
                    add(f+':'+e,'signed/unsigned typed primitive interval endpoint unchanged from fixed baseline',
                        lambda h,i=i,j=j:bounds[h][i][j]==bounds['base'][i][j])
        else:
            add('target','the declared controlled coverage/stability/effect fact',lambda h:next(w['goal']=='matches-declared-contract' for w in m['worlds'] if w['id']==h))
        # Original one-label task in the last experiment is conjunction of these
        # property labels (for controls, the single target label).
        for w in m['worlds']:
            h=w['id'];need(all(truth[h].values())==(w['goal']=='matches-declared-contract'),'profile not aligned with prior controlled semantics')
        out[n]={'scope':{'previous_family_digest':digest(m),'source':scope,'comparison':'only inside same fixed controlled candidate family',
                           'qualification':'no live probe, actual app fault family incomplete unless independently established'},
                'worlds':H,'obligations':O,'probes':P,'truth':truth}
    return out

def contrived():
    def build(name,table,channels):
        H=sorted(table);O=sorted(set(next(iter(table.values()))))
        return {'scope':{'case':name,'kind':'explicit finite controlled profile only'},'worlds':H,
                'obligations':[{'id':o,'question':o,'qualification':'controlled'} for o in O],'truth':table,
                'probes':[{'id':id,'cost':1,'responses':r} for id,r in channels.items()]}
    T={f'{a}{b}':{'A':bool(a),'B':bool(b)} for a,b in product((0,1),repeat=2)}
    revealA={h:[h[0]] for h in T};revealB={h:[h[1]] for h in T}
    # One nondeterministic observation guarantees SOME obligation is resolved,
    # but it does not guarantee the same named one across all replies.
    branch={'00':['Aonly','Bonly'],'10':['Aonly'],'01':['Bonly'],'11':['both']}
    # Aonly means the first candidate coordinate remains ambiguous; retained
    # label B definite. Labels chosen here arbitrarily, no probability.
    q={h:['unknown',h] for h in T}
    return {'branch-dependent-gain':build('branch-dependent-gain',T,{'varying':branch,'optional':q}),
           'incomparable-fields':build('incomparable-fields',T,{'read-A':revealA,'read-B':revealB}),
           'parity-memory':build('parity-memory',T,{'parity':{h:[str(int(h[0])^int(h[1]))] for h in T},
                                                     'constant':{h:['same'] for h in T},'read-A':revealA})}

def certified_factor_profiles():
    prior=read('local-contracts/certificates.json');r=read('local-contracts/results.json')
    out={}
    for name,c in prior['cases'].items():
        z=r['cases'][name];need(digest(c)==z['certificate_digest'],'factor certificate hash')
        req={i:[] for i in z['evaluability']['by_factor']}
        for a,ps in c['obligations'].items():
            for i,q in ps.items():req[i].append([q['rely']] if q['status']=='PROVED_LOCAL' else [])
        # Omitted action/factor pairs were verified physical-frame pairs in
        # previous certificate, not unknown or assumed true here.
        K,rounds=closed_factors(req)
        need(K==z['evaluability']['joint_inductive_factor_ids'],'closed factor replay')
        out[name]={'scope':z['scope']['case'],'source_model_digest':z['source_model_digest'],
                   'jointly_inductive':K,'dependency_removal_rounds':rounds,
                   'other_obligations':{i:{'status':q['status'],'blocked_relies':q['relies_on_unclosed_factors'],
                       'actions_lower_refuted':q['lower_refutation_actions'],
                       'unresolved':[{k:v for k,v in u.items() if k!='witness'} for u in q['unresolved_action_obligations']]} for i,q in z['evaluability']['by_factor'].items() if i not in K}}
    return out
