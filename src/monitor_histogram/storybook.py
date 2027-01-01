"""Check a supplied holder-age-labelled quotient on fixed archived lower policy."""
from ..feedback.runtime import ROOT,canonical,digest,sha
from ..obligation.machine import need
from ..environment import check,policy
from ..word_delta import admission as prior
from ..enforcement.domain import census
from scripts.evaluate import documents

DELTA='experiments/word-delta/receipts/proof.json'
PINS={prior.FRESH:prior.PINS[prior.FRESH],prior.LEDGER:prior.PINS[prior.LEDGER],
      DELTA:'2c85f79fb996c1bd983419d70d33752728bd37f6b12a2b99c2cf59068c90f3e0'}
TYPES=[f'{k:04b}' for k in range(16)]


def admitted():
    for name,h in PINS.items():need(sha((ROOT/name).read_bytes())==h,'MONITOR_SOURCE_PIN_DRIFT')
    doc=documents(ROOT/prior.FRESH,8388608);delta=documents(ROOT/DELTA,262144)
    need(delta['seal']==digest({k:v for k,v in delta.items() if k!='seal'}) and delta['scope']['newSeal']==doc['seal']
         and delta['bounds']['newExactOnAdmittedDriver']==960 and delta['liveRuntime']=='UNKNOWN','MONITOR_DELTA_SCOPE')
    table,arena=prior._staged(doc,4)
    need(check.verify(arena,doc['solution']) and doc['solution']['status']=='SAT' and doc['solution']['lower']['stable']
         and doc['solution']['lower']==doc['solution']['upper'],'MONITOR_PRIOR_LOWER')
    mask=doc['solution']['lower']['layers'][-1];paths,error=policy._reachable(arena,mask)
    need(error is None and paths.keys()==mask.keys()==arena['rows'].keys() and len(mask)==9,'MONITOR_POLICY_DOMAIN')
    obs={s['id']:s['values'] for s in table['states']};need(set(obs)==set(mask),'MONITOR_STATE_DOMAIN')
    scope={'authority':'ARCHIVED_FIXED_SAFE_LOWER_POLICY_ANALYSIS_ONLY','sourceSeal':doc['seal'],'deltaSeal':delta['seal'],
           'clock':doc['contract']['steps'],'request':doc['request'],'arenaRef':digest(arena),'policyRef':digest(mask),
           'view':'holder and age at admitted boundary, analysis metadata not newly qualified runtime readout',
           'monitorBits':['ever_two','ever_A_age1','terminal_A_present','terminal_B_present'],
           'wordMode':'only retained deterministic driver label continuations; absent attempted words not legal success',
           'liveRuntime':'UNKNOWN','mayPromoteLive':False}
    return doc,arena,mask,obs,scope


def _view(values):return sorted([[r['holder'],r['age']] for r in values['live']])
def _birth(values):return sorted([[r['holder'],r['age'],r['birth']] for r in values['live']])


def model(arena,mask,obs):
    views={s:_view(v) for s,v in obs.items()}
    rows={s:{a:arena['rows'][s][a]['to'] for a in mask[s]} for s in mask}
    need(all(arena['rows'][s][a]['kind']=='pass' for s in rows for a in mask[s]),'MONITOR_UNKNOWN_SELECTED')
    return {'initial':arena['initial'],'actions':arena['actions'],'rows':rows,'view':views,'required':arena['required']}


def quotient(full,classes):
    """Check exact labelled successor congruence; not a refinement search."""
    rows,views=full['rows'],full['view']
    need(type(classes) is list and all(type(c) is list and c for c in classes),'MONITOR_PARTITION')
    flat=[s for c in classes for s in c]
    need(len(flat)==len(set(flat))==len(rows) and set(flat)==set(rows),'MONITOR_PARTITION_COVERAGE')
    q={s:f'q{i}' for i,C in enumerate(classes) for s in C};Q,V,R={},{},{}
    for k,C in enumerate(classes):
        c=f'q{k}';s=C[0];V[c]=views[s];R[c]=full['required'][s];signature={a:q[t] for a,t in rows[s].items()}
        need(all(canonical(views[x])==canonical(V[c]) and full['required'][x]==R[c] and {a:q[t] for a,t in rows[x].items()}==signature for x in C),
             'MONITOR_NOT_LABELLED_CONGRUENCE')
        Q[c]=signature
    return {'initial':q[full['initial']],'actions':full['actions'],'rows':Q,'view':V,'required':R},q


def step(memory,view):return memory|int(len(view)==2)|(int(['A',1] in view)<<1)
def terminal(memory,view):
    holders={x[0] for x in view}
    return memory|(int('A' in holders)<<2)|(int('B' in holders)<<3)


def graph(model):
    # Product carries all four possible history-bit residues. Unreachable
    # combinations never enter counts; no state observation is given to a gate.
    rows,views=model['rows'],model['view'];name=lambda s,m:f'{s}:m{m}'
    edges={};types={}
    for s in sorted(rows):
        for m in range(4):
            key=name(s,m);types[key]=terminal(m,views[s]);edges[key]={}
            for a in model['actions']:
                t=rows[s].get(a);edges[key][a]=[] if t is None else [name(t,step(m,views[t]))]
    start=name(model['initial'],step(0,views[model['initial']]))
    return {'mode':'RETAINED_DETERMINISTIC','actions':model['actions'],'states':sorted(edges),'initial':[start],
            'rows':edges,'terminal':types,'types':TYPES,'blocked':None,'unknown':None}


def distinctions(doc,arena,obs,classes,graph,receipt):
    endpoint={s:0 for s in obs}
    for node,n in receipt['pathLayers'][-1]:endpoint[node.split(':m',1)[0]]+=n
    conflicts=[]
    for C in classes:
        if len({canonical(_birth(obs[s])) for s in C})>1:
            conflicts.append({'block':C,'view':_view(obs[C[0]]),'endpointWordCounts':{s:endpoint[s] for s in C}})
    need(len(conflicts)==2 and all(n>0 for c in conflicts for n in c['endpointWordCounts'].values())
         and len({canonical(_birth(v)) for v in obs.values()})==9,'MONITOR_BIRTH_DISTINCTION')
    p={r['stateId']:r for r in doc['product']['rows'] if r['actionId']=='abort-A'};x,y=p['state_4'],p['state_5']
    v4,v5=_view(obs['state_4']),_view(obs['state_5'])
    need(obs['state_4']['base']==obs['state_5']['base'] and {h for h,a in v4}=={h for h,a in v5}
         and v4!=v5 and canonical(x['journal'][0]['sourceCell'])==canonical(y['journal'][0]['sourceCell'])
         and x['outcome']['kind']==y['outcome']['kind']=='return' and not x['outcome']['breach']
         and y['outcome']['reason']=='DEADLINE_EXCEEDED' and arena['rows']['state_5']['abort-A']['kind']=='bad',
         'MONITOR_DEADLINE_CONTEXT')
    return {'birthConflicts':conflicts,'birthViewDistinctStates':9,
            'sameSourceAbortA':{'state_4':{'view':v4,'verdict':'PASS'},'state_5':{'view':v5,'verdict':'DEADLINE_EXCEEDED'}},
            'oldPrunedRowIsNotQualifiedRelaxedSuccessor':True,'runtimeReadAuthorityEstablished':False}


def reference(arena,mask):
    return census(arena,4,mask)['safe']
