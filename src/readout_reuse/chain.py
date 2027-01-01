"""Narrow independent product-law shortcut; no arbitrary guard optimizer."""
from fractions import Fraction
from ..obligation.machine import need
from .admission import native


def literals(ir):
    need(type(ir) is dict and ir['effects']==[] and ir['updates']=={} and ir['params']==[] and ir['result']=='bool',"NOT_PURE_VALUE_CUT")
    fields={r['name'] for r in ir['state'] if r['type']=='bool'}
    out={}
    def visit(e):
        if type(e) is list and len(e)==3 and e[0]=='and':
            visit(e[1]);visit(e[2]);return
        neg=type(e) is list and len(e)==2 and e[0]=='not'; v=e[1] if neg else e
        need(type(v) is list and len(v)==2 and v[0]=='var' and v[1] in fields,"NOT_SIGNED_BOOL_LITERAL")
        need(v[1] not in out,"REPEATED_LITERAL")
        out[v[1]]=not neg
    visit(ir['expr'])
    return out


def blocks(chain):
    need(type(chain) is list and len(chain)>0,"EMPTY_CHAIN")
    prior={};out=[]
    for item in chain:
        need(type(item) is dict and all(type(k) is str and type(v) is bool for k,v in item.items())
             and prior.items()<item.items(),"NONNESTED_OR_POLARITY_CHANGED")
        out.append(sorted(item.keys()-prior.keys()));prior=item
    return out


def answer(chain,obs):
    return ''.join(str(int(all(obs[k] is v for k,v in item.items()))) for item in chain)


def factor(chain,game):
    adaptive,_=native(); adaptive.validate(game)
    need(game['qualification']=='complete-stable-cut',"CHANGING_OR_INCOMPLETE_CUT")
    parts=blocks(chain);fields=sorted(chain[-1]);rows=game['rows'];cost=game['cost']
    need(set(fields)==cost.keys() and len(rows)==2**len(fields),"NOT_COMPLETE_FACTOR_SUPPORT")
    obs=set();mass=sum(r['mass'] for r in rows); margins={f:{True:0,False:0} for f in fields}
    for r in rows:
        need(all(type(r['obs'][f]) is bool for f in fields),"NOT_BOOL_FACTORS")
        sig=tuple(r['obs'][f] for f in fields)
        need(sig not in obs and r['allowed']==[answer(chain,r['obs'])],"UNQUALIFIED_FACTOR_ROW")
        obs.add(sig)
        for f in fields:margins[f][r['obs'][f]]+=r['mass']
    for r in rows:
        rhs=1
        for f in fields:rhs*=margins[f][r['obs'][f]]
        need(r['mass']*mass**(len(fields)-1)==rhs,"NONPRODUCT_MASS")
    prob={f:Fraction(margins[f][chain[-1][f]],mass) for f in fields}
    need(all(0<p<1 for p in prob.values()),"DEGENERATE_FACTORS")
    ratio={f:cost[f]/(1-prob[f]) for f in fields}
    order=lambda seq:sorted(seq,key=lambda x:(ratio[x],x))
    joint=[f for part in parts for f in order(part)];last=order(fields)
    def mean(ordered):
        survival=Fraction(1);total=Fraction(0)
        for f in ordered:total+=cost[f]*survival;survival*=prob[f]
        return total
    j,w=mean(joint),mean(last)
    inversions=[[a,b] for i,p in enumerate(parts) for q in parts[i+1:] for a in p for b in q if ratio[a]>ratio[b]]
    need(j>=w and (j==w)==(not inversions),"FACTOR_ORDER_CONTRADICTION")
    return {"rows":len(rows),"labelChecks":len(rows),"productChecks":len(rows),"mass":mass,"blocks":parts,
            "worst":sum(cost.values()),"jointOrder":joint,"lastOrder":last,
            "probability":{f:str(x) for f,x in prob.items()},"ratios":{f:str(x) for f,x in ratio.items()},
            "jointTotal":str(j*mass),"lastTotal":str(w*mass),"jointMean":str(j),"lastMean":str(w),
            "deltaMean":str(j-w),"inversions":inversions,"free":j==w}


def tree(chain,order):
    # The block-prefix requirement is essential to the failure label.
    parts=blocks(chain); offset=0
    for part in parts:
        need(set(order[offset:offset+len(part)])==set(part),"NOT_BLOCK_ORDER")
        offset+=len(part)
    need(len(order)==offset,"NOT_BLOCK_ORDER")
    adaptive,_=native()
    def build(i):
        if i==len(order):return {'act':'1'*len(chain)}
        f=order[i];good=chain[-1][f];completed=sum(f not in x for x in chain)
        return {'read':f,'if':{adaptive.atom(good):build(i+1),adaptive.atom(not good):{'act':'1'*completed+'0'*(len(chain)-completed)}}}
    return build(0)
