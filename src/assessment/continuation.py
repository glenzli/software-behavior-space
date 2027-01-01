"""Typed finite continuation admission/readout. Providers own all source/transport facts.

Only checker-created ports may enter this owner. Roster completeness, prefix,
upper candidate and coherent lower witness are distinct; no source solver here.
"""
from collections import Counter
from ..certificate_dag import ports
from ..feedback.runtime import digest
from ..feedback.monitor import validate, evaluate
from ..obligation.machine import need

TARGET_STATES = ("QUALIFIED_TARGET", "OPEN_CONTINUATION", "OPEN_BEFORE_CUT")
DISPOSITIONS = ("CUT_REACHED", "QUALIFIED_NO_SELECTED_CUT", "OPEN_BEFORE_CUT", "UPPER_CANDIDATE_CUT")


def known(kind, scope, value):
    return ports.port(kind, scope, value)


def absent(kind, scope):
    return ports.port(kind, scope, known=False)


def values(scope, facts, kinds):
    need(len(facts) == len(kinds), "CONTINUATION_PORT_COUNT")
    result = []
    for p, kind in zip(facts, kinds):
        ports.valid(p)
        need(digest(p["scope"]) == digest(scope) and p["kind"] == kind, "CONTINUATION_PORT_SCOPE_TYPE")
        result.append(p["value"])
    return result


def same_member(m, x):
    return x is not None and all(x[k] == m[k] for k in ("memberRef", "contextRef"))


def qualify(meta, prefix, candidate, transport, lower, gaps):
    """Fixed local rule; no ambient view, epoch, proof cache or source file reads."""
    scope = meta["scope"]
    m, p, c, t, w, g = values(scope, (meta, prefix, candidate, transport, lower, gaps),
                             ("STATUS", "PREFIX", "ROW", "ROW", "WITNESS", "GAPS"))
    need(m is not None and m["disposition"] in DISPOSITIONS and type(g) is list and digest(m["context"])==m["contextRef"],
         "CONTINUATION_MEMBER_META")
    if p is not None:
        need(same_member(m, p) and p["prefixRef"] == m["cutRef"] and
             p["clockKind"] == scope["prefixClockKind"] and
             all(x is None or (type(x) is int and x>=0) for x in (p["knownCutClock"],p["knownPrefixClock"])) and
             (p["knownCutClock"] is None or (p["knownPrefixClock"] is not None and
               p["knownCutClock"]<=p["knownPrefixClock"])), "CONTINUATION_PREFIX_IDENTITY")
    if m["disposition"] in ("CUT_REACHED", "QUALIFIED_NO_SELECTED_CUT"):
        need(p is not None, "CONTINUATION_LOWER_PREFIX_REQUIRED")
    if m["disposition"] == "UPPER_CANDIDATE_CUT":
        need(p is None, "CONTINUATION_FALSE_LOWER_PREFIX")
    if m["disposition"] == "OPEN_BEFORE_CUT":
        # A known prefix before the selected cut is permitted without the cut's clock.
        need(p is None or p["knownCutClock"] is None,"CONTINUATION_FALSE_CUT_CLOCK")
    if c is not None:
        need(same_member(m, c) and c["phase"] == scope["targetPhase"] and
             c["clockKind"] == scope["clockKind"] and type(c["targetClock"]) is int and c["targetClock"]>=0
             and (scope["H"] is None or c["targetClock"]<=scope["H"]), "CONTINUATION_TARGET_SCOPE")
    if t is None:
        need(w is None and g and type(g[0]["reason"]) is str and g[0]["cutRef"]==m["cutRef"],
             "CONTINUATION_OPEN_REQUIRES_GAP")
        status = "OPEN_BEFORE_CUT" if m["disposition"] == "OPEN_BEFORE_CUT" else "OPEN_CONTINUATION"
        return {"status": known("STATUS", scope, {**m, "targetStatus": status}),
                "prefix": prefix, "target": absent("ROW",scope), "lower": absent("WITNESS",scope),
                "gaps": gaps}
    need(m["disposition"] != "OPEN_BEFORE_CUT" and c is not None and not g and same_member(m,t)
         and t["sourceCutRef"] == m["cutRef"] and t["targetRef"] == c["targetRef"]
         and t["clockKind"] == scope["clockKind"] and t["qualifiedUpper"] is True,
         "CONTINUATION_TRANSPORT_JOIN")
    need(t["kind"] == ("DIRECT_NO_CUT_TARGET" if m["disposition"] == "QUALIFIED_NO_SELECTED_CUT"
                       else "SAME_CONTEXT_CONTINUATION"), "CONTINUATION_TRANSPORT_PHASE")
    if w is not None:
        need(p is not None and same_member(m,w) and
             w["sourceCutRef"] == t["sourceCutRef"] and w["targetRef"] == t["targetRef"] and
             w["transportRef"] == t["transportRef"] and w["witnessRef"],
             "CONTINUATION_LOWER_JOIN")
    elif m["disposition"] == "QUALIFIED_NO_SELECTED_CUT":
        raise ValueError("CONTINUATION_DIRECT_PATH_NEEDS_WITNESS")
    return {"status": known("STATUS",scope,{**m,"targetStatus":"QUALIFIED_TARGET"}),
            "prefix":prefix,"target":candidate,"lower":lower,"gaps":gaps}


def readout(status, prefix, target, lower, gaps, demand):
    scope = status["scope"]
    m,p,t,w,g,q = values(scope, (status,prefix,target,lower,gaps,demand),
                          ("STATUS","PREFIX","ROW","WITNESS","GAPS","ROW"))
    need(m is not None and m["targetStatus"] in TARGET_STATES and q is not None and type(g) is list,
         "CONTINUATION_READOUT")
    need((m["targetStatus"]=="QUALIFIED_TARGET") == (t is not None)
         and (w is None or t is not None),"CONTINUATION_READOUT_PHASE")
    labels={}
    need(q["targetPhase"] == scope["targetPhase"] and q["clockKind"] == scope["clockKind"]
         and q["goals"],"CONTINUATION_DEMAND_SCOPE")
    for name, expr in q["goals"].items():
        validate(expr)
        if t is None:
            labels[name] = {"classification":m["targetStatus"],"reason":g[0]["reason"],"evaluated":False}
        else:
            # Existing monitor receives only the provider-qualified target environment.
            bad,why=evaluate(expr,t["observation"])
            labels[name]={"classification":"UNKNOWN_OBSERVATION" if bad is None else "BAD" if bad else "PASS",
                          "reason":why,"evaluated":True}
    value={**m,"prefixRef":None if p is None else p["prefixRef"],
           "knownCutClock":None if p is None else p["knownCutClock"],
           "knownPrefixClock":None if p is None else p["knownPrefixClock"],
           "prefixClockKind":scope["prefixClockKind"],"targetClockKind":scope["clockKind"],
           "targetRef":None if t is None else t["targetRef"],
           "possibleTargetClock":None if t is None else t["targetClock"],
           "qualifiedLowerTargetClock":None if w is None else t["targetClock"],
           "lowerWitnessRef":None if w is None else w["witnessRef"],
           "upperTarget":"OPEN_TAIL" if t is None else "EXACT_CONDITIONAL_TARGET",
           "gaps":g,"labels":labels,"actualRuntime":"UNKNOWN","actualCompletionClock":None}
    return {"readout":known("ROW",scope,value)}


def aggregate(coverage, demand, *reports):
    """Independent roster coverage and lower nonvacuity are never inferred from a monitor."""
    scope=coverage["scope"]
    c,q,*rows=values(scope,(coverage,demand,*reports),("COVERAGE","ROW",*["ROW"]*len(reports)))
    need(c is not None and q is not None and rows and all(r is not None for r in rows),
         "CONTINUATION_COVERAGE")
    by={r["memberRef"]:r for r in rows}
    point_members=c["pointMembers"]
    all_ids=[ref for ids in point_members.values() for ref in ids]
    need(len(by)==len(rows)==len(all_ids)==len(set(all_ids)) and set(by)==set(all_ids)
         and all(ids and all(by[x]["pointRef"]==point for x in ids) for point,ids in point_members.items()),
         "CONTINUATION_REQUIRED_MEMBER_ROSTER")
    goal_reports={}
    for goal in q["goals"]:
        results={}
        for point, ids in point_members.items():
            members=[by[i] for i in ids]
            count=Counter(r["labels"][goal]["classification"] for r in members)
            bad=[r["lowerWitnessRef"] for r in members if
                 r["labels"][goal]["classification"]=="BAD" and r["lowerWitnessRef"] is not None]
            possible_bad=[r["memberRef"] for r in members if
                          r["labels"][goal]["classification"]=="BAD" and r["lowerWitnessRef"] is None]
            lower_nonempty=any(r["lowerWitnessRef"] is not None for r in members)
            upper_complete=c["sourceRosterClosed"] is True and all(
                 r["upperTarget"]=="EXACT_CONDITIONAL_TARGET" for r in members)
            verdict="UNSAT" if bad else "SAT" if (lower_nonempty and upper_complete and count["PASS"]==len(ids)) else "UNKNOWN"
            results[point]={"status":verdict,"counts":dict(count),"possibleUpperBad":possible_bad,
                            "qualifiedBadWitnessRefs":bad,"nonemptyTargetLower":lower_nonempty,
                            "completeUpper":upper_complete}
        states=[r["status"] for r in results.values()]
        goal_reports[goal]={"status":"UNSAT" if "UNSAT" in states else "SAT" if all(s=="SAT" for s in states) else "UNKNOWN",
                            "points":results}
    return {"result":known("ROW",scope,{"goals":goal_reports,"sourceRosterClosed":c["sourceRosterClosed"],
                 "requiredMemberRefs":all_ids,"actualRuntime":"UNKNOWN","newActualRows":0})}
