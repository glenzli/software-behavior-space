"""Named witnesses for threshold vs path and scope boundaries."""
from ..feedback.runtime import canonical
from ..obligation.machine import need
from ..monitor_histogram.controls import make
from ..monitor_histogram import support
from . import count,power

H=10**12


def near():
    # Only a^H has a good terminal. There are two paths of that word.
    return make('ATTEMPTED_STICKY',['a','b'],['p','q'],
                {'p':{'a':['p']},'q':{'a':['q']},'z':{'a':['z'],'b':['z']}},
                {'p':0,'q':1,'z':2},['P','Q','BLOCKED'],'z')


def reconverge():
    return make('ATTEMPTED_STICKY',['a','b'],['s'],
                {'s':{'a':['p','q']},'p':{'b':['t']},'q':{'b':['t']},'t':{},'z':{'a':['z'],'b':['z']}},
                {'s':1,'p':1,'q':1,'t':0,'z':2},['GOOD','BEFORE','BLOCKED'],'z')


def broad():
    return make('ATTEMPTED_STICKY',['a'],['p','q','r'],
                {s:{'a':[s]} for s in ['p','q','r','z']},
                {'p':0,'q':1,'r':2,'z':3},['P','Q','R','BLOCKED'],'z')


def unknown():
    return make('ATTEMPTED_STICKY',['a','b'],['s'],
                {'s':{'a':['t','u'],'b':['u']},'t':{},'u':{'a':['u'],'b':['u']},'z':{'a':['z'],'b':['z']}},
                {'s':1,'t':0,'u':3,'z':2},['GOOD','OTHER','BLOCKED','UNKNOWN'],'z','u')


def parity():
    return make('ATTEMPTED_STICKY',['a','b'],['s'],
                {'s':{'a':['p','q'],'b':['p','r']},'p':{'a':['p'],'b':['p']},
                 'q':{'a':['q'],'b':['r']},'r':{'a':['r'],'b':['q']},'z':{'a':['z'],'b':['z']}},
                {'s':0,'p':0,'q':1,'r':2,'z':3},['X','Y','Z','BLOCKED'],'z')

# Reusing broad ambiguity across narrower predicate is allowed only at same H
# and bound graph. Exact long value need not be emitted.
CASES=[
    ('near',near,H,2,2,3,3,'KNOWN_TERMINAL_EXISTENCE','NO','EXACT_BOUNDED_AMBIGUITY'),
    ('reconverge',reconverge,2,1,1,1,1,'KNOWN_TERMINAL_EXISTENCE','UNKNOWN','AMBIGUITY_CAP_REFUTED'),
    ('reconvergeShort',reconverge,1,1,1,1,1,'KNOWN_TERMINAL_EXISTENCE','NO','PATH_COUNT_UPPER_BOUND'),
    ('capNarrow',broad,1,1,1,1,1,'KNOWN_TERMINAL_EXISTENCE','YES','PATH_MULTIPLICITY_LOWER_BOUND'),
    ('capBroad',broad,1,2,1,7,1,'KNOWN_TERMINAL_EXISTENCE','UNKNOWN','AMBIGUITY_CAP_REFUTED'),
    ('unknownKnown',unknown,1,2,2,9,1,'KNOWN_TERMINAL_EXISTENCE','NO','PATH_COUNT_UPPER_BOUND'),
    ('unknownPossible',unknown,1,2,2,9,9,'POSSIBLE_TERMINAL_EXISTENCE','YES','PATH_MULTIPLICITY_LOWER_BOUND'),
    ('parity',parity,H,2,1_000_000,7,2,'KNOWN_TERMINAL_EXISTENCE','YES','PATH_MULTIPLICITY_LOWER_BOUND'),
]


def receipt(submitted=None):
    if submitted is not None:need(type(submitted) is dict and set(submitted)=={x[0] for x in CASES},'TRANSFER_CONTROL_SCHEMA')
    out={};proofs={};checked_parity=None;ambiguities={}
    for name,f,h,k,t,c,a,kind,decision,reason in CASES:
        g=f()
        previous=ambiguities.get((f,h,k))
        p,checked,amb=count._proof(g,h,k,t,c,a,kind,submitted[name] if submitted is not None else None,
                                  capture=True,qualified=previous)
        ambiguities[f,h,k]=amb
        result=p['result']
        if name=='parity':checked_parity=checked
        need(result['decision']==decision and result['reason']==reason,'TRANSFER_CONTROL_DECISION')
        proofs[name]=p;out[name]=result
    n=out['near']
    need(n['moments']==[2,4] and n['binomialMoments']==[2,1] and n['exactDistinct']==1,'TRANSFER_NEAR_EXACT')
    # Independent saturations at T=2 produce M1'=2,M2'=2, so S2'=0 and a
    # false distinct count 2. This is not a permitted algorithm.
    invalid=sum(v if i%2==0 else -v for i,v in enumerate(count._choose([2,2])))
    need(invalid==2 and n['exactDistinct']!=invalid,'TRANSFER_SATURATION_CONTROL')
    g=unknown();small=support.run(g,1)
    need(support.verify(g,1,small) and support.queries(small['histogram'],4,1,8)['existential']==[1,2],
         'TRANSFER_STICKY_CONTROL')
    # Reuse a broad-cap transfer at shorter H and strictly smaller numeric cap.
    # For the same parity *path* query, 2^15 distinct per singleton Y/Z
    # is separately checked against the Stage41 finite support semantics.
    p=proofs['parity']['transfers'][0];g=parity();base,scope,init,nodes=count._product(g,1)
    # Reuse the already verified first moment, not a second power check.
    end,w=power.endpoint(checked_parity,scope,init,16,40000)
    py=sum(end.get(i,0) for i in count._term(g,nodes,2));pz=sum(end.get(i,0) for i in count._term(g,nodes,4))
    # Stage41 support table exact H16 (subset states small, no word expansion).
    r=support.run(g,16)
    need(support.verify(g,16,r) and py==pz==32768
         and support.queries(r['histogram'],4,2)['existential']==[py,py]
         and support.queries(r['histogram'],4,4)['existential']==[pz,pz],'TRANSFER_DOWNWARD_CAP_REUSE')
    # The same checked Boolean endpoint set is enough for multiple filters
    # at this H. The K=2 cap fails on P,Q,R but succeeds on P alone.
    amb=ambiguities[broad,1,2]
    need(count.cap_holds(broad(),1,2,1,amb) and not count.cap_holds(broad(),1,2,7,amb),'TRANSFER_CAP_FILTER')
    out['ambiguityReuse']={'H':1,'K':2,'narrowMask':1,'narrowHolds':True,'broadMask':7,'broadHolds':False,'newMatrixSquares':0}
    out['downwardReuse']={'H':16,'cap':40000,'Ypaths':py,'Zpaths':pz,'work':w,
                          'largerCapAmbiguousValues':[2,5],'oldCap':2,'largerCap':4}
    out['independentSaturationFalsePass']={'K':2,'trueMoments':[2,4],'naiveMoments':[2,2],
                                         'target':2,'trueDistinct':1,'naiveDistinct':invalid}
    return proofs,out
