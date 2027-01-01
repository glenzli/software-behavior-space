"""Controlled hypothesis families over source-qualified Paint/Storybook slices."""
from planner import *
import hashlib
from pathlib import Path

def paint(N):
    # Directly reuse accepted typed query relation rather than invent result
    # labels. Candidate policies are alternatives in controlled hypothesis
    # universe, not current implementation ambiguities.
    src=prev.prev();core,r,q,f=src.gen_data();rows=r['rows']
    policies={
      'qualified-compatible':lambda x:x['hasA'] and x['hasB'] and x['layerCount']==2,
      'ignore-count':lambda x:x['hasA'] and x['hasB'],
      'ignore-A':lambda x:x['hasB'] and x['layerCount']==2,
      'ignore-B':lambda x:x['hasA'] and x['layerCount']==2,
      'count-only':lambda x:x['layerCount']==2,
      'always-apply':lambda x:True,
      'always-abort':lambda x:False,
      'late-ref':lambda x:x['lateRefSame'],
      'early-ref':lambda x:x['earlyRefSame'],
      'metadata-guard':lambda x:x['metadataBit'] and x['hasA'] and x['hasB'] and x['layerCount']==2,
    }
    names=list(policies);R={};F={}
    for row in rows:
        x=row['input'];rid=row['id'];acts=['apply-old' if policies[h](x) else 'abort' for h in names]
        safe=[]
        for a in acts:
            outcomes=row['suffixes'][a]
            safe.append(bool(outcomes) and all(f({**x,**{'o.'+k:v for k,v in st.items()}}) for st in outcomes))
        mask=sum(1<<i for i,b in enumerate(safe) if not b);R[rid]=(acts,mask,x)
    # Known independent harmless d3/d4 and idle slots; P at most twice. On
    # any root, bad becomes observable when the second P step executes.
    A=sum(__import__('math').comb(N,k)*3**(N-k) for k in range(min(2,N)+1));B=__import__('math').comb(N,2)*3**(N-2) if N>=2 else 0
    H=collections.Counter({(0,0):len(rows)*(A-B)})
    for acts,msk,x in R.values():H[(msk,msk)]+=B
    # All possible root execution recipes reduced by identical candidate
    # response partitions, exactly preserving discrimination.
    by={}
    for rid,(acts,mask,x) in sorted(R.items()):
        dat={}
        for i,a in enumerate(acts):dat[a]=dat.get(a,0)|(1<<i)
        key=tuple(sorted(dat.items()));by.setdefault(key,rid)
    probes=[]
    for j,(z,rid) in enumerate(sorted(by.items(),key=lambda x:x[1])):
        probes.append({'id':'exec-row-'+rid,'cost':1,'responses':dict(z),'kind':'controlled one-row decision execution recipe; deterministic candidate policy and frozen source suffix; not actually run'})
    # Closed mathematical source audit could identify exact candidate guard,
    # but a real source-proof attempt may be inconclusive; never grant it an
    # unearned worst-case guarantee. In the experiment this is an explicit
    # alternative evidence channel with declared cost.
    tab={}
    for i,h in enumerate(names):
        signature=tuple(R[r][0][i] for r in sorted(R))
        tab.setdefault(signature,[]).append(i)
    audit={'id':'proof-guard-complete','cost':4,'responses':{'equivalent-table:'+','.join(names[i] for i in group):sum(1<<i for i in group) for group in tab.values()},
           'kind':'if independently qualified complete decision-table source evidence is delivered, result identifies behaviorally equal table class, not syntactic guard identity; not a promised runtime outcome'}
    audit_uncertain={**audit,'id':'proof-guard-may-fail','responses':{**audit['responses'],'INCONCLUSIVE':(1<<len(names))-1},
        'kind':'realistic unqualified proof attempt may return no new evidence'}
    return names,dict(H),probes,audit,audit_uncertain,{'source':r['meta']['provenance'],'source_scope':r['meta']['scope'],'cut':r['meta']['cut'],
             'row_count':len(rows),'policy_candidates':names,'root_response_patterns':len(by),'population_horizon':N,
             'population':'fixed source row × attempted word length N over P, harmless d3/d4/idle, at most two P steps; independent frames explicitly assumed',
             'first_suffix_outcomes_rechecked':sum(len(row['suffixes'][a]) for row in rows for a in q['actions']),
             'formula':{'per_root_total':A,'per_root_risky_two_step_words':B},'recipes':{rid:{'input':{k:x[k] for k in ('hasA','hasB','layerCount','earlyRefSame','lateRefSame','metadataBit')},'bad_mask':msk} for rid,(a,msk,x) in R.items() if rid in by.values()}}

def story_family(partial=False):
    z=prev.read('local-contracts/results.json')['cases']['story-original'];need(set(z['evaluability']['joint_inductive_factor_ids'])=={'guard-held','native-reference-held','deferred-above-floor'},'source guarded frame')
    names={'frame':set(),'bad-at-0':{0},'bad-at-3':{3},'bad-at-4':{4},'bad-at-0-or-3':{0,3},'bad-at-0-or-4':{0,4},'bad-at-positive':{3,4},'bad-always':{0,3,4}}
    C={};A=['d3','d4','x','idle'];S=['d0','d3','d4','bad']
    def make(h,region,partial=False):
        L=[];U=[]
        for v in (0,3,4):
            s='d'+str(v)
            for a in ('d3','d4'):
                t='d'+str(max(v,int(a[1:])));L.append((s,a,t));U.append((s,a,t))
            L.append((s,'idle',s));U.append((s,'idle',s))
            if partial:
                # x might preserve or violate, no source-qualified lower x.
                for t in (s,'bad'):U.append((s,'x',t))
            else:
                t='bad' if v in region else s;L.append((s,'x',t));U.append((s,'x',t))
        # Terminal after bad; subsequent attempts may fail to execute, but
        # sticky bad prefixes persist. No invented post-guard source behavior.
        return {'scope':{'case':h,'source_guard_frame':z['source_model_digest'],'scope':'known d3/d4 matched workspace fixed owner publishing branch; external x controlled hypotheses, not observed product source; idle frame declared; stop on bad'},
            'upper':automaton(S,A,['bad'],U),'lower':automaton(S,A,[] if partial else ['bad'],L),'scenarios':{'known-root':{'upper':['d0'],'lower':['d0']}}}
    for h,r in names.items():C[h]=make(h,r)
    if partial:C['unqualified-x']=make('unqualified-x',None,True)
    names=list(C);probes=[]
    for v in (0,3,4):
        R={}
        for j,h in enumerate(names):
            p=C[h]['upper'];d=indexed(p);s='d'+str(v);out={'bad' if x=='bad' else 'safe' for x in d[s]['x']}
            # Execution observing safe rules out only candidates for which no
            # such outcome is upper possible; partial hypothesis admits both.
            for r in out:R[r]=R.get(r,0)|(1<<j)
        probes.append({'id':'exec-x-after-'+str(v),'cost':1,'responses':R,'kind':'execute x after known d3/d4 prefix (0=no delivery); hypothetical exact local outcome observation, not run'})
    # A separately qualified finite effects proof could distinguish every
    # exact hypothesis or document remaining partial contract. Failure to
    # derive it is an inconclusive response, not a false result.
    audit={'id':'proof-complete-effect-table','cost':2,'responses':{h:1<<j for j,h in enumerate(names)},'kind':'closed proof result returns relation type, conditional on actual qualified evidence'}
    if partial:audit['responses']['INCONCLUSIVE']=(1<<len(names))-1;audit['kind']='real proof attempt may be inconclusive'
    return C,probes,audit,{'source_frame':z['source_model_digest'],'candidate_family_declared_not_known_production_exhaustive':True,
                           'known_region':'matched owner, publishing true; verified d3/d4 maxima; x unqualified or hypothetical', 'population':'one start scenario × every length-N word over d3,d4,x,idle'}

def control():
    # Supplied exact finite model of five requirement regions plus weights.
    # We will find a deterministic counterexample to greedy and then freeze
    # its explicit table as a controlled example (not a production claim).
    return None
def source_refinement(raw,v):
    """Hypothetical independently certified universal x frame on one
    pre-state region (not a real newly discovered source fact)."""
    import copy
    a=copy.deepcopy(raw);s='d'+str(v)
    a['upper']['edges']=[x for x in a['upper']['edges'] if x!=[s,'x','bad']]
    a['scope']={**a['scope'],'controlled_new_qualification':'all upper x outcomes on deferred='+str(v)+' preserve guard and native reference'}
    need(set(map(tuple,a['upper']['edges']))<=set(map(tuple,raw['upper']['edges'])) and a['lower']==raw['lower'],'qualification polarity')
    return a
def observation_options(N):
    """Same actual accepted correct-Paint relation, changing only the upper
    observation partition; quantify per-scenario risk, not policy candidates."""
    m=prev.paint();F=['hasA','hasB','layerCount'];cost={x:m['features'][x]['cost'] for x in F};row={}
    B=__import__('math').comb(N,2)*3**(N-2) if N>=2 else 0
    need(M.R.shortest(m,[],2,'lo',True) is None,'declared correct concrete driver unexpected failure')
    for i in range(1<<len(F)):
        X={F[j] for j in range(len(F)) if i>>j&1};h={s:M.R.projected(m,X,s) for s in m['states']};adj=collections.defaultdict(set)
        for e in m['edges']['hi'].values():adj[h[e['from']]].add(h[e['to']])
        bad={h[s] for s in m['bad']['hi']};cnt=0
        for s in m['initial']['hi']:
            q={h[s]}
            for _ in range(2):q|={y for x in q for y in adj[x]}
            cnt+=bool(q&bad)
        row[frozenset(X)]={'features':sorted(X),'cost':sum(cost[k] for k in X),'unknown_roots':cnt,'unknown_words':cnt*B,'gain_words':(336-cnt)*B}
    # Increasing marginal gain disproves submodularity of this safe-evidence
    # objective even in an accepted finite source relation.
    a=frozenset(['layerCount']);b=a|{'hasB'}
    ga=row[a|{'hasA'}]['gain_words']-row[a]['gain_words'];gb=row[b|{'hasA'}]['gain_words']-row[b]['gain_words']
    need(ga<gb,'expected non-submodular observation complementarity')
    front={}
    for budget in range(5):
        best=max((v['gain_words'],-v['cost'],v['features']) for v in row.values() if v['cost']<=budget)
        X=frozenset();r=budget
        # One-step gain per declared cost, exact fraction comparison.
        from fractions import Fraction
        while True:
            cand=[(Fraction(row[X|{k}]['gain_words']-row[X]['gain_words'],cost[k]),k) for k in F if k not in X and cost[k]<=r]
            if not cand or max(cand)[0]<=0:break
            _,k=max(cand,key=lambda z:(z[0],z[1]));X=X|{k};r-=cost[k]
        front[str(budget)]={'exact_gain':best[0],'exact_features':best[2],'greedy_gain':row[X]['gain_words'],'greedy_features':sorted(X)}
    need(front['2']['exact_gain']>front['2']['greedy_gain'],'source observation budget counterexample')
    return {'source_binding':digest(m),'per_root_two_step_word_count':B,'options':sorted(row.values(),key=lambda z:z['features']),
            'budget':front,'submodularity_counterexample':{'feature':'hasA','base':['layerCount'],'larger':['hasB','layerCount'],'marginal_base':ga,'marginal_larger':gb}}
