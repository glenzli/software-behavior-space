"""Frozen Paint relation and known guarded Storybook branch; explicit uncertainties."""
from monitor import *
import hashlib,json,copy
from pathlib import Path
def paint(coarse=False,wrong=False,small=False):
    m=prev.paint(wrong);F=set() if coarse else {'compatible-derived'}
    p={s:R.projected(m,F,s) for s in m['states']}
    def get(mode,project):
        U={project[s] for s in m['states']};B={project[s] for s in m['bad'][mode]}
        E=[(project[e['from']],'step',project[e['to']]) for e in m['edges'][mode].values()]
        return automaton(U,['step'],B,E)
    lo=get('lo',{s:s for s in m['states']});hi=get('hi',p);I=sorted(m['initial']['lo'])
    if small:
        # Two compatible and two incompatible frozen input roots, not an
        # extrapolation of this validation subset.
        a=[s for s in I if m['states'][s]['features']['compatible-derived']][:2];b=[s for s in I if not m['states'][s]['features']['compatible-derived']][:2];I=sorted(a+b)
    sc={s:{'lower':[s],'upper':[p[s]]} for s in I}
    return {'scope':{'case':'Paint '+('stale-declared-policy' if wrong else 'fixed-source-cut-policy'), 'upper_observation':sorted(F),'prior_model':digest(m),
       'boundary':'stable frozen row, pure explicit choice and same-cut suffix; no unmodeled callback, ordinary unique IDs; source checked by predecessor',
       'domain':'four selected roots for independent oracle' if small else 'all 336 archived declared rows',
       'bad':'preserve-and-serve failure','wrong_policy_is_controlled_model':wrong},'lower':lo,'upper':hi,'scenarios':sc}

def story(mode='closed'):
    z=prev.read('local-contracts/results.json')['cases']['story-original']
    need(set(z['evaluability']['joint_inductive_factor_ids'])=={'guard-held','native-reference-held','deferred-above-floor'},'source frame')
    S=['d0','d3','d4'];bad='bad';A=['d3','d4'] if mode=='closed' else ['d3','d4','x']
    L=[];H=[]
    for s in S:
        for a in ('d3','d4'):
            t='d'+str(max(int(s[1:]),int(a[1:])));L.append((s,a,t));H.append((s,a,t))
        if mode=='unknown':
            for t in S+[bad]:H.append((s,'x',t))
        elif mode in ('upper-frame','exact-frame'):
            # Controlled potential new qualification: x is confirmed to
            # preserve the modeled guard/reference, and in exact-frame variant
            # the whole state transform is qualified identity.
            H.append((s,'x',s))
            if mode=='exact-frame':L.append((s,'x',s))
    if mode=='unknown':
        for a in A:
            for t in S+[bad]:H.append((bad,a,t))
        upper=automaton(S+[bad],A,[bad],H)
    else:upper=automaton(S,A,[],H)
    lower=automaton(S,A,[],L)
    return {'scope':{'case':'storybook-known-guarded-callbacks-'+mode,'source_frame_model':z['source_model_digest'],
       'boundary':'same owner, matched workspace, publishing held, plain date revisions, known d3/d4 max effect; compositions only while guarded branch qualified',
       'external':'x unknown writer upper-only and can change guard; not known actual app event' if mode=='unknown' else 'controlled hypothetical new identity upper evidence, not real source result' if mode in ('upper-frame','exact-frame') else 'external action excluded by explicitly declared environment',
       'independent_frame':'relative to separate Paint model only; external writer effects confined to this component are a declared scenario assumption, never inferred from missing observations'},
        'lower':lower,'upper':upper,'scenarios':{'guarded-start':{'lower':['d0'],'upper':['d0']}}}

def nondet_demo():
    # Same input label can have arbitrarily many upper paths; counts of words
    # do not change with edge multiplicity. One known bad branch, one safe.
    A=['a'];S=['s','b','g'];E=[('s','a','g'),('s','a','b')]+[('s','a','g')]*7
    m={'scope':{'case':'controlled-nondeterministic-probability-counterexample','scope':'duplicate records are identified outcome trajectories, no measure'},'lower':automaton(S,A,['b'],E),'upper':automaton(S,A,['b'],E),'scenarios':{'start':{'lower':['s'],'upper':['s']}}}
    return m
