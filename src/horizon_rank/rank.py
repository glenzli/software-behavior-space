"""A shortest prefix rank on an externally admitted finite stationary arena.

One phase p interleaves C_h (h commands; no final offer check) and A_h
(the same h commands plus the offer check at arrival). A local failed offer
at pass-distance d first fails phase 2*d+1; a terminal edge at d first fails
phase 2*d+2. This is not a clock conversion for different action costs.
"""
from collections import deque

from ..environment.check import _arena
from ..feedback.runtime import digest
from ..obligation.machine import need

FORMAT = "sbs.stationary-phase-rank/1"
KINDS = ("blocked", "bad", "unknown")


def domain(arena, masks):
    initial, horizon, actions, rows, required = _arena(arena)
    need(horizon == "all", "RANK_STATIONARY_ONLY")
    need(type(masks) is dict and masks.keys() == rows.keys()
         and all(type(v) is list and all(type(a) is str for a in v)
                 and v == [a for a in actions if a in v] for v in masks.values()), "RANK_MASK_SCOPE")
    return initial, actions, rows, required


def blocked(required, masks, sid):
    missing = [a for a in required[sid] if a not in masks[sid]]
    return ("mandatory", missing) if missing else ("deadlock", []) if not masks[sid] else (None, [])


def _binding(arena, masks, scope):
    need(type(scope) is dict and bool(scope), "RANK_SCOPE")
    return {"arenaRef": digest(arena), "maskRef": digest(masks), "scopeRef": digest(scope)}


def issue(arena, masks, scope):
    root, actions, rows, required = domain(arena, masks)
    paths, parents, queue = {root: []}, {root: None}, deque([root])
    witnesses = {k: [] for k in KINDS}
    while queue:
        sid = queue.popleft()
        word = paths[sid]
        kind, missing = blocked(required, masks, sid)
        if kind:
            witnesses["blocked"].append({"phase": 2*len(word)+1, "kind": kind, "state": sid,
                                         "word": word, "missing": missing})
            continue
        for a in masks[sid]:
            edge = rows[sid][a]
            if edge["kind"] != "pass":
                witnesses[edge["kind"]].append({"phase": 2*(len(word)+1), "kind": edge["kind"],
                                                "state": sid, "word": word+[a], "reason": edge["reason"]})
            elif edge["to"] not in paths:
                target = edge["to"]
                paths[target] = word+[a]
                parents[target] = [sid,a]
                queue.append(target)
    result = {"format": FORMAT, **_binding(arena,masks,scope),
              "distance": {s:len(paths[s]) if s in paths else None for s in rows}, "parent": parents,
              "first": {k:min(w,key=lambda x:(x["phase"],x["kind"],x["word"])) if w else None
                        for k,w in witnesses.items()}, "liveRuntime": "UNKNOWN"}
    verify(arena,masks,scope,result)
    return result


def verify(arena, masks, scope, receipt):
    """Independent lower/minimality check; no call to issue or a graph search."""
    root, actions, rows, required = domain(arena,masks)
    binding = _binding(arena,masks,scope)
    need(type(receipt) is dict and set(receipt) ==
         {"format",*binding,"distance","parent","first","liveRuntime"}
         and receipt["format"] == FORMAT and receipt["liveRuntime"] == "UNKNOWN"
         and all(receipt[k] == v for k,v in binding.items()), "RANK_BINDING")
    d,p,first = receipt["distance"],receipt["parent"],receipt["first"]
    need(type(d) is dict and d.keys()==rows.keys() and type(d[root]) is int and d[root]==0
         and type(p) is dict and p.keys()=={s for s,v in d.items() if v is not None}
         and p[root] is None and type(first) is dict and set(first)==set(KINDS), "RANK_CARRIER")
    need(all(v is None or type(v) is int and 0<=v<len(rows) and (v!=0 or s==root)
             for s,v in d.items()), "RANK_DISTANCE_RANGE")
    candidates = {k:[] for k in KINDS}
    checked_parents, checked_edges = 0,0
    for sid, dd in d.items():
        if dd is None:
            continue
        if sid != root:
            item = p[sid]
            need(type(item) is list and len(item)==2 and all(type(x) is str for x in item), "RANK_PARENT")
            prev,a = item
            need(prev in d and d[prev] is not None and d[prev]+1==dd and a in masks[prev]
                 and blocked(required,masks,prev)[0] is None
                 and rows[prev][a]=={"kind":"pass","to":sid}, "RANK_PARENT")
            checked_parents+=1
        kind,_ = blocked(required,masks,sid)
        if kind:
            candidates["blocked"].append(2*dd+1)
            continue
        for a in masks[sid]:
            checked_edges+=1
            edge=rows[sid][a]
            if edge["kind"]=="pass":
                need(d[edge["to"]] is not None and d[edge["to"]]<=dd+1,"RANK_PASS_CLOSURE")
            else:
                candidates[edge["kind"]].append(2*dd+2)

    # Parent chains above prove attainable distances. The closure inequalities
    # prove no shorter admitted known-pass path has been omitted.
    for category, values in candidates.items():
        phase=min(values) if values else None
        w=first[category]
        if phase is None:
            need(w is None,"RANK_FALSE_FRONTIER")
            continue
        common={"phase","kind","state","word"}
        need(type(w) is dict and set(w)==common|({"missing"} if category=="blocked" else {"reason"})
             and type(w["phase"]) is int and w["phase"]==phase and type(w["word"]) is list
             and len(w["word"])<=len(rows) and all(type(a) is str for a in w["word"]), "RANK_MINIMUM")
        sid=root
        for i,a in enumerate(w["word"]):
            need(blocked(required,masks,sid)[0] is None and a in masks[sid],"RANK_PREFIX")
            edge=rows[sid][a]
            if category!="blocked" and i+1==len(w["word"]):
                need(w["kind"]==category==edge["kind"] and w["state"]==sid
                     and w["reason"]==edge["reason"] and 2*len(w["word"])==phase,"RANK_TERMINAL")
                break
            need(edge["kind"]=="pass","RANK_PREFIX")
            sid=edge["to"]
        else:
            kind,missing=blocked(required,masks,sid)
            need(category=="blocked" and kind is not None and w["kind"]==kind
                 and w["missing"]==missing and w["state"]==sid and 2*len(w["word"])+1==phase,"RANK_TERMINAL")
    return {"checked":True,"reached":len(p),"parentChecks":checked_parents,"edgeChecks":checked_edges,
            **thresholds(receipt)}


def thresholds(receipt):
    """Use only after acceptance of the rank receipt."""
    rows=receipt["first"]
    known=[rows[k]["phase"] for k in ("blocked","bad") if rows[k] is not None]
    violation=min(known,default=None)
    unknown=rows["unknown"]["phase"] if rows["unknown"] is not None else None
    boundary=min([x for x in (violation,unknown) if x is not None],default=None)
    return {"knownFailurePhase":violation,"unknownPhase":unknown,"firstUncertifiedPhase":boundary}


def query(receipt, horizon, arrival=False):
    """A fixed policy, after verification; UNSAT is not impossibility of another policy.

    Unknown edges stop a certified prefix; the optimistic bound allows them
    to terminate successfully. No claim about consistent concrete completions.
    """
    need(type(horizon) is int and 0<=horizon<=100 and type(arrival) is bool,"RANK_HORIZON")
    phase=2*horizon+int(arrival)
    bounds=thresholds(receipt)
    low=bounds["firstUncertifiedPhase"]; high=bounds["knownFailurePhase"]
    status="SAT" if low is None or phase<low else "UNSAT" if high is not None and phase>=high else "UNKNOWN"
    return {"phase":phase,"status":status,**bounds}


def evaluate(arena,masks,scope,receipt,horizon,arrival=False):
    """Safely inspect a supplied untrusted rank receipt under the admitted inputs."""
    verify(arena,masks,scope,receipt)
    return query(receipt,horizon,arrival)
