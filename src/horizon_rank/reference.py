"""Optional independent finite census. Never invoked by routine issue or check."""
from collections import Counter

from ..environment import coarse
from ..feedback.runtime import digest
from ..obligation.machine import need
from . import certificate, frontier


def bounded(model,masks,phase):
    h,arrival=divmod(phase,2)
    states={model["initial"]}
    for depth in range(h+1):
        if depth==h and not arrival:
            return True
        if any(not masks[s] or not set(model["required"][s])<=set(masks[s]) for s in states):
            return False
        if depth==h:
            return True
        nxt=set()
        for s in states:
            for a in masks[s]:
                e=model["rows"][s][a]
                if e["kind"]!="pass":
                    return False
                nxt.add(e["to"])
        states=nxt
    raise ValueError("REFERENCE_HORIZON")


def count(model,masks,length):
    live=Counter({model["initial"]:1})
    for _ in range(length):
        nxt=Counter()
        for s,n in live.items():
            for a in masks[s]:
                e=model["rows"][s][a]
                if e["kind"]=="pass":
                    nxt[e["to"]]+=n
        live=nxt
    return sum(live.values())


def run():
    model,obs,scope=certificate.admitted();length=certificate.LENGTH
    ids=coarse._domain(model,obs)
    need(len(ids)==12 and len(model["rows"])==9,"REFERENCE_DOMAIN")
    target=frontier.issue(model,obs,scope,length)
    result=frontier.verify(model,obs,scope,length,target)
    # Shortest locally invalid state is reached within |S|-1 passes, shortest
    # bad edge within |S|. Beyond that all-prefix closure has stabilized.
    phases=list(range(2*(len(model["rows"])+1)+2))
    best={p:None for p in phases if p>=2*length};hist=Counter();cases=[]
    for bits in range(1<<len(ids)):
        removed={i for i in range(len(ids)) if bits>>i&1}
        masks=coarse._masks(model,obs,ids,removed)
        n=count(model,masks,length)
        first=None
        for p in phases:
            ok=bounded(model,masks,p)
            if not ok and first is None:
                first=p
            if p>=2*length and ok:
                best[p]=n if best[p] is None else max(best[p],n)
            need(ok==(first is None),"REFERENCE_NONMONOTONE")
        hist[str(first)]+=1
        cases.append([bits,first,n])
    for p,v in best.items():
        h,a=divmod(p,2); q=frontier.query(result,length,h,bool(a))
        need(q["maxWords"]==v,"REFERENCE_ENVELOPE_MISMATCH")
    return {"format":"sbs.horizon-rank-reference/1","scopeRef":digest(scope),"masks":len(cases),
            "boundedChecks":len(cases)*len(phases),"histogram":dict(hist),"phaseProfile":{str(p):v for p,v in best.items()},
            "rankCoverNodes":result["nodeChecks"],"caseDigest":digest(cases),"liveRuntime":"UNKNOWN"}
