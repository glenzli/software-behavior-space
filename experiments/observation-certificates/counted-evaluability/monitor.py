"""Count distinct scenario/attempted-action words under polarized relation bounds."""
from pathlib import Path
import hashlib,sys,itertools,collections,json
BASE=Path.home()/'lab/code-formalization/experiments/observation-certificates/compose-support'
if not (BASE/'SHA256SUMS').exists():
    # Resolve archived predecessor by its exact manifest, not name alone.
    p=Path.home()/'lab/code-formalization/experiments/observation-certificates'
    matches=[x.parent for x in p.glob('*/SHA256SUMS') if hashlib.sha256(x.read_bytes()).hexdigest()=='7d33e1c7dbce110229f38c255674f398d790c3d3bc26d4e8dd2ecb9c3f5c8ef4']
    BASE=matches[0] if len(matches)==1 else Path('/tmp/sbs-compose-support.2XjFfnuZ')
PIN='7d33e1c7dbce110229f38c255674f398d790c3d3bc26d4e8dd2ecb9c3f5c8ef4'
if hashlib.sha256((BASE/'SHA256SUMS').read_bytes()).hexdigest()!=PIN:raise ValueError('prior composition archive drift')
for line in (BASE/'SHA256SUMS').read_text().splitlines():
    h,f=line.split()
    if hashlib.sha256((BASE/f).read_bytes()).hexdigest()!=h:raise ValueError('prior artifact drift: '+f)
sys.path.insert(0,str(BASE))
import compose
from compose import need,digest,atom,R,prev

def automaton(states,actions,bad,edges):
    """Edges retain identified records; word existence ignores multiplicity."""
    S=set(states);A=set(actions)
    need(set(bad)<=S and all(e[0] in S and e[2] in S and e[1] in A for e in edges),'automaton domain')
    return {'states':sorted(S),'actions':sorted(A),'bad':sorted(set(bad)),'edges':sorted([list(e) for e in edges])}
def indexed(m):
    adj={s:{a:set() for a in m['actions']} for s in m['states']}
    for s,a,t in m['edges']:adj[s][a].add(t)
    return adj

def quotient(m):
    """Strong labelled bisimulation: every member has exactly the same
    successor-BLOCK set for each action. Preserves word/path-existence and
    bad-color paths, not multiplicities. Refine monotonically."""
    A=m['actions'];B=set(m['bad']);adj=indexed(m);Q={s:int(s in B) for s in m['states']};steps=0;checks=0
    while True:
        sig={s:atom([Q[s],[(a,sorted({Q[t] for t in adj[s][a]})) for a in A]]) for s in m['states']}
        table={v:i for i,v in enumerate(sorted(set(sig.values())))};P={s:table[v] for s,v in sig.items()}
        steps+=1;checks+=len(Q)*len(A)
        if len(set(P.values()))==len(set(Q.values())):Q=P;break
        Q=P
    Q={s:str(q) for s,q in Q.items()};S=set(Q.values());b={Q[s] for s in B}
    edges=sorted({(Q[s],a,Q[t]) for s,a,t in m['edges']})
    q=automaton(S,A,b,edges);verify_quotient(m,q,Q)
    return q,Q,{'refinement_rounds':steps,'row_signature_checks':checks,'raw_states':len(m['states']),'raw_edge_records':len(m['edges']),
                'bisimulation_states':len(q['states']),'bisimulation_edges':len(q['edges'])}

def verify_quotient(m,q,Q):
    need(set(Q)==set(m['states']) and set(Q.values())==set(q['states']) and m['actions']==q['actions'],'partition cover')
    d=indexed(m);e=indexed(q);b=set(m['bad']);c=set(q['bad'])
    for s in m['states']:
        need((s in b)==(Q[s] in c),'nonuniform bad color')
        for a in m['actions']:need({Q[t] for t in d[s][a]}==e[Q[s]][a],'nonuniform successor-block set')
    return True

def compile_component(m):
    z={'scope':m['scope'],'actions':m['upper']['actions'],'raw_binding':digest(m),'scenarios':{},'stats':{}}
    for k in ('lower','upper'):
        q,Q,stat=quotient(m[k]);z[k]=q;z['stats'][k]=stat;z[k+'-map']=Q
    need(m['lower']['actions']==m['upper']['actions'],'alphabet mismatch')
    for s,p in m['scenarios'].items():
        lo=tuple(sorted({z['lower-map'][x] for x in p['lower']}));hi=tuple(sorted({z['upper-map'][x] for x in p['upper']}))
        z['scenarios'][s]=[list(lo),list(hi)]
    return z

def init(s,B):
    a=frozenset(s);b=a&set(B);return a,b,a-set(B)

def advance(q,a,adj,B):
    # any, visited-bad, remained-safe trajectories to exact full prefix.
    any0,bad0,safe0=q
    def step(X):return frozenset(t for s in X for t in adj[s][a])
    x=step(any0);z=step(bad0)|(x&set(B));y=step(safe0)-set(B)
    need(x==y|z,'path-status decomposition')
    return x,z,y

def canon(q):return [sorted(x) for x in q]
class Tables:
    """Dependency-keyed transition cache. A signature contains the outgoing
    row of each relevant current representative under the action and bad
    colors of all targets reached; no output is reused if a dependency changed."""
    def __init__(self,components,old=None):
        self.C=components;self.adj={k:{p:indexed(v[p]) for p in ('lower','upper')} for k,v in components.items()}
        self.memo={} if old is None else dict(old);self.hits=0;self.binding_hits=0;self.dependency_hits=0;self.misses=0;self.invalid=0;self.row_signatures=0;self.rows_evaluated=0;self.bindings={k:{p:digest(v[p]) for p in ('lower','upper')} for k,v in components.items()}
    def step(self,k,p,q,a):
        m=self.C[k][p];d=self.adj[k][p];B=set(m['bad'])
        # q.any contains both safe and previous-bad reach sets by invariant.
        key=(k,p,q,a);bind=self.bindings[k][p]
        if key in self.memo:
            oldbind,oldsig,z=self.memo[key]
            if oldbind==bind:self.hits+=1;self.binding_hits+=1;return z
        rr=sorted(q[0]);deps=[(s,sorted(d[s][a])) for s in rr]
        targets=set(itertools.chain.from_iterable(v for _,v in deps))
        sig=atom([deps,sorted(targets&B)]);self.row_signatures+=len(rr)
        if key in self.memo:
            if oldsig==sig:
                self.hits+=1;self.dependency_hits+=1;self.memo[key]=(bind,sig,z);return z
            self.invalid+=1
        self.misses+=1;self.rows_evaluated+=len(rr)
        z=advance(q,a,d,B);self.memo[key]=(bind,sig,z);return z
    def counts(self):
        return {'hits':self.hits,'exact_binding_hits':self.binding_hits,'validated_dependency_hits':self.dependency_hits,'misses':self.misses,'invalidated_dependency_keys':self.invalid,'outgoing_row_signatures_checked':self.row_signatures,'outgoing_rows_recomputed':self.rows_evaluated,'memo_entries':len(self.memo)}

def allwords(C,N,cap,independent=True,old_cache=None,resume=None,checkpoint_out=None):
    need(independent,'unqualified cross-component effect or alias: independent product not justified')
    keys=list(C);A={k:list(C[k]['actions']) for k in keys};tab=Tables(C,old_cache)
    need(set(cap)==set(keys) and all(v is None or type(v)is int and v>=0 for v in cap.values()),'counter admission')
    # Initial scenario tuples counted distinctly; language-equivalent start
    # types grouped by multiplicity, never by a traffic probability.
    L=[]
    for k in keys:
        d={}
        for s,(lo,hi) in sorted(C[k]['scenarios'].items()):
            q=(init(lo,C[k]['lower']['bad']),init(hi,C[k]['upper']['bad']))
            if q not in d:d[q]=[0,s]
            d[q][0]+=1
        L.append(d)
    def status(qs,p,i):
        feasible=all(q[p][0] for q in qs)
        return feasible and any(q[p][i] for q in qs) if i==1 else feasible and all(q[p][i] for q in qs)
    def danger(qs,p):return status(qs,p,1)
    def complete(qs,p):return all(q[p][0] for q in qs)
    def layer_state(qs,c,badlo,badhi):return qs,c,badlo,badhi
    D={};witness={}
    for prod in itertools.product(*(sorted(d,key=lambda q:atom(list(map(canon,q)))) for d in L)):
        cnt=__import__('math').prod(L[j][x][0] for j,x in enumerate(prod));q=tuple(prod);c=tuple(0 for k in keys)
        z=layer_state(q,c,danger(q,0),danger(q,1));D[z]=D.get(z,0)+cnt
        witness.setdefault(z,{'scenario':[L[j][x][1] for j,x in enumerate(prod)],'actions':[]})
    bind=digest([[(k,C[k]) for k in keys],cap])
    result=[];mcount=0;trans=0;earliest={'lower':None,'upper':None};peaks=0;closure=None;start=0
    if resume is not None:
        # Internal checkpoint from a previously validated run; never accept
        # an unverified external histogram just because its binding matches.
        need(resume['binding']==bind and 0<=resume['n']<=N,'incompatible prefix checkpoint')
        D=resume['D'];witness=resume['witness'];start=resume['n']
        result=list(resume['layers'][:-1]);earliest=dict(resume['earliest']);closure=resume['closure']
        peaks=resume['peaks']
    for n in range(start,N+1):
        counts=collections.Counter();peaks=max(peaks,len(D));mcount+=len(D)
        for z,weight in D.items():
            qs,c,blo,bhi=z
            need(not blo or bhi,'lower bad prefix without upper')
            fl,fh=complete(qs,0),complete(qs,1)
            need(not fl or fh,'lower feasible without upper')
            bl,bh=danger(qs,0),danger(qs,1)
            need(not bl or bh,'lower complete bad without upper')
            if blo:label='known-lower-bad-prefix'
            elif bhi:label='unknown-prefix'
            else:label='certified-prefix-safe'
            counts[label]+=weight;counts['total_attempted_words']+=weight
            if label=='certified-prefix-safe':
                counts['safe-and-lower-complete' if fl else 'safe-upper-complete-only' if fh else 'safe-no-possible-complete']+=weight
            if fl:counts['lower-complete']+=weight
            if fh:counts['upper-complete']+=weight
            if bl:counts['lower-complete-bad']+=weight
            if bh:counts['upper-complete-bad']+=weight
            # Every upper complete trajectory has bad if no global entirely
            # safe trajectory exists; require lower completion to avoid vacuity.
            if fl and not status(qs,1,2):counts['unavoidable-complete-bad']+=weight
            for name,hit in [('lower',blo),('upper',bhi)]:
                if hit and earliest[name] is None:earliest[name]={'depth':n,**witness[z]}
        result.append(dict(sorted(counts.items())))
        if n==N:break
        T={};W={}
        for z,w in sorted(D.items(),key=lambda kv:atom([[list(map(canon,x)) for x in kv[0][0]],list(kv[0][1]),kv[0][2],kv[0][3]])):
            qs,c,blo,bhi=z;# idle is a single scheduler step, no local effects
            items=[(None,'idle')]+[(j,a) for j,k in enumerate(keys) if cap[k] is None or c[j]<cap[k] for a in A[k]]
            for j,a in items:
                if j is None:q=qs;v=c;lab='idle'
                else:
                    k=keys[j];q=qs[:j]+((tab.step(k,'lower',qs[j][0],a),tab.step(k,'upper',qs[j][1],a)),)+qs[j+1:]
                    v=c if cap[k] is None else c[:j]+(c[j]+1,)+c[j+1:];lab=k+':'+a
                y=layer_state(q,v,blo or danger(q,0),bhi or danger(q,1));T[y]=T.get(y,0)+w;trans+=1
                if y not in W:W[y]={'scenario':witness[z]['scenario'],'actions':witness[z]['actions']+[lab]}
        if closure is None and set(T)==set(D):closure=n
        D=T;witness=W
    if checkpoint_out is not None:checkpoint_out.update(binding=bind,n=N,D=D,witness=witness,layers=result,earliest=dict(earliest),closure=closure,peaks=peaks)
    return {'components':{k:C[k]['raw_binding'] for k in keys},'scope':'conditional independent product, local alphabets disjoint tagged; fixed calendar of attempted words with per-module caps and one idle label; not empirical traffic',
            'caps':cap,'horizon':N,'resumed_prefix_depth':start,'layers':result,'earliest_bad_prefix':earliest,'monitor_product_peak':peaks,'monitor_state_layers':mcount,
            'monitor_transitions':trans,'reachable_monitor_closure_depth':closure,'certified_upper_safe_horizon':('all-finite-prefixes-of-declared-model' if earliest['upper'] is None and closure is not None else N if earliest['upper'] is None else earliest['upper']['depth']-1),'transition_cache':tab.counts(),'initial_monitor_tuple_types':__import__('math').prod(len(x) for x in L)},tab.memo
