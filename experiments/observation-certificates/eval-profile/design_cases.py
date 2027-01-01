"""Independent coarse specifications, then bridge accepted source relation slices."""
import sys,hashlib,copy
from pathlib import Path
from logic import need,digest
ARCH=Path.home()/'lab/code-formalization/experiments/observation-certificates'
MM=ARCH/'may-must-refinement'
PINS={'refinement.py':'4a55ccb61dacf1b2da0f3180ec13b12ad74f843a98731c8a357ef4a88b497396',
      'fixtures.py':'64c14d68991556f128f406a7c29f11bdb22731b0a42cc5019a2c59d91b2d6543',
      'certificates.json':'fe4a709388cc409e94b362d4116fd035cc68ccc6797def9323b929ce939fd87d',
      'results.json':'2d2d3a9fd58c33de2e08428813287c1f9acdc175131c5b8faa8af4d8dcf1b2fe'}
def prior():
    for f,h in PINS.items():need(hashlib.sha256((MM/f).read_bytes()).hexdigest()==h,'prior source relation/checker pin changed')
    sys.path.insert(0,str(MM))
    import fixtures as src
    return src

def coarse_redo(observe_effect=False):
    # Authored as a mathematical design contract independent of implementation.
    # At each advance, reduce remaining count, completion rank zero.
    S=[str(i) for i in range(4)];E={s:([['advance',str(int(s)-1)]] if s!='0' else []) for s in S}
    return {'scope':{'design_id':'bounded redo remaining-count','revision':'design-effect' if observe_effect else 'design-physical',
       'meaning':'physical cursor progress, no promise of successful clone or real app time; internal stutter allowed only if separately ranked',
       'observation':'event forbidden on throw' if observe_effect else 'clone outcome/effect intentionally outside this coarse design'},
       'states':S,'initial':S,'bad':[],'goal':['0'],'edges':E,'rank':{s:int(s) for s in S}}

def redo(mode,observe_effect=False,missing=None):
    src=prior();m,p=src.story(mode)
    C=copy.deepcopy(m);C['scope']={**m['scope'],'new_bridge_test':'coarse design first; reusing archived local relation'}
    def label(s,t):
        if s==t:return 'intrinsic-stutter'
        return 'advance:event' if C['states'][t]['last_result']=='throw1' else 'advance:quiet'
    C['edges']={k:{s:[[label(s,t),t] for t in v] for s,v in C['edges'][k].items()} for k in ('lo','hi')}
    D=coarse_redo(observe_effect)
    ef={l:('tau' if l=='intrinsic-stutter' else 'event-forbidden' if observe_effect and l=='advance:event' else 'advance')
        for l in {z for es in C['edges']['hi'].values() for z,_ in es}}
    a={s:str(v['remaining']) for s,v in C['states'].items()}
    B={'alpha':a,'effects':ef,'tau_rank':{s:0 for s in a}}
    if missing=='initial-map':
        B['alpha'][next(iter(C['initial']['hi']))]=None
    elif missing=='effect-map':
        B['effects']['advance:event']=None
    return D,C,B

def stutter_implementation():
    D,m,B0=redo('redo')
    # New controlled implementation: before each actual source helper call,
    # one internal bookkeeping transition. This wrapper is not a production
    # change. Its internal state does not affect source record semantics.
    def node(s,k):return s+':'+k
    S={node(s,k):{**v,'internal_phase':k} for s,v in m['states'].items() for k in ('prepare','apply')}
    C={'scope':{**m['scope'],'wrapper':'synthetic silent bookkeeping step before each returning actual source helper action'},
       'states':S,'initial':{k:[node(s,'prepare') for s in m['initial'][k]] for k in ['lo','hi']},
       **{a:{k:[node(s,phase) for s in m[a][k] for phase in ('prepare','apply')] for k in ('lo','hi')} for a in ('goal','bad','diverge')}}
    E={}
    for k in ('lo','hi'):
        E[k]={}
        for s in m['states']:
            E[k][node(s,'prepare')]=[] if s in m['goal']['lo'] else [['bookkeeping',node(s,'apply')]]
            E[k][node(s,'apply')]=[[l,node(t,'prepare')] for l,t in m['edges'][k][s]]
    C['edges']=E
    B={'alpha':{node(s,k):v for s,v in B0['alpha'].items() for k in ('prepare','apply')},'effects':{**B0['effects'],'bookkeeping':'tau'},
       'tau_rank':{s:(1 if v['internal_phase']=='prepare' and not v['top'] else 0) for s,v in S.items()}}
    return D,C,B

def paint_design(fine):
    # Authored coarse phase protocol independent of implementation.
    S=['choose','selected','end','bad']
    return {'scope':{'design_id':'two-stage paint admitted suffix','revision':'with-independent-predicate' if fine else 'phase-only',
                     'meaning':'phase workflow and terminal step; includes guard correctness only if fine independently reflects bad source predicate'},
            'states':S,'initial':['choose'],'bad':['bad'] if fine else [],
            'goal':['end'],'edges':{'choose':[['choose-action','selected']],'selected':[['execute-suffix','end']],'end':[],'bad':[]},
            'rank':{'choose':2,'selected':1,'end':0,'bad':0}}

def paint(wrong=False,fine=True):
    src=prior();m,p=src.paint(wrong);D=paint_design(fine)
    C=copy.deepcopy(m)
    C['edges']={k:{s:[['pick' if m['states'][s]['phase']=='choose' else 'suffix',t] for t in ts] for s,ts in m['edges'][k].items()} for k in ('lo','hi')}
    a={s:('choose' if v['phase']=='choose' else 'selected' if v['phase']=='suffix' else 'bad' if fine and not v['meets_independent_requirement'] else 'end') for s,v in m['states'].items()}
    B={'alpha':a,'effects':{'pick':'choose-action','suffix':'execute-suffix'},'tau_rank':{s:0 for s in a}}
    return D,C,B

def cases():
    return {'redo-design-source':redo('redo'),
            'redo-design-refined-bookkeeping':stutter_implementation(),
            'redo-design-possible-infinite-stutter':redo('partial-stutter'),
            'redo-design-missing-availability':redo('partial-availability'),
            'redo-design-possible-nonreturn':redo('partial-divergence'),
            'redo-design-stronger-success-requirement':redo('successful-output'),
            'redo-design-explicit-effect-requirement':redo('redo',observe_effect=True),
            'redo-design-missing-identity-map':redo('redo',missing='initial-map'),
            'redo-design-missing-effect-map':redo('redo',missing='effect-map'),
            'paint-fine-design-admitted':paint(False,True),
            'paint-fine-design-stale':paint(True,True),
            'paint-phase-design-stale-more-demanding-property':paint(True,False)}
