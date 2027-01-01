from uncertain import *
import fixtures8 as F8
def certified(q):
    return {'H':q['H'],'query_binding':digest(q),'distance':distance_profile(q)}
def probe(F,U,field,cost,noise=0,kind='discrete',qualified=True,id=None):
    def support(v):
        if kind=='int':
            need(type(v)is int,'integer sensor feature');return [atom(x) for x in range(v-noise,v+noise+1)]
        if noise==0:return [atom(v)]
        need(type(v)is bool and noise==1,'declared Boolean noise support only');return ['false','true']
    D={s:support(F[s][field]) for s in sorted(U)}
    return {'id':id or field+'-r'+str(noise),'cost':cost,'response_support':D,
        'lower_response_support':D if qualified else {},
        'scope':'declared exact possible measurement set' if qualified else 'only upper bounded error, no actual response attainability asserted'}
def paint(wrong=True):
    m=prev.paint(wrong);F={s:v['features'] for s,v in m['states'].items() if s in m['initial']['lo']}
    S=m['states'];E=[(v['from'],'step',v['to']) for v in m['edges']['hi'].values()]
    q=query(S,E,E,m['bad']['lo'],m['bad']['hi'],m['initial']['lo'],m['initial']['hi'],2,'Paint-stale-controlled' if wrong else 'Paint-correct-policy')
    return q,certified(q),F,{'source':m['scope'],'model':digest(m),'note':'controlled always-apply policy' if wrong else 'qualified correct stable cut driver'}
def story(partial=False):
    src=prev.prev();m,_=src.story('redo');E=[(s,'redo',t) for s,v in m['states'].items() for t in m['edges']['hi'][s]];S=m['states'];I=m['initial']['lo'];B=m['goal']['lo']
    if partial:
        keep={s for s,v in S.items() if v['length']==4};S={s:v for s,v in S.items() if s in keep};E=[e for e in E if e[0] in keep and e[2] in keep];I=[s for s in I if s in keep];B=[s for s in B if s in keep];L=[e for e in E if e[0] not in I]
    else:L=E
    q=query(S,L,E,B,B,I,I,3 if partial else 4,'storybook-top-partial' if partial else 'storybook-top')
    # Only states actually reachable by the finite declared lower driver are
    # admitted as known possible observation starts. Arbitrary monitor tuples
    # at an unvisited history index are not promoted to lower scenarios.
    reachable=image(q['lower'],I,4,True);U=image(q['upper'],I,4,True)
    F={s:{'remaining':v['remaining'],'index':v['index'],'length':v['length'],'top':v['top'],'layout':v['layout'],'last_result':v['last_result']} for s,v in S.items() if s in U}
    return q,certified(q),F,reachable,{'source':m['scope'],'note':'partial lower first-step availability absent is controlled evidence gap' if partial else 'fixed owner historical isolated helper driver; top expected reached, not a code bug'}
def paint_delay():
    mm,g,P,E=F8.paint_frame('stale');S=g['states'];I=['captured'];delay=[(e['from'],'foreign',e['to']) for k,e in g['edges']['lo'].items() if k=='foreign']
    ap=[(e['from'],'apply',e['to']) for k,e in g['edges']['lo'].items() if k in ('apply-direct','apply-captured')]
    q=query(S,ap,ap,['lost'],['lost'],I,I,1,'Paint-next-apply-preservation')
    d=graph(S,delay,[],I)
    return q,certified(q),d,{'source':g['scope'],'note':'captured permit is logical monitor, not actual app field; source witness ab→abc→ba pinned by prior adapter'}
def coupled_noise():
    S=['safe','bad'];q=query(S,[],[],['bad'],['bad'],S,S,0,'controlled-correlated-observation')
    c=certified(q);U=set(S)
    a={'id':'read-A','cost':1,'response_support':{s:['0','1'] for s in S}}
    b={'id':'read-B','cost':1,'response_support':{s:['0','1'] for s in S}}
    # Joint support is a separate empirically/semantically qualified
    # measurement contract, not inferable from marginals.
    j={'id':'read-joint','cost':2,'response_support':{'safe':['00','11'],'bad':['01','10']}}
    for p in (a,b,j):p['lower_response_support']=p['response_support']
    return c,U,[a,b],j
