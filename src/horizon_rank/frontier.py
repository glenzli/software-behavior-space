"""Parametric closed stationary-mask envelope; reuse native deletion witness kernel.

Scope: maximum fixed-L admitted passing word count, at horizons >= L.
Not dynamic strategies, not new observations, not open relation feasibility.
"""
from collections import Counter, defaultdict
from heapq import heappop, heappush

from ..environment import coarse
from ..enforcement.domain import census
from ..feedback.runtime import digest
from ..obligation.machine import need
from . import rank

FORMAT="sbs.stationary-horizon-frontier/1"
LIMIT=4096


def _domain(arena, observations, length):
    need(type(length) is int and 0<=length<=100,"HORIZON_WORD_LENGTH")
    need(all(e["kind"]!="unknown" for row in arena["rows"].values() for e in row.values()),"HORIZON_OPEN_RELATION")
    ids=coarse._domain(arena,observations)
    need(len(ids)<=24,"HORIZON_OPTIONAL_LIMIT")
    return ids


def _binding(arena,observations,scope,length):
    return {"arenaRef":digest(arena),"observationRef":digest(observations),"scopeRef":digest(scope),"wordLength":length}


def _branch(arena,obs,ids,disabled,proof):
    first=proof["first"]
    need(first["unknown"] is None,"HORIZON_OPEN_RELATION")
    f=min((first[k] for k in ("blocked","bad") if first[k] is not None),
          key=lambda r:(r["phase"],r["kind"],r["word"]),default=None)
    if f is None:
        return None,[]
    need(f["kind"] in ("bad","deadlock"),"HORIZON_REQUIRED_MASK")
    children=[disabled|{i} for i in coarse._cuts(arena,obs,ids,f["word"],disabled,f["kind"])]
    return f["phase"],children


def _envelope(intervals,length):
    # Union upper envelope of active stationary masks, never combine their languages.
    floor=2*length
    events=defaultdict(Counter)
    events[floor]
    for it in intervals:
        lo=max(floor,it["fromPhase"]); hi=it["throughPhase"]; n=it["words"]
        if hi is not None and hi<lo:
            continue
        events[lo][n]+=1
        if hi is not None:
            events[hi+1][n]-=1
    active=Counter();heap=[];out=[]
    for q in sorted(events):
        for n,change in events[q].items():
            if change>0:
                heappush(heap,-n)
            active[n]+=change
            need(active[n]>=0,"HORIZON_INTERVAL_BALANCE")
        while heap and not active[-heap[0]]:
            heappop(heap)
        value=-heap[0] if heap else None
        if out and out[-1]["words"]==value:
            continue
        if out:
            out[-1]["throughPhase"]=q-1
        out.append({"fromPhase":q,"throughPhase":None,"words":value})
    return out


def _activate(nodes, length):
    starts={frozenset():0}; intervals=[]
    for disabled,(phase,words,children) in sorted(nodes.items(),key=lambda x:(len(x[0]),sorted(x[0]))):
        need(disabled in starts,"HORIZON_UNREACHABLE_NODE")
        lo=starts[disabled];hi=None if phase is None else phase-1
        if hi is None or lo<=hi:
            intervals.append({"disabled":sorted(disabled),"fromPhase":lo,"throughPhase":hi,"words":words})
        for child in children:
            need(phase is not None,"HORIZON_SAFE_CHILD")
            start=max(lo,phase)
            starts[child]=min(start,starts.get(child,start))
    need(starts.keys()==nodes.keys(),"HORIZON_ACTIVATION_COVERAGE")
    return {"intervals":intervals,"envelope":_envelope(intervals,length)}


def issue(arena, observations, scope, length, *, budget=LIMIT):
    ids=_domain(arena,observations,length)
    need(type(budget) is int and 1<=budget<=LIMIT,"HORIZON_SEARCH_BUDGET")
    pending=[frozenset()];tree={}
    while pending:
        disabled=pending.pop()
        if disabled in tree:
            continue
        if len(tree)>=budget:
            return {"status":"UNKNOWN","reason":"SEARCH_BUDGET","examined":len(tree),"liveRuntime":"UNKNOWN"}
        masks=coarse._masks(arena,observations,ids,disabled)
        proof=rank.issue(arena,masks,scope)
        words=census(arena,length,masks)["safe"]
        phase,children=_branch(arena,observations,ids,disabled,proof)
        tree[disabled]={"disabled":sorted(disabled),"rank":proof,"words":words}
        pending.extend(children)
    result={"format":FORMAT,**_binding(arena,observations,scope,length),"optional":[list(x) for x in ids],
            "nodes":sorted(tree.values(),key=lambda x:(len(x["disabled"]),x["disabled"])),"liveRuntime":"UNKNOWN"}
    result["result"]=_derive(arena,observations,scope,length,result)
    return result


def _derive(arena,observations,scope,length,candidate):
    ids=_domain(arena,observations,length)
    need(candidate["optional"]==[list(x) for x in ids],"HORIZON_SLOT_BINDING")
    result=candidate["nodes"]
    need(type(result) is list and 1<=len(result)<=LIMIT,"HORIZON_NODE_LIMIT")
    data={};expected={frozenset()};state_checks=parent_checks=edge_checks=0
    prev=None
    for row in result:
        need(type(row) is dict and set(row)=={"disabled","rank","words"} and type(row["disabled"]) is list
             and all(type(i) is int and 0<=i<len(ids) for i in row["disabled"])
             and row["disabled"]==sorted(set(row["disabled"])) and
             type(row["words"]) is int and row["words"]>=0,"HORIZON_NODE")
        order=(len(row["disabled"]),row["disabled"])
        need(prev is None or prev<order,"HORIZON_NODE_ORDER")
        prev=order; disabled=frozenset(row["disabled"])
        masks=coarse._masks(arena,observations,ids,disabled)
        counts=rank.verify(arena,masks,scope,row["rank"])
        state_checks+=counts["reached"];parent_checks+=counts["parentChecks"];edge_checks+=counts["edgeChecks"]
        need(row["words"]==census(arena,length,masks)["safe"],"HORIZON_WORD_COUNT")
        phase,children=_branch(arena,observations,ids,disabled,row["rank"])
        data[disabled]=(phase,row["words"],children)
        expected.update(children)
    need(data.keys()==expected,"HORIZON_CORE_COVERAGE")
    return {"nodeChecks":len(data),"distanceChecks":state_checks,"parentChecks":parent_checks,"edgeChecks":edge_checks,
            **_activate(data,length)}


def verify(arena,observations,scope,length,candidate):
    expected=_binding(arena,observations,scope,length)
    need(type(candidate) is dict and set(candidate)=={"format",*expected,"optional","nodes","result","liveRuntime"}
         and candidate["format"]==FORMAT and candidate["liveRuntime"]=="UNKNOWN"
         and all(candidate[k]==v for k,v in expected.items()),"HORIZON_BINDING")
    actual=_derive(arena,observations,scope,length,candidate)
    need(actual==candidate["result"],"HORIZON_ENVELOPE")
    return actual


def query(result,length,horizon,arrival=False):
    """Read an envelope already accepted by verify."""
    need(type(horizon) is int and length<=horizon<=100 and type(arrival) is bool,"HORIZON_QUERY")
    q=2*horizon+int(arrival)
    row=next(i for i in result["envelope"] if i["fromPhase"]<=q
             and (i["throughPhase"] is None or q<=i["throughPhase"]))
    return {"phase":q,"status":"SAT" if row["words"] is not None else "UNSAT","maxWords":row["words"]}


def evaluate(arena,observations,scope,length,candidate,horizon,arrival=False):
    """Safely inspect a supplied untrusted frontier receipt."""
    result=verify(arena,observations,scope,length,candidate)
    return query(result,length,horizon,arrival)
