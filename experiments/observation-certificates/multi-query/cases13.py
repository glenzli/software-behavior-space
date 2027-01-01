"""Actual archived source cuts, multiple explicit requirements/scopes."""
from quotients import *

def paint_queries():
    m=prev.paint();src=prev.prev();_,r,_,_=src.gen_data();rows={z['id']:z for z in r['rows']};S=m['states'];I=m['initial']['lo'];B=set(m['bad']['lo'])
    bad={'preserve-and-serve':B,'retain-current-members':set(),'no-incompatible-requested-commit':set(),'no-rejected-terminal':set(),'compatible-selection':set()}
    for s,v in S.items():
        if v['base'][0]=='suffix':
            a=v['base'][1];match=(a=='apply-old')==v['features']['compatible-derived']
            if not match:bad['compatible-selection'].add(s)
        if v['base'][0]!='end':continue
        rid,_,a,i=s.split(':');i=int(i);row=rows[rid];x=row['input'];o=row['suffixes'][a][i]
        if not set(x['currentWord'])<=set(o['postWord']):bad['retain-current-members'].add(s)
        if not x['compatible'] and 'requested_commit' in o['events']:bad['no-incompatible-requested-commit'].add(s)
        if o['terminal']=='rejected':bad['no-rejected-terminal'].add(s)
    E=[(v['from'],'pick' if S[v['from']]['base'][0]=='choose' else 'suffix',v['to']) for v in m['edges']['hi'].values()]
    A=[(s,'pick',s.replace(':choose',':suffix:')+a) for s in I for a in ('apply-old','abort')]+[e for e in E if e[1]=='suffix']
    Q={}
    for k,b in bad.items():Q[k]=query(S,E,E,b,b,I,I,2,k)
    Q['all-choice-preserve']=query(S,A,A,B,B,I,I,2,'all-choice-preserve')
    src_scope={'source_model':digest(m),'relation':r['meta'],'note':'all-choice driver controlled; correct guard policy otherwise; no-rejected-terminal is an independent intentionally stronger observation, not proposed product requirement'}
    return Q,src_scope
def story_queries():
    src=prev.prev();m,_=src.story('redo');S={s:v for s,v in m['states'].items() if v['length']==4};I=[s for s in m['initial']['lo'] if s in S]
    E=[(s,'redo',t) for s in S for t in m['edges']['hi'][s]];normal=[e for e in E if S[e[2]]['last_result']=='normal']
    top={s for s,v in S.items() if v['top']};event={s for s,v in S.items() if v['last_result']=='throw1'};throw={s for s,v in S.items() if v['last_result'].startswith('throw')}
    mb,_=src.story('bidirectional');bidir=[(s,'history-step',t) for s in S for t in mb['edges']['hi'][s]]
    partial=[e for e in E if e[0] not in I]
    Q={'top-H1':query(S,E,E,top,top,I,I,1,'top-H1'),
       'top-H2':query(S,E,E,top,top,I,I,2,'top-H2'),
       'top-H3':query(S,E,E,top,top,I,I,3,'top-H3'),
       'event-H3':query(S,E,E,event,event,I,I,3,'event-H3'),
       'throw-H3':query(S,E,E,throw,throw,I,I,3,'throw-H3'),
       'normal-only-event':query(S,normal,normal,event,event,I,I,3,'normal-only-event'),
       'bidirectional-top':query(S,bidir,bidir,top,top,I,I,3,'bidirectional-top'),
       'partial-availability-top':query(S,partial,E,top,top,I,I,3,'partial-availability-top')}
    return Q,{'source_scope':m['scope'],'note':'normal-only restriction/admission condition, bidirectional explicit source-derived driver; partial lower missing availability controlled. Top absence through H is a step-count property, not a bug when top reached.'}

def nondet(stable_meet=False):
    S=['s1','s2','t00','t01','t10','t11'];E=[('s1','a','t00'),('s1','a','t11'),('s2','a','t01'),('s2','a','t10')]
    # Query colors track target x/y bits separately. One named source color
    # can split roots so the joint meet becomes stable, yet tuple join still
    # loses correlation in nondeterministic successors.
    p={'s1':'s1' if stable_meet else 's','s2':'s2' if stable_meet else 's',**{s:s[1] for s in S if s.startswith('t')}}
    q={'s1':'s','s2':'s',**{s:s[2] for s in S if s.startswith('t')}}
    G=graph(S,E,['t01'],['s1'])
    return G,p,q

def deterministic():
    S=['s0','s1','t00','t01','t10','t11'];E=[('s0','a','t00'),('s1','a','t11')]
    # Deterministic layered equality, same scope and alphabet, arbitrary
    # two independent target colors. Deadlock by action preserved.
    return [query(S,E,E,['t10','t11'],['t10','t11'],['s0'],['s0'],2,'first-bit'),
            query(S,E,E,['t01','t11'],['t01','t11'],['s0'],['s0'],2,'second-bit')]
def mixed_scopes():
    # Individually stable partitions on DIFFERENT deterministic action scopes,
    # neither cross-stable under the other's transitions.
    S=['a','b','c','d'];E1=[('a','x','c'),('b','x','d')];E2=[('a','y','c'),('b','y','d')]
    # q1 colors all states equally; q2 marks c, so q2 actually splits a/b on
    # its own relation. Create instead q2 y stutters a,b; c,d distinct.
    E2=[('a','y','a'),('b','y','b')]
    Q=[query(S,E1,E1,[],[],['a'],['a'],2,'scope-x-no-bad'),
       query(S,E2,E2,['c'],['c'],['a'],['a'],2,'scope-y-color-c')]
    return Q
def distance_vs_word():
    # Two states equally distant to bad, different enabled action words.
    # Distance quotient exact unlabelled horizon, not action-language sound.
    S=['x','y','b'];E=[('x','a','b'),('y','b','b')]
    return query(S,E,E,['b'],['b'],['x'],['x'],2,'distance-not-action-language')
