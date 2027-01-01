"""Minimal sufficient observation/assumption regions for bounded MAY safety.

A model has fixed baseline observations and an explicitly finite feature library.
All policies in this module mean static subset selection; not adaptive readings.
"""
import json,hashlib,itertools
from collections import deque

def need(ok,msg):
    if not ok:raise ValueError(msg)
def atom(x):return json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=False)
def digest(x):return hashlib.sha256(atom(x).encode()).hexdigest()

def validate(m):
    S=set(m['states']);F=set(m['features']);A=set(m['assumptions']);E=m['edges']
    need(bool(S) and not F&A and all(k in S for k in m['initial']['hi']+m['bad']['hi']),'model domain')
    need(set(m['initial']['lo'])<=set(m['initial']['hi']) and set(m['bad']['lo'])<=set(m['bad']['hi']),'bad polarities')
    need(set(E['lo'])<=set(E['hi']) and all(e['from'] in S and e['to'] in S for e in E['hi'].values()),'edge polarity/domain')
    need(all(E['lo'][i]==E['hi'][i] for i in E['lo']),'edge polarity mismatch')
    need(all(set(v['features'])==F for v in m['states'].values()),'feature coverage')
    need(all(type(f['cost']) is int and f['cost']>=0 for f in m['features'].values()),'feature cost')
    need(all(set(a['reject_initial'])<=set(m['initial']['hi']) and set(a['reject_edges'])<=set(E['hi']) for a in m['assumptions'].values()),'constraint outside domain')
    need(bool(m['anchors']),'nonvacuity anchor required')
    for p in m['anchors']:
        s=p['initial'];need(s in m['initial']['lo'],'anchor lacks known start')
        for i in p['edges']:
            need(i in E['lo'] and E['lo'][i]['from']==s,'anchor path not known/lifted')
            s=E['lo'][i]['to']
    # Individual filters invalid for any required anchor can never be selected.
    forbidden={k for k,a in m['assumptions'].items() if any(p['initial'] in a['reject_initial'] or set(p['edges'])&set(a['reject_edges']) for p in m['anchors'])}
    return F,A,forbidden

def selection(m,C):
    F,A,forbidden=validate(m);C=set(C)
    need(C<=F|A and not C&forbidden,'selection not admitted')
    return C&F,C&A
def projected(m,F,s):
    v=m['states'][s];return atom([v['base']]+[v['features'][f] for f in sorted(F)])
def domain(m,A,mode):
    rI=set().union(*(set(m['assumptions'][k]['reject_initial']) for k in A))
    rE=set().union(*(set(m['assumptions'][k]['reject_edges']) for k in A))
    return set(m['initial'][mode])-rI, {k:e for k,e in m['edges'][mode].items() if k not in rE}
def shortest(m,C,N,mode='hi',identity=False):
    F,A=selection(m,C);I,E=domain(m,A,mode)
    h=(lambda x:x) if identity else (lambda x:projected(m,F,x))
    # Deterministic shortest frontier over blocks. Track concrete edge witnesses
    # and start/bad representatives; seam equality must be checked independently.
    roots={}
    for s in sorted(I):roots.setdefault(h(s),s)
    bad={}
    for t in sorted(m['bad'][mode]):bad.setdefault(h(t),t)
    adj={}
    for k,e in sorted(E.items()):
        adj.setdefault(h(e['from']),[]).append((h(e['to']),k))
    q=deque(sorted(roots));prev={s:None for s in q};dist={s:0 for s in q}
    while q:
        a=q.popleft()
        if a in bad:
            b=a;edges=[]
            while prev[a] is not None:
                a,k=prev[a];edges.append(k)
            return {'initial':roots[a],'edges':edges[::-1],'bad':bad[b]}
        if dist[a]>=N:continue
        for b,k in adj.get(a,[]):
            if b not in prev:prev[b]=(a,k);dist[b]=dist[a]+1;q.append(b)
    return None

def conflict(m,p,N):
    """All library choices that kill this fixed upper stitched path."""
    F,A,forbidden=validate(m);I=m['initial']['hi'];E=m['edges']['hi'];S=m['states']
    need(type(N) is int and N>=0 and p['initial'] in I and p['bad'] in m['bad']['hi'] and len(p['edges'])<=N,'invalid witness scope')
    z=p['initial'];seams=[]
    for k in p['edges']:
        need(k in E,'unknown witness edge')
        e=E[k];seams.append((z,e['from']));z=e['to']
    seams.append((z,p['bad']))
    need(all(atom(S[s]['base'])==atom(S[t]['base']) for s,t in seams),'base seam mismatch')
    f={k for k in F if any(atom(S[s]['features'][k])!=atom(S[t]['features'][k]) for s,t in seams)}
    a={k for k in A-forbidden if p['initial'] in m['assumptions'][k]['reject_initial'] or set(p['edges'])&set(m['assumptions'][k]['reject_edges'])}
    exact=all(s==t for s,t in seams)
    lower=exact and p['initial'] in m['initial']['lo'] and p['bad'] in m['bad']['lo'] and set(p['edges'])<=set(m['edges']['lo'])
    return {'clause':sorted(f|a),'feature_choices':sorted(f),'assumption_choices':sorted(a),
            'seams':[list(st) for st in seams],'concrete_upper_path':exact,'concrete_lower_witness':lower}

def mins(C):
    out=[]
    for x in sorted(set(map(frozenset,C)),key=lambda x:(len(x),sorted(x))):
        if not any(y<=x for y in out):out.append(x)
    return out
def transversals(clauses):
    M=[frozenset()]
    for c in clauses:
        c=set(c)
        M=mins([x for x in M if x&c]+[x|{k} for x in M if not x&c for k in c])
    return M
def solve(m,N,seed=()):
    F,A,forbidden=validate(m);need(type(N) is int and N>=0,'horizon')
    cs=[];certs=[];safe=set();calls=0
    for p in seed:
        r=conflict(m,p,N);cs.append(r['clause']);certs.append({'path':p,**r})
    while True:
        M=transversals(cs);todo=[x for x in M if x not in safe]
        if not todo:break
        x=todo[0];p=shortest(m,x,N);calls+=1
        if p is None:safe.add(x);continue
        c=conflict(m,p,N);need(not set(c['clause'])&x,'invalid separating cut')
        cs.append(c['clause']);certs.append({'path':p,**c})
    M=transversals(cs)
    return {'model_binding':digest(m),'horizon':N,'forbidden_assumptions':sorted(forbidden),'minimal_pairs':[sorted(x) for x in M],
            'witnesses':certs,'oracle_calls':calls,'seed_count':len(seed)}

def direct_verify(m,C,N,mode='hi',identity=False):
    # Independent check: concrete-state reach sets closed under equivalence
    # before and after every step; no witness search or quotient BFS.
    F,A=selection(m,C);I,E=domain(m,A,mode)
    if identity:
        reached=set(I);clusters=None
    else:
        clusters={}
        for s in m['states']:clusters.setdefault(projected(m,F,s),set()).add(s)
        def sat(xs):return set().union(*(clusters[projected(m,F,s)] for s in xs))
        reached=sat(I)
    B=set(m['bad'][mode]);usable=set()
    for _ in range(N+1):
        if reached&B:return False
        new={e['to'] for e in E.values() if e['from'] in reached}
        if not identity:new=sat(new)
        if new<=reached:return True
        reached|=new
    return True
def check(m,c):
    F,A,forbidden=validate(m);N=c['horizon'];need(c['model_binding']==digest(m),'stale claim binding')
    need(c['forbidden_assumptions']==sorted(forbidden),'wrong anchor exclusion')
    for w in c['witnesses']:
        p=w['path'];need({k:v for k,v in w.items() if k!='path'}==conflict(m,p,N),'conflict certificate mismatch')
    # Independent logical verification of the complete antichain, without
    # calling the producer's incremental transversal recurrence.
    clauses=[set(w['clause']) for w in c['witnesses']]
    M=list(map(frozenset,c['minimal_pairs']));L=F|(A-forbidden)
    need(len(M)==len(set(M)) and all(x<=L and all(x&q for q in clauses) for x in M),'incorrect minimal family')
    need(all(all(any((x-{k}).isdisjoint(q) for q in clauses) for k in x) for x in M),'nonminimal selection')
    cache=set()
    def uncovered(x):
        if any(y<=x for y in M):return False
        if x in cache:return False
        miss=[q for q in clauses if not x&q]
        if not miss:return True
        q=min(miss,key=lambda q:(len(q),sorted(q)))
        if any(uncovered(x|{k}) for k in sorted(q)):return True
        cache.add(x);return False
    need(not uncovered(frozenset()),'incomplete minimal family')
    need(all(direct_verify(m,x,N) for x in M),'unsound upper safety claim')
    return True

def exhaust(m,N):
    F,A,forbidden=validate(m);L=sorted(F|(A-forbidden));good=[]
    for i in range(1<<len(L)):
        x=frozenset(L[j] for j in range(len(L)) if i>>j&1)
        if not any(y<=x for y in good) and direct_verify(m,x,N):good.append(x)
    return [sorted(x) for x in mins(good)]

def trace_signature(m,C,N,mode='hi'):
    # Exact bounded concrete path-language implication (state/edge IDs, not
    # anonymous words): whitelist stationary and same underlying graph.
    _,A=selection(m,C);I,E=domain(m,A,mode);R=set(I);usable=set()
    for _ in range(N):
        U={k for k,e in E.items() if e['from'] in R};T={E[k]['to'] for k in U}
        done=U<=usable and T<=R;usable|=U;R|=T
        if done:break
    return I,usable
def scope_front(m,c):
    F,A,forbidden=validate(m);N=c['horizon'];out=[]
    for x in c['minimal_pairs']:
        f=set(x)&F;a=set(x)&A;i,e=trace_signature(m,x,N)
        ilo,elo=trace_signature(m,x,N,'lo')
        out.append({'selection':x,'support':sorted(f),'assumptions':sorted(a),'cost':sum(m['features'][k]['cost'] for k in f),
                    'bounded_initial_upper':len(i),'bounded_edge_upper':len(e),'bounded_initial_lower':len(ilo),'bounded_edge_lower':len(elo),
                    'scope_upper_seal':digest([sorted(i),sorted(e)]),'scope_lower_seal':digest([sorted(ilo),sorted(elo)]),
                    'known_real_bad_path':shortest(m,x,N,'lo',True)})
    # Under same fixed graph, inclusion of roots and used edge IDs iff all
    # prefix paths included. Scope strength ignores feature cost. We retain
    # all Pareto candidates in (cost ascending, upper+lower allowed scopes
    # descending), including logically incomparable assumptions.
    sig=[(trace_signature(m,x,N),trace_signature(m,x,N,'lo')) for x in c['minimal_pairs']]
    dom=[]
    for j,b in enumerate(out):
        dominates=[]
        for k,a in enumerate(out):
            if j==k:continue
            le=a['cost']<=b['cost'];va,vb=sig[k],sig[j]
            contain=all(u>=v for p,q in zip(va,vb) for u,v in zip(p,q));strict=a['cost']<b['cost'] or va!=vb
            if le and contain and strict:dominates.append(k)
        dom.append(dominates)
    for i,v in enumerate(out):v['dominated_by_indices']=dom[i]
    return out

def contraction(old,new,C,Nold,Nnew):
    """A restricted transfer rule: same projected state universe, smaller
    qualified upper initial/bad/actions under the selected assumptions."""
    if Nnew>Nold:return False
    try:
        Fo,Ao=selection(old,C);Fn,An=selection(new,C)
    except ValueError:return False
    if Fo!=Fn or Ao!=An or set(old['states'])!=set(new['states']):return False
    if any(projected(old,Fo,s)!=projected(new,Fn,s) for s in old['states']):return False
    io,eo=domain(old,Ao,'hi');i,e=domain(new,An,'hi')
    return i<=io and set(new['bad']['hi'])<=set(old['bad']['hi']) and set(e)<=set(eo) and all(e[k]==eo[k] for k in e)

def path_counts(m,C,N,mode='hi'):
    _,A=selection(m,C);I,E=domain(m,A,mode);counts={s:1 for s in I};total=len(I)
    for _ in range(N):
        nxt={}
        for e in E.values():
            if e['from'] in counts:nxt[e['to']]=nxt.get(e['to'],0)+counts[e['from']]
        counts=nxt;total+=sum(counts.values())
    return {'length_N':sum(counts.values()),'all_prefixes_le_N':total}
