"""Finite observation-hypothesis discrimination. No app or source imports."""
from functools import lru_cache
from hashlib import sha256
from fractions import Fraction
import json

def need(v,m):
    if not v:raise ValueError(m)
def atom(x):return json.dumps(x,sort_keys=True,separators=(',',':'),allow_nan=False)
def dig(x):return sha256(atom(x).encode()).hexdigest()

def validate(model):
    need(set(model)=={'scope','stable','worlds','probes'} and isinstance(model['scope'],dict),'model shape')
    need(type(model['stable']) is bool,'stability explicit')
    H=model['worlds'];P=model['probes'];need(H and len({h['id'] for h in H})==len(H),'world identities')
    need(all(set(h)=={'id','goal','description'} and isinstance(h['id'],str) and isinstance(h['goal'],str) for h in H),'world fields')
    ids={h['id'] for h in H}; ps=set()
    for p in P:
        need(set(p)=={'id','cost','kind','input','responses','evidence_contract'},'probe shape')
        need(isinstance(p['id'],str) and p['id'] not in ps and type(p['cost']) is int and p['cost']>0,'probe id/cost')
        ps.add(p['id'])
        need(p['kind'] in ('lower-counterexample','upper-coverage','stable-cut','effect-observation'),'probe kind')
        need(set(p['responses'])==ids,'partial response table')
        for rs in p['responses'].values():
            need(isinstance(rs,list) and rs and len({atom(v) for v in rs})==len(rs),'possible responses')
        need(isinstance(p['evidence_contract'],str) and p['evidence_contract'],'missing semantics')
    return dig(model)

def analyze(m,budgets=(0,1,2,3,4)):
    k=validate(m);H=m['worlds'];P=m['probes'];n=len(H);full=(1<<n)-1
    if not m['stable']:return {'binding':k,'status':'UNQUALIFIED_CUT'}
    if n>18 or len(P)>2500:return {'binding':k,'status':'UNKNOWN_SEARCH_SCOPE','reason':'reference planner bounded at 18 worlds and 2500 offered probes'}
    labels={}
    for i,h in enumerate(H):labels[h['goal']]=labels.get(h['goal'],0)|(1<<i)
    signatures={};reps={}
    # Exact structural quotient of probes by complete outcome relation; only
    # minimum price representative is necessary for minimax on the fixed model.
    # Renaming outcome values is not needed for this implementation.
    for p in P:
        sv=atom([sorted(map(atom,p['responses'][h['id']])) for h in H])
        old=signatures.get(sv)
        if old is None or (p['cost'],p['id'])<(old['cost'],old['id']):signatures[sv]=p
    for p in sorted(signatures.values(),key=lambda z:z['id']):
        rr={}
        for i,h in enumerate(H):
            for o in p['responses'][h['id']]:
                v=atom(o);rr[v]=rr.get(v,0)|(1<<i)
        reps[p['id']]=(p['cost'],rr)
    @lru_cache(None)
    def C(B):
        return (B.bit_count()**2-sum((B&L).bit_count()**2 for L in labels.values()))//2
    @lru_cache(None)
    def edges(B):
        out=[]
        for id,(c,rs) in reps.items():
            kk=tuple((o,K) for o,M in sorted(rs.items()) if (K:=B&M))
            # With a stable hidden world and reusable probes, a self successor
            # can defeat any guaranteed progress at this first action.
            if any(K==B for o,K in kk):continue
            out.append((id,c,kk))
        return tuple(out)
    @lru_cache(None)
    def V(B):
        if C(B)==0:return (0,None)
        opts=[]
        for id,c,kk in edges(B):
            vals=[V(K)[0] for _,K in kk]
            if None not in vals:opts.append((c+max(vals),id))
        return min(opts) if opts else (None,None)
    @lru_cache(None)
    def Bval(B,b):
        # Residual objective is conflicting pair count, not number of passing tests.
        best=(C(B),None)
        for id,c,kk in edges(B):
            if c>b:continue
            v=max(Bval(K,b-c)[0] for _,K in kk)
            if v<best[0]:best=(v,id)
        return best
    def policy(B,b=None):
        value,id=V(B) if b is None else Bval(B,b)
        if id is None:return {'stop':sorted(h['id'] for i,h in enumerate(H) if (B>>i)&1)}
        _,c,kk=next(t for t in edges(B) if t[0]==id)
        return {'probe':id,'on':{o:policy(K,None if b is None else b-c) for o,K in kk}}
    candidates=[]
    for p in P:
        parts={}
        for h in H:
            for o in p['responses'][h['id']]:parts.setdefault(atom(o),set()).add(h['id'])
        ids={h['id']:i for i,h in enumerate(H)}
        rem=max(C(sum(1<<ids[h] for h in s)) for s in parts.values())
        candidates.append({'id':p['id'],'kind':p['kind'],'cost':p['cost'],'worst_residual_pairs':rem,
                           'guaranteed_gain':C(full)-rem,'possible_gain':C(full)-min(C(sum(1<<ids[h] for h in s)) for s in parts.values())})
    value=V(full)[0]
    return {'binding':k,'status':'CERTIFIED_COST_WITHIN_FAMILY' if value is not None else 'NO_GUARANTEED_DISCRIMINATION_IN_FAMILY',
            'initial_conflicting_pairs':C(full),'min_worst_cost':value,'tree':policy(full) if value is not None else None,
            'budget_frontier':{str(b):{'worst_residual_pairs':Bval(full,b)[0],'tree':policy(full,b)} for b in budgets},
            'candidate_response_quotient':{'offered':len(P),'distinct_response_profiles':len(reps)},
            'first_probe_ranking':sorted(candidates,key=lambda t:(-Fraction(t['guaranteed_gain'],t['cost']),t['cost'],t['id']))[:8],
            'nonshrinking_probe_count':sum(t['guaranteed_gain']==0 for t in candidates)}

def independent(m,c):
    """Check finite worst-case Bellman values using sets, not the compiler bitset
    solver or its quotient. Recompute policy paths and worst costs independently.
    """
    k=validate(m);need(k==c['binding'],'stale probe model')
    if not m['stable']:need(c=={'binding':k,'status':'UNQUALIFIED_CUT'},'unstable qualification');return
    H={h['id']:h['goal'] for h in m['worlds']};P={p['id']:p for p in m['probes']};root=frozenset(H)
    if len(H)>18 or len(P)>2500:
        need(c=={'binding':k,'status':'UNKNOWN_SEARCH_SCOPE','reason':'reference planner bounded at 18 worlds and 2500 offered probes'},'budget cap promoted');return
    def conflict(K):return sum(H[a]!=H[b] for a in K for b in K if a<b)
    # Avoid repeated re-evaluation of all candidate probes by memoizing exact
    # set partitions for every reachable hypothesis subset (not by solver's quotient).
    @lru_cache(None)
    def children(K,pid):
        d={};p=P[pid]
        for h in K:
            for o in p['responses'][h]:d.setdefault(atom(o),set()).add(h)
        return {z:frozenset(v) for z,v in d.items()}
    # Independently quotient by the unordered family of possible world sets,
    # including overlapping sets for nondeterministic replies. The producer's
    # signature uses named reply vectors; this checker ignores names.
    global_sets={}
    for id,p in P.items():
        q=tuple(sorted({tuple(sorted(v)) for v in children(root,id).values()}))
        if q not in global_sets or (p['cost'],id)<(P[global_sets[q]]['cost'],global_sets[q]):global_sets[q]=id
    @lru_cache(None)
    def actions(K):
        seen={}
        for id in global_sets.values():
            p=P[id]
            ch=children(K,id)
            if K in ch.values():continue
            q=tuple(sorted({tuple(sorted(v)) for v in ch.values()}))
            seen[q]=min(p['cost'],seen.get(q,p['cost']))
        return [(fee,tuple(frozenset(v) for v in q)) for q,fee in seen.items()]
    @lru_cache(None)
    def until(K):
        if not conflict(K):return 0
        values=[]
        for fee,ks in actions(K):
            r=[until(B) for B in ks]
            if None not in r:values.append(fee+max(r))
        return min(values) if values else None
    @lru_cache(None)
    def residual(K,b):
        opts=[conflict(K)]
        for fee,ks in actions(K):
            if fee<=b:opts.append(max(residual(B,b-fee) for B in ks))
        return min(opts)
    def replay(T,K,seen):
        if set(T)=={'stop'}:
            need(set(T['stop'])==set(K),'incorrect residual world support')
            return 0,conflict(K)
        pid=T['probe'];need(set(T)=={'probe','on'} and pid in P,'invalid probe')
        ch=children(K,pid);need(K not in ch.values() and set(ch)==set(T['on']),'missing or nonshrinking response')
        cc=[replay(T['on'][o],s,seen|{pid}) for o,s in ch.items()]
        return P[pid]['cost']+max(q for q,_ in cc),max(z for _,z in cc)
    want=until(root)
    need(c['initial_conflicting_pairs']==conflict(root) and c['min_worst_cost']==want,'incorrect optimal budget')
    if want is None:need(c['tree'] is None and c['status']=='NO_GUARANTEED_DISCRIMINATION_IN_FAMILY','false guarantee')
    else:need(c['status']=='CERTIFIED_COST_WITHIN_FAMILY' and replay(c['tree'],root,set())==(want,0),'bad winning plan')
    for b,t in c['budget_frontier'].items():
        k=int(b);w,r=replay(t['tree'],root,set())
        need(w<=k and r==t['worst_residual_pairs']==residual(root,k),'false finite budget bound')
    # Independently inspect the first-probe scores and their order, including
    # nondeterministic overlapping response outcomes.
    allrank=[]
    named_profiles=set()
    for id,p in P.items():
        named_profiles.add(atom([sorted(map(atom,p['responses'][h['id']])) for h in m['worlds']]))
        vals=[conflict(K) for K in children(root,id).values()]
        allrank.append({'id':id,'kind':p['kind'],'cost':p['cost'],'worst_residual_pairs':max(vals),
                        'guaranteed_gain':conflict(root)-max(vals),'possible_gain':conflict(root)-min(vals)})
    need(c['candidate_response_quotient']=={'offered':len(P),'distinct_response_profiles':len(named_profiles)},'misreported candidate quotient')
    allrank.sort(key=lambda t:(-Fraction(t['guaranteed_gain'],t['cost']),t['cost'],t['id']))
    need(c['first_probe_ranking']==allrank[:8] and c['nonshrinking_probe_count']==sum(x['guaranteed_gain']==0 for x in allrank),'incorrect first recommendation')
    return {'independent_set_bellman_subproblems':until.cache_info().currsize,'residual_subproblems':residual.cache_info().currsize}

def blind(m,budget_frontier=(0,1,2,3,4)):
    # Fixed enumeration, no adaptive reordering; finished branches stop already
    # homogeneous. Remaining branches all spend the same prefix costs.
    H={h['id']:h['goal'] for h in m['worlds']};root=frozenset(H)
    def C(K):return sum(H[a]!=H[b] for a in K for b in K if a<b)
    Ks={root};spent=0;records={0:C(root)};finished=0 if not C(root) else None
    for p in m['probes']:
        if not any(C(K) for K in Ks):break
        nxt=set()
        for K in Ks:
            if not C(K):nxt.add(K);continue
            d={}
            for h in K:
                for o in p['responses'][h]:d.setdefault(atom(o),set()).add(h)
            nxt.update(frozenset(x) for x in d.values())
        spent+=p['cost'];Ks=nxt;records[spent]=max(C(K) for K in Ks)
        if records[spent]==0:finished=spent;break
    return {'worst_full_schedule_cost':finished,'residual_by_budget':{str(b):records[max(k for k in records if k<=b)] for b in budget_frontier}}
