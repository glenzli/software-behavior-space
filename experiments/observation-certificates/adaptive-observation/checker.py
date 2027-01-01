"""Small independent certificate replayer: row collections, no solver or dynamic-program search."""
from hashlib import sha256
import json
from collections import defaultdict

def atom(x):
    return json.dumps(x,ensure_ascii=True,sort_keys=True,separators=(',',':'),allow_nan=False)

def check(ok,msg):
    if not ok:raise ValueError('proof: '+msg)

def verify(g,p):
    # The caller must validate the public game schema before verification. We independently
    # recover the semantic table here; a certificate can never introduce a new model.
    from adaptive import validate
    key=validate(g);check(key==p['binding'],'binding')
    rows=g['rows'];full=tuple(range(len(rows)));A=set(g['actions'])
    if g['qualification']!='complete-stable-cut':
        check(p=={'status':'UNKNOWN','reason':g['qualification'],'binding':key},'unqualified');return
    if p['status']=='UNKNOWN':
        # Absence of a proof, never a lower/upper bound; no claim about impossibility.
        check(set(p)=={'status','reason','binding','max_subproblems'} and p['reason']=='search-budget-exhausted'
              and type(p['max_subproblems']) is int and p['max_subproblems']>0,'unknown format');return
    if p['status']=='NO_ACTION_IN_DECLARED_ROW':
        check(set(p)=={'status','binding','row'} and any(r['id']==p['row'] and not r['allowed'] for r in rows),'intrinsic no-action witness');return
    if p['status']=='NO_SNAPSHOT_POLICY':
        check(set(p)=={'status','binding','exclusions'} and set(p['exclusions'])==A,'exclusion alphabet')
        check(all(r['allowed'] for r in rows),'intrinsic impossibility must not be called an observation failure')
        ids={r['id']:r for r in rows}
        witnesses=[]
        for a,s in p['exclusions'].items():
            check(s in ids and a not in ids[s]['allowed'],'unsupported exclusion')
            witnesses.append(atom(ids[s]['obs']))
        check(len(set(witnesses))==1,'exclusions on distinguishable rows');return
    check(set(p)=={'binding','status','worst','mass_total_cost','mass','policy','lower_at_worst','lower_before_worst','nodes'}
          and p['status']=='CERTIFIED_OPTIMUM','unexpected claim')
    fields=g['cost'];L=p['worst'];expected=p['mass_total_cost']
    check(type(L) is int and L>=0 and type(expected) is int and expected>=0,'numeric claim')
    check(type(p['mass']) is int and p['mass']==sum(r['mass'] for r in rows),'domain mass')
    def split(B,f):
        d=defaultdict(list)
        for i in B:d[atom(rows[i]['obs'][f])].append(i)
        return {k:tuple(v) for k,v in d.items()}
    def upper(B,t,paid):
        if set(t)=={'act'}:
            check(t['act'] in A and all(t['act'] in rows[i]['allowed'] for i in B),'unsafe leaf')
            return paid,paid*sum(rows[i]['mass'] for i in B)
        check(set(t)=={'read','if'} and t['read'] in fields,'read structure')
        f=t['read'];branches=split(B,f)
        check(len(branches)>1 and set(t['if'])==set(branches),'missing or select-only reachable observation')
        check(paid+fields[f]<=L,'budget violated')
        branches=[upper(K,t['if'][o],paid+fields[f]) for o,K in branches.items()]
        return max(w for w,_ in branches),sum(s for _,s in branches)
    check(upper(full,p['policy'],0)==(L,expected),'upper cost differs')
    tab=p['nodes'];checked={}
    def lower(node,B,b):
        h=0
        for i in B:h|=1<<i
        id=str(b)+':'+sha256(h.to_bytes((len(rows)+7)//8,'little')).hexdigest()
        check(node==id and node in tab,'missing / wrong node binding')
        if id in checked:
            old,prev=checked[id]
            check(old==B and prev==b,'aliased distinct obligations');return tab[id]['lower']
        checked[id]=(B,b);v=tab[id]['lower']
        check(v is None or type(v) is int and v>=0,'invalid lower bound')
        if v==0:
            check(set(tab[id])=={'lower'},'extra zero obligation');return 0
        check(set(tab[id])=={'lower','alternatives'},'missing lower obligations')
        check(all(any(a not in rows[i]['allowed'] for i in B) for a in A),'safe action blocks claimed lower bound')
        choices=tab[id]['alternatives'];offered=set()
        for f,c in fields.items():
            if c>b:continue
            splitf=split(B,f)
            if len(splitf)<2:continue
            offered.add(f);check(f in choices,'cheaper first read omitted')
            e=choices[f]
            if set(e)=={'impossible','node'}:
                o=e['impossible'];check(o in splitf and lower(e['node'],splitf[o],b-c) is None,'invalid impossible child')
            else:
                check(v is not None and set(e)=={'all'} and set(e['all'])==set(splitf),'lower read outcome coverage')
                vals=[lower(e['all'][o],K,b-c) for o,K in splitf.items()]
                check(all(n is not None for n in vals) and c*sum(rows[i]['mass'] for i in B)+sum(vals)>=v,'false numeric lower')
        check(offered==set(choices),'extra/unsupported read in lower proof')
        return v
    check(lower(p['lower_at_worst'],full,L)==expected,'missing mass lower')
    if L:check(lower(p['lower_before_worst'],full,L-1) is None,'cheaper worst budget not excluded')
    else:check(p['lower_before_worst'] is None,'invalid zero budget predecessor')
    check(set(checked)==set(tab),'unreachable extra nodes')
