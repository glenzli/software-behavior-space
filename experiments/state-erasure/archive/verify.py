"""Independent local validation of the native SBS quotient receipt, not a new solver."""
from collections import deque,defaultdict
from hashlib import sha256
from pathlib import Path
import json,os
P=Path(__file__).resolve().parent
R=Path(os.environ.get("SBS_ROOT",Path.home()/"lab/code-formalization"))
W=Path(os.environ.get("WAVE_ROOT",R.parent/"wave"))
H=lambda p:sha256(p.read_bytes()).hexdigest()
def load(file):return json.loads((P/file).read_bytes())
Q=load("graph.json"); I=load("source-ir.json")
assert H(P/"source-ir.json")==Q["irSHA"]
assert H(W/I["path"])==H(P/"original.hpp")==Q["source"]==I["sourceSHA"]
assert all(H(R/name)==h for name,h in Q["independentKernel"].items())
for group in I["ops"].values():
    queue=list(group)
    while queue:
        step=queue.pop()
        source=(P/"original.hpp").read_bytes()
        anchor=step["source"]
        assert sha256(source[anchor["start"]:anchor["end"]]).hexdigest()==anchor["sha256"]
        queue.extend(step.get("then",[]))
assert I["aliases"]["owner"].startswith("reference to same owner")
G=Q["full"]; states=G["states"]; rows=G["rows"]
key=lambda x:json.dumps(x,sort_keys=True,separators=(",",":"))
assert len({key(x) for x in states})==len(states)
assert len(rows)==len(states)==252
assert all(type(s["fuel"]) is int and 0<=s["fuel"]<=3 and s["current"] in ("N","A","B")
           and s["callback"]==s["current"] and s["readers"]==sum(x!="X" for x in s["slots"])
           and len(s["retired"])<=3-s["fuel"] and all(x in ("A","B") for x in s["retired"])
           for s in states)

def step(s,a):
    # Independent hand audit of the concrete whole-action formula, deliberately
    # not imported from the qualification interpreter; no atomicity claim.
    t=json.loads(json.dumps(s));name,_,arg=a.partition(":");out=None
    if name=="publish":
        if not s["fuel"]: return None
        t["fuel"]-=1
        if s["current"]!=arg:
            if s["current"]!="N":t["retired"].append(s["current"])
            t["current"]=t["callback"]=arg
        if s["readers"]==0:t["retired"]=[]
        out=not t["retired"]
    elif name=="collect":
        if s["readers"]==0:t["retired"]=[]
        out=not t["retired"]
    else:
        index=int(arg)
        if name=="acquire":
            if s["slots"][index]!="X":return None
            t["readers"]+=1;t["slots"][index]=s["callback"]
        elif name=="release":
            if s["slots"][index]=="X":return None
            t["readers"]-=1;t["slots"][index]="X"
        elif name=="peek":
            if s["slots"][index]=="X":return None
            out=s["slots"][index]
        else:raise AssertionError(a)
    return t,out
actions=["acquire:0","acquire:1","collect","peek:0","peek:1",
         "publish:A","publish:B","publish:N","release:0","release:1"]
for s,r in zip(states,rows):
    assert r["value"] is None
    for a in actions:
        result=step(s,a);e=r["edges"].get(a)
        assert (result is None)==(e is None)
        if result is not None:assert result==(states[e["to"]],e["out"])
    assert set(r["edges"])<=set(actions)
reachable={G["initial"]};agenda=deque(reachable)
while agenda:
    s=agenda.popleft()
    for e in rows[s]["edges"].values():
        if e["to"] not in reachable:reachable.add(e["to"]);agenda.append(e["to"])
assert reachable==set(range(len(states)))
assert len(Q["requests"])==sum(len(r["edges"]) for r in rows)==1402
def follow(path,start=0):
    for a in path:start=rows[start]["edges"][a]["to"]
    return start
assert all(follow(p)==i for i,p in enumerate(Q["paths"]))
def stable(candidate):
    mapped=candidate["map"]; groups=defaultdict(list)
    for i,c in enumerate(mapped): groups[c].append(i)
    assert len(groups)==candidate["states"]
    def signature(i):
        return key({"observation":rows[i]["value"],"edges":{a:{"out":e["out"],"to":mapped[e["to"]]}
            for a,e in rows[i]["edges"].items()}})
    truth=all(len({signature(i) for i in g})==1 for g in groups.values())
    assert truth==candidate["ok"]
    if not truth:
        witness=candidate["witness"];a,b=witness["indices"]
        assert mapped[a]==mapped[b] and witness["states"]==[states[a],states[b]]
        for k,ix in enumerate((a,b)):assert follow(witness["prefixes"][k])==ix
        # All selected state observations are null, so one differing action is minimal.
        assert len(witness["suffix"])==1
        label=witness["suffix"][0]
        assert rows[a]["edges"][label]["out"]!=rows[b]["edges"][label]["out"]
    else: assert all(groups[c] for c in groups)
    return truth
results={name:stable(c) for name,c in Q["candidates"].items()}
assert results=={"valid":True,"validWithDerivedFields":True,"forgetRetired":False,
                 "forgetBorrowedIdentity":False,"forgetCurrent":False}
# Exact equivalence under this allowed alphabet and whole-action observation.
# Verify proposed projection matches the independent formulas on each edge.
for s,r in zip(states,rows):
    for a,e in r["edges"].items():
        t=states[e["to"]]
        if a.startswith("publish:"):
            incoming=a.split(":")[1]
            after=(bool(s["retired"]) or (s["current"]!="N" and s["current"]!=incoming)) and s["readers"]>0
            assert bool(t["retired"])==after and e["out"]== (not after)
        elif a=="collect":
            after=bool(s["retired"]) and s["readers"]>0
            assert bool(t["retired"])==after and e["out"]== (not after)
        else:assert bool(t["retired"])==bool(s["retired"])
nativeStatus="NOT_INVOKED"
matches=0
if (P/"native.json").exists():
    N=load("native.json");assert N["source"]==Q["source"] and N["probeSHA"]==H(P/"probe.cpp") and N["graphSHA"]==H(P/"graph.json")
    assert len(N["results"])==len(Q["requests"])
    for row,trial in zip(N["results"],Q["requests"]):
        i,a=trial["i"],trial["action"]
        expected=rows[i]["edges"][a]
        assert trial["expected"]==expected and trial["path"]==[*Q["paths"][i],a]
        assert row["before"]==states[i] and row["after"]==states[expected["to"]] and row["out"]==expected["out"]
        matches+=1
    nativeStatus="ISOLATED_NATIVE_MATCH"
result={"format":"sbs.raii-independent-check/1","source":Q["source"],"graphSHA":H(P/"graph.json"),
        "sourceIRSHA":H(P/"source-ir.json"),"states":len(states),"rows":sum(len(r["edges"]) for r in rows),
        "projectionChecks":results,"exactWholeActionBooleanFormula":True,"native":nativeStatus,
        "nativeRows":matches,"liveRuntime":"UNKNOWN"}
(P/"verification.json").write_text(json.dumps(result,indent=2)+"\n")
print(json.dumps(result))
