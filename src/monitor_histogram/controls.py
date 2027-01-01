"""Small exact witnesses for distinctions lost by marginal/terminal summaries."""
from ..obligation.machine import need
from . import support


def make(mode,actions,initial,partial,terminal,types,blocked=None,unknown=None):
    return {'mode':mode,'actions':actions,'states':sorted(partial),'initial':initial,
            'rows':{s:{a:row.get(a,[]) for a in actions} for s,row in partial.items()},
            'terminal':terminal,'types':types,'blocked':blocked,'unknown':unknown}


def trace(g,word):
    ids,edges,_=support.prepare(g);states=g['states'];live={s:1 for s in g['initial']}
    for a in word:
        later={}
        for s,n in live.items():
            for i,t in enumerate(states):
                if edges[s][a]&(1<<i):later[t]=later.get(t,0)+n
        live=later
    bits=0
    for s in live:bits|=1<<g['terminal'][s]
    return {'support':bits,'modelPaths':sum(live.values()),'word':list(word)}


def run():
    # Nondeterministic source and quotient: same word supports, not same
    # modeled path multiplicities. Every unavailable branch is sticky.
    ab=['a','b'];typ=['GOOD','BAD','BLOCKED'];sink={'a':['z'],'b':['z']}
    p={'s':{'a':['x','y']},'x':{'b':['t','u']},'y':{'b':['t','u']},'t':{},'u':{},'z':sink}
    terminal={'s':1,'x':1,'y':1,'t':0,'u':1,'z':2}
    full=make('ATTEMPTED_STICKY',ab,['s'],p,terminal,typ,'z')
    q={'s':{'a':['p']},'p':{'b':['t','u']},'t':{},'u':{},'z':sink}
    quotient=make('ATTEMPTED_STICKY',ab,['s'],q,{'s':1,'p':1,'t':0,'u':1,'z':2},typ,'z')
    f=support.run(full,2);v=support.run(quotient,2)
    need(support.verify(full,2,f) and support.verify(quotient,2,v) and f['histogram']==v['histogram'],'HIST_ND_CONTROL')
    x,y=trace(full,ab),trace(quotient,ab)
    need((x['support'],x['modelPaths'],y['support'],y['modelPaths'])==(3,4,3,2),'HIST_ND_PATH_COUNTS')
    nd={'sourceWord':x,'quotientWord':y,'distinctWordCount':1,'allAttemptedHistogram':f['histogram'],
        'queryGood':support.queries(f['histogram'],3,1),'fullModelPaths':f['modelPaths'],'quotientModelPaths':v['modelPaths']}
    # One branch blocks earlier; cannot drop it when checking universal.
    broken={**p,'x':{'b':['t']},'y':{}}
    g=make('ATTEMPTED_STICKY',ab,['s'],broken,terminal,typ,'z');w=trace(g,ab)
    need(w['support']==5,'HIST_BLOCKED_BRANCH_LOST')
    block={'word':w,'queryGood':support.queries([[w['support'],1]],3,1)}
    # Unknown remains a sticky analysis mark, never collapsed to absence or
    # known good. This bracket is conditional on the declared support model.
    u=make('ATTEMPTED_STICKY',ab,['s'],{'s':{'a':['t','u'],'b':['u']},'t':{},
           'u':{'a':['u'],'b':['u']},'z':sink},{'s':1,'t':0,'u':3,'z':2},['GOOD','BAD','BLOCKED','UNKNOWN'],'z','u')
    ur=support.run(u,1);need(support.verify(u,1,ur),'HIST_UNKNOWN_CONTROL')
    unknown={'histogram':ur['histogram'],'queryGood':support.queries(ur['histogram'],4,1,8)}
    need(unknown['queryGood']=={'existential':[1,2],'allNonempty':[0,2]},'HIST_UNKNOWN_BRACKET')
    # Type order 00,01,10,11. Separate marginal supports both {0,1}.
    left,right=[[9,1]],[[6,1]]
    marg0,marg1=[support.queries(z,4,mask) for z in (left,right) for mask in (10,)],[support.queries(z,4,mask) for z in (left,right) for mask in (12,)]
    need(marg0[0]==marg0[1] and marg1[0]==marg1[1],'HIST_MARGINALS_CONTROL')
    conj=[support.queries(z,4,8) for z in (left,right)];need(conj[0]['existential']!=conj[1]['existential'],'HIST_JOINT_CONTROL')
    dh0,dh1=[[1,1],[8,1]],[[2,1],[4,1]]
    need(all(support.queries(dh0,4,m)==support.queries(dh1,4,m) for m in (10,12))
         and support.queries(dh0,4,8)!=support.queries(dh1,4,8),'HIST_JOINT_AGGREGATE_CONTROL')
    # Same terminal histogram now, distinguish which *word* may append c.
    pp={'s':{'a':['x'],'b':['y']},'x':{'c':['t']},'y':{},'t':{}}
    qq={**pp,'s':{'a':['y'],'b':['x']}}
    ts={'s':0,'x':0,'y':1,'t':0};abc=['a','b','c']
    a=make('RETAINED_DETERMINISTIC',abc,['s'],pp,ts,['zero','one'])
    b=make('RETAINED_DETERMINISTIC',abc,['s'],qq,ts,['zero','one'])
    h1,h2=support.run(a,1),support.run(b,1);late1,late2=trace(a,['a','c']),trace(b,['a','c'])
    need(h1['histogram']==h2['histogram'] and late1['support']!=late2['support'],'HIST_NONCOMPOSITION_CONTROL')
    w0,w1=1,2;single=1;both=3
    need(bool((w0|w1)&single) and not all(v&single for v in (w0,w1))
         and all(v&both for v in (w0,w1)) and not (w0&w1),'HIST_WORLD_ALIGNMENT')
    return {'nondeterministicPathsVsWords':nd,'stickyBlockedBranch':block,'explicitUnknown':unknown,
            'marginalJoint':{'sameMarginalSupport':True,'nondeterministicConjunction':conj,
                             'sameDeterministicMarginalCounts':True,'deterministicConjunction':[support.queries(dh0,4,8),support.queries(dh1,4,8)]},
            'notCompositional':{'sameHistogram':h1['histogram'],'firstAC':late1,'secondAC':late2},
            'worldAlignment':{'unionHasGoodButNotEveryWorld':{'world0':1,'world1':2,'good':1,'unionExists':True,'commonExists':False},
                              'noCommonTerminalTypeButCommonWord':{'world0':1,'world1':2,'good':3,'commonExists':True,'sharedType':False}}}
