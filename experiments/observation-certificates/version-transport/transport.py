"""Version transports: upper simulation, reverse lower chunk lifting, word reindexing."""
from pathlib import Path
import hashlib,sys,itertools,collections,json
ARCH=Path.home()/'lab/code-formalization/experiments/observation-certificates'
PIN='7b62a343585dd67af6403ee18de9d461db63198acc8ea3fce51aa516a507c993'
matches=[p.parent for p in ARCH.glob('*/SHA256SUMS') if hashlib.sha256(p.read_bytes()).hexdigest()==PIN]
BASE=matches[0] if len(matches)==1 else Path('/tmp/sbs-counted-eval.L4qxSKeB')
if hashlib.sha256((BASE/'SHA256SUMS').read_bytes()).hexdigest()!=PIN:raise ValueError('prior counted archive drift')
for line in (BASE/'SHA256SUMS').read_text().splitlines():
    h,f=line.split()
    if hashlib.sha256((BASE/f).read_bytes()).hexdigest()!=h:raise ValueError('prior artifact '+f)
sys.path.insert(0,str(BASE))
import monitor as M
from monitor import need,digest,atom,automaton,indexed,init,advance,canon,compile_component
R=M.R;prev=M.prev

def validate(old,new,f,phi,relations):
    need(set(f)==set(new['scenarios']) and set(f.values())<=set(old['scenarios']),'scenario mapping domain')
    need(set(phi)==set(new['upper']['actions'])==set(new['lower']['actions']),'action mapping domain')
    need(old['upper']['actions']==old['lower']['actions'],'old alphabet mismatch')
    for a,words in phi.items():
        need(bool(words) and all(set(w)<=set(old['upper']['actions']) for w in words),'unadmitted macro expansion '+a)
    for p in ('upper','lower'):
        need(all(s in new[p]['states'] and t in old[p]['states'] for s,t in relations[p]),'relation outside state domain')

def chunk(m,adj,s,word):
    """Complete old chunk paths, existential endpoint/bad-visit outcomes.
    Path witness is a concrete tuple in the supplied polarity representation."""
    B=set(m['bad']);D={(s,s in B):[s]}
    for a in word:
        T={}
        for (x,b),P in sorted(D.items()):
            for y in sorted(adj[x][a]):T.setdefault((y,b or y in B),P+[y])
        D=T
    return D

def bridges(old,new,f,phi,relations):
    validate(old,new,f,phi,relations)
    out={'old_binding':digest(old),'new_binding':digest(new),'scenario_binding':digest(f),'action_binding':digest(phi),'relation_binding':digest(relations)}
    for p in ('upper','lower'):
        O,N=old[p],new[p];B,C=set(O['bad']),set(N['bad']);o,n=indexed(O),indexed(N)
        rr=set(map(tuple,relations[p]));by=collections.defaultdict(set)
        for s,t in rr:by[s].add(t)
        fail=[];checks=0;witnesses=[]
        for u,v in sorted(f.items()):
            I=new['scenarios'][u][p];J=old['scenarios'][v][p]
            if p=='upper':
                for s in I:
                    if not by[s]&set(J):fail.append({'kind':'new-root-not-simulated','new_scenario':u,'new_root':s})
            else:
                for t in J:
                    if not any((s,t) in rr for s in I):fail.append({'kind':'old-root-not-lifted','new_scenario':u,'old_root':t})
        for s,t in sorted(rr):
            if p=='upper' and s in C and t not in B:fail.append({'kind':'new-bad-not-reflected','new':s,'old':t})
            if p=='lower' and t in B and s not in C:fail.append({'kind':'old-bad-not-reflected','new':s,'old':t})
            for a,words in sorted(phi.items()):
                ch=[(w,y,b,P) for w in words for (y,b),P in chunk(O,o,t,w).items()]
                if p=='upper':
                    # Every actual/new upper edge must match an old path for
                    # some admitted expansion, from each related old state.
                    for x in sorted(n[s][a]):
                        checks+=1;z=next(((w,y,b,P) for w,y,b,P in ch if (x,y) in rr),None)
                        if z is None:fail.append({'kind':'new-edge-not-upper-simulated','new':s,'old':t,'action':a,'new_target':x})
                        else:witnesses.append({'from':[s,t],'action':a,'to':x,'old_chunk':z[3],'old_word':z[0]})
                else:
                    # For the reverse transfer, each *complete* old lower
                    # chunk outcome must lift to a new identified step. If any
                    # old microstate is bad, require new source/destination
                    # bad, or an explicitly augmented bad monitor in N.
                    for w,y,b,P in ch:
                        checks+=1;target=next((x for x in sorted(n[s][a]) if (x,y) in rr and (not b or s in C or x in C)),None)
                        if target is None:fail.append({'kind':'old-complete-chunk-not-lifted','new':s,'old':t,'action':a,'old_word':w,'old_chunk':P,'old_chunk_bad':b})
                        else:witnesses.append({'from':[s,t],'action':a,'to':target,'old_chunk':P,'old_word':w})
        out[p]={'status':'CERTIFIED' if not fail else 'UNKNOWN','checks':checks,'failures':fail,'witness_digest':digest(witnesses),
                'meaning':'forward upper simulation and endpoint bad reflection' if p=='upper' else 'reverse lower complete-chunk lifting and old internal bad reflection to new endpoint'}
    return out

def mapper_identity(old,new):
    return {p:[[s,s] for s in new[p]['states'] if s in old[p]['states']] for p in ('upper','lower')}

def sample_initial(C,sc,p):return init(C['scenarios'][sc][0 if p=='lower' else 1],C[p]['bad'])
def step_multi(C,p,q,words,adj):
    """All complete old expansions of one new letter. Internal prefix hazard
    counts even if the expansion subsequently has no complete continuation."""
    B=set(C[p]['bad']);x=set();y=set();z=set();internal=bool(q[1])
    for w in words:
        v=q
        for a in w:
            v=advance(v,a,adj,B);internal|=bool(v[1])
        x|=v[0];y|=v[1];z|=v[2]
    return (frozenset(x),frozenset(y),frozenset(z)),internal

def evaluate(old,new,f,phi,cert,N,H,compress=True):
    """Exact counts on NEW scenario × attempted action words. Source old
    certificate horizon H is an explicit admissibility bound for transfer;
    new own model is evaluated independently. Never reuse raw old counts."""
    O=compile_component(old) if compress else raw_compile(old);J=compile_component(new) if compress else raw_compile(new)
    od={p:indexed(O[p]) for p in ('lower','upper')};jd={p:indexed(J[p]) for p in ('lower','upper')}
    B={p:set(J[p]['bad']) for p in ('lower','upper')}
    fwd=cert['upper']['status']=='CERTIFIED';rev=cert['lower']['status']=='CERTIFIED'
    A=new['upper']['actions'];D={};peaks=0;trans=0;layers=[]
    # Flags old micro bad lower/upper, old complete chunk boundary bad lower/
    # upper, new own bad prefix lower/upper. H stores maximum possible old
    # expanded length, capped at H+1 sentinel for an unscoped word.
    for s in sorted(f):
        oq=tuple(sample_initial(O,f[s],p) for p in ('lower','upper'));jq=tuple(sample_initial(J,s,p) for p in ('lower','upper'))
        a,b=bool(oq[0][1]),bool(oq[1][1]);c,d=bool(jq[0][1]),bool(jq[1][1])
        z=(oq,jq,(a,b,a,b,c,d),0);D[z]=D.get(z,0)+1
    for n in range(N+1):
        C=collections.Counter();peaks=max(peaks,len(D))
        for z,w in D.items():
            oq,jq,(ml,mh,bl,bh,nl,nh),h=z
            need(not (nl and not nh) and not (ml and not mh) and not (bl and not bh),'evidence polarity contradiction')
            C['new_population']+=w
            C['old_micro_bad_lower_preimage']+=w*ml;C['old_micro_bad_upper_preimage']+=w*mh
            C['old_boundary_bad_lower_preimage']+=w*bl;C['old_boundary_bad_upper_preimage']+=w*bh
            C['old_certified_safe_preimage']+=w*(not mh)
            C['new_lower_complete']+=w*bool(jq[0][0]);C['new_upper_complete']+=w*bool(jq[1][0])
            C['new_safe']+=w*(not nh);C['new_lower_bad']+=w*nl;C['new_unknown']+=w*(nh and not nl)
            scope=h<=H;ps=scope and fwd and not mh;pb=scope and rev and bl
            C['old_horizon_eligible']+=w*scope;C['transported_safe']+=w*ps;C['transported_lower_bad']+=w*pb
            if ps:need(not nh,'unsound upper proof transport')
            if pb:need(nl,'unsound lower proof transport')
            C['safe_model_not_transported']+=w*(not nh and not ps);C['bad_model_not_transported']+=w*(nl and not pb)
            C['old_micro_bad_not_boundary_liftable']+=w*(ml and not bl)
            C['new_safe_but_no_upper_completion']+=w*(not nh and not jq[1][0])
        layers.append(dict(sorted(C.items())))
        if n==N:break
        T={}
        for z,w in D.items():
            oq,jq,(ml,mh,bl,bh,nl,nh),h=z
            for a in A:
                oo=[];micro=[];jj=[]
                for i,p in enumerate(('lower','upper')):
                    v,u=step_multi(O,p,oq[i],phi[a],od[p]);oo.append(v);micro.append(u)
                    jj.append(advance(jq[i],a,jd[p],B[p]))
                x=tuple(oo);y=tuple(jj);b=(ml or micro[0],mh or micro[1],bl or bool(x[0][1]),bh or bool(x[1][1]),nl or bool(y[0][1]),nh or bool(y[1][1]))
                # All expansions must fit old certificate budget (safe
                # conservative cap also for reverse lower transport).
                h1=min(H+1,h+max(map(len,phi[a])))
                q=(x,y,b,h1);T[q]=T.get(q,0)+w;trans+=1
        D=T
    return {'horizon_new':N,'horizon_old_certificate':H,'layers':layers,'peak_monitor_states':peaks,'monitor_transitions':trans,
            'old_language_quotient_stats':O.get('stats'),'new_language_quotient_stats':J.get('stats'),
            'scope':'attempted words of exact new length and scenario IDs; action expansion choices count once per new word, not once per expansion'}

def raw_compile(m):
    return {'lower':m['lower'],'upper':m['upper'],'scenarios':{s:[v['lower'],v['upper']] for s,v in m['scenarios'].items()}}
def inductive_slice(m,S,scenarios=None):
    """Restriction justified by explicit upper closure (with named selected
    scenario roots), not merely discarding problematic states."""
    keep={p:set(S[p]) for p in ('lower','upper')};names=set(m['scenarios']) if scenarios is None else set(scenarios)
    need(names<=set(m['scenarios']) and bool(names),'slice root names')
    z={'scope':{**m['scope'],'inductive_slice':{p:sorted(x) for p,x in keep.items()},'kept_scenarios':sorted(names)},'scenarios':{s:m['scenarios'][s] for s in sorted(names)}}
    for p in ('upper','lower'):
        a=m[p];K=keep[p];need(K<=set(a['states']),'slice state domain')
        need(all(set(q[p])<=K for q in z['scenarios'].values()),'slice missing admitted root')
        need(all(t in K for s,l,t in a['edges'] if s in K),'slice is not closed in '+p)
        z[p]=automaton(K,a['actions'],set(a['bad'])&K,[(s,l,t) for s,l,t in a['edges'] if s in K])
    return z

def compose_maps(old,mid,new,f10,phi10,r10,f21,phi21,r21):
    """Relational composition of state bridges and word-set substitution."""
    f={s:f10[t] for s,t in f21.items()};phi={}
    for a,W in phi21.items():
        T=set()
        for w in W:
            for v in itertools.product(*(phi10[x] for x in w)):
                T.add(tuple(itertools.chain.from_iterable(v)))
        phi[a]=[list(v) for v in sorted(T)]
    r={}
    for p in ('upper','lower'):
        by=collections.defaultdict(set)
        for y,x in r10[p]:by[y].add(x)
        r[p]=[list(v) for v in sorted({(z,x) for z,y in r21[p] for x in by[y]})]
    return f,phi,r

def earliest(m,p):
    """Shortest joined path in the actual supplied model polarity, not
    a projected-word transport result."""
    a=m[p];d=indexed(a);bad=set(a['bad']);root={}
    for i,v in sorted(m['scenarios'].items()):
        for s in v[p]:root.setdefault(s,i)
    q=collections.deque(sorted(root));seen={s:None for s in q}
    while q:
        s=q.popleft()
        if s in bad:
            t=s;path=[s];word=[]
            while seen[s] is not None:
                s,x=seen[s];path.append(s);word.append(x)
            return {'scenario':root[s],'actions':word[::-1],'state_path':path[::-1],'depth':len(word)}
        for x in a['actions']:
            for t in sorted(d[s][x]):
                if t not in seen:seen[t]=(s,x);q.append(t)
    return None
