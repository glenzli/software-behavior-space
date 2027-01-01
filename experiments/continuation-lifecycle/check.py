"""Fixed archive providers for the common continuation consumer, not current source qualification."""
from collections import Counter
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import sys

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
sys.path.insert(0,str(ROOT))
SHADOW="experiments/shadow-cas-joint/archive/"
STORY="experiments/storybook-observation-phase/"
PYTHON="experiments/python-retained-cut/archive/"
SYNTHETIC="experiments/joint-response-identity/archive/"
# Stage92 exact accepted published receipt and checker are bound by READ_PINS.
# No fallback to private/incomplete proof or source access.
REQUEST_SHA="53cbb19e40dbd664f388d6815e3e182c352ef52e3c59a2d781ee81826a454691"
VIEWS_SHA="2bca7ededce78cdddf541e3500cc09b7c9672217a99afeb39830b43fdec094f0"
EXPECTED_SHA="a5e4c3be4b6e2a8048b62eec6572c9f3ce237ec4f447178c9a69fe1925a688b6"
LIMIT=8*1024*1024


def need(ok,reason):
    if not ok: raise ValueError(reason)


def canonical(x):
    return json.dumps(x,sort_keys=True,separators=(",",":"),ensure_ascii=False,allow_nan=False)


def digest(x):
    return sha256(canonical(x).encode()).hexdigest()


def raw(path):
    p=ROOT/path
    need(p.is_relative_to(ROOT) and all(not q.is_symlink() for q in (p,*p.parents) if q.is_relative_to(ROOT))
         and p.is_file(), "CONTINUATION_FIXED_PATH")
    with p.open("rb") as f: b=f.read(LIMIT+1)
    # Exact existing package markers are intentionally zero bytes. They are
    # pinned as such, and are not typed data/proof documents.
    empty_markers = {"src/assessment/__init__.py", "src/certificate_dag/__init__.py"}
    if path in empty_markers:
        need(len(b)==0,"CONTINUATION_FIXED_EMPTY_MARKER")
    else:
        need(0<len(b)<=LIMIT,"CONTINUATION_FIXED_SIZE")
    return b


def decode(b):
    def unique(xs):
        r={}
        for k,v in xs:
            need(k not in r,"CONTINUATION_DUPLICATE_JSON"); r[k]=v
        return r
    return json.loads(b,object_pairs_hook=unique)


def fixed(path,h):
    b=raw(path);need(sha256(b).hexdigest()==h,"CONTINUATION_FIXED_SHA:"+path)
    return b


def read_pins():
    pins={}
    for line in (HERE/"READ_PINS.sha256").read_text().splitlines():
        h,p=line.split("  ",1);need(p not in pins,"CONTINUATION_DUPLICATE_PIN")
        fixed(p,h);pins[p]=h
    return pins


def read_file(path,pins):
    need(path in pins,"CONTINUATION_PIN_ABSENT:"+path)
    return decode(fixed(path,pins[path]))


def archived(path,pins):
    p=read_file(path,pins)
    need(p["seal"]==digest({k:v for k,v in p.items() if k!="seal"})
         and p["actualRuntime"]=="UNKNOWN" and p["newActualRows"]==0,
         "CONTINUATION_ARCHIVED_AUTHORITY")
    return p


# Verify fixed semantic source/tool bytes before importing existing pure owners.
read_pins()
from src.assessment import continuation as c
from src.certificate_dag import dag
from src.feedback.monitor import validate,evaluate


def scope(case, source_scope, source_path, pins, authority, phase, clock, prefix_clock, H=None):
    return {"case":case,"sourceScopeRef":source_scope,"sourceProofSHA":pins[source_path],
            "authority":authority,"targetPhase":phase,"clockKind":clock,"prefixClockKind":prefix_clock,
            "H":H,"actualRuntime":"UNKNOWN"}


def typed_demand(s, goals, allowed):
    for expr in goals.values():
        validate(expr); stack=[expr]
        while stack:
            e=stack.pop()
            if e[0]=="read": need(tuple(e[1:]) in allowed,"CONTINUATION_MONITOR_ROLE")
            elif e[0]!="lit":stack.extend(e[1:])
    return c.known("ROW",s,{"goals":goals,"targetPhase":s["targetPhase"],"clockKind":s["clockKind"]})


def make_member(s, point, member, ctx, disposition, cut_ref, known_cut_clock,
                known_prefix_clock, target, transport, lower_ref, first_gap,
                *, prefix_known=True):
    """Provider-admitted facts. Never called on an untrusted submitted proof."""
    binding={"memberRef":member,"contextRef":digest(ctx)}
    m={**binding,"pointRef":point,"disposition":disposition,"cutRef":cut_ref,"context":ctx}
    p={**binding,"prefixRef":cut_ref,"knownCutClock":known_cut_clock,
       "knownPrefixClock":known_prefix_clock,"clockKind":s["prefixClockKind"]}
    cand=None if target is None else {**binding,**target,"phase":s["targetPhase"],"clockKind":s["clockKind"]}
    trans=None if transport is None else {**binding,**transport,"sourceCutRef":cut_ref,
            "targetRef":cand["targetRef"],"clockKind":s["clockKind"],"qualifiedUpper":True}
    low=None if lower_ref is None else {**binding,"sourceCutRef":cut_ref,"targetRef":cand["targetRef"],
                         "transportRef":trans["transportRef"],"witnessRef":lower_ref}
    return {"meta":c.known("STATUS",s,m),
            "prefix":c.known("PREFIX",s,p) if prefix_known else c.absent("PREFIX",s),
            "candidate":c.known("ROW",s,cand) if cand is not None else c.absent("ROW",s),
            "transport":c.known("ROW",s,trans) if trans is not None else c.absent("ROW",s),
            "lower":c.known("WITNESS",s,low) if low is not None else c.absent("WITNESS",s),
            "gaps":c.known("GAPS",s,[] if first_gap is None else [{"reason":first_gap,"cutRef":cut_ref}])}


def coverage(s, facts, closed):
    points={}
    for f in facts:
        m=f["meta"]["value"]
        points.setdefault(m["pointRef"],[]).append(m["memberRef"])
    return c.known("COVERAGE",s,{"pointMembers":points,"sourceRosterClosed":closed})


def same_history(m, events):
    ctx=m["context"]
    need(all(e["context"]==ctx and e["invocationRef"]==m["invocationRefs"][e["actor"]]
             and e["actorRef"]==m["actorRefs"][e["actor"]] and e["actualMethodCompletionClock"] is None
             and e["globalOrdinal"]==i+1 for i,e in enumerate(events)), "SHADOW_COMMON_WORLD_OCCURRENCE")
    need(all(a["afterPortRef"]==b["beforePortRef"] and a["after"]==b["before"]
             for a,b in zip(events,events[1:])),"SHADOW_COMMON_ORDERED_PORTS")
    need(digest(events)==m["orderedJournalRef"] and len({e["occurrenceRef"] for e in events})==len(events),
         "SHADOW_COMMON_JOURNAL")


def shadow_transport(member, first, target, middle):
    """Consume already-qualified old same-world seam; do not compare endpoint values alone."""
    t=target["continuation"]
    need(first["actor"]==target["actor"]=="A" and first["invocationRef"]==target["invocationRef"]
         and first["context"]==target["context"]==member["context"]
         and first["phase"]=="claim1" and first["casResponse"]=="observed_cancelled" and target["phase"]=="claim2"
         and first["ownOrdinal"]==1 and target["ownOrdinal"]==2,"SHADOW_COMMON_RETRY_BINDING")
    need(t["ownRetryOccurrenceRef"]==first["occurrenceRef"] and t["sameActorInvocationRef"]==first["invocationRef"]
         and t["entryPortRef"]==target["beforePortRef"] and t["atomicAtRetry"]==first["after"]["atomic"]=="CANCELLED"
         and t["atomicAtResume"]==target["before"]["atomic"] and t["atomicAtResume"] in ("CANCELLED","TERMINAL_CLAIMED")
         and t["noRegression"] is True and t["interveningOccurrenceRefs"]==[e["occurrenceRef"] for e in middle]
         and all(e["actor"]!="A" and e["context"]==member["context"] for e in middle)
         and all(a["afterPortRef"]==b["beforePortRef"] for a,b in zip([first,*middle],[*middle,target]))
         and t["continuationRef"]==digest({k:v for k,v in t.items() if k!="continuationRef"}),
         "SHADOW_COMMON_INTERVENING_SEAM")
    return {"kind":"SAME_CONTEXT_CONTINUATION","transportRef":t["continuationRef"]}


def shadow(pins, request, available):
    proof=archived(SHADOW+"PROOF.json",pins);r=proof["relation"];checked=read_file(SHADOW+"CHECK.json",pins)
    need(checked["checked"] and checked["proofSeal"]==proof["seal"] and r["closedDeclaredScheduler"]
         and r["actualRminus"]==[] and r["actualRplus"]=="OPEN" and r["actualMethodCompletionClock"] is None,
         "SHADOW_COMMON_ARCHIVED_PROOF")
    ids=[m["memberRef"] for m in r["members"]]
    need(r["conditionalLowerMemberRefs"]==r["conditionalUpperMemberRefs"]==ids and len(ids)==6
         and len(set(ids))==len(ids),"SHADOW_COMMON_CARRIER")
    s=scope("shadow",r["scopeRef"],SHADOW+"PROOF.json",pins,r["authority"],request["target"],
            request["clock"],request["clock"],request["H"])
    q=typed_demand(s,request["goals"],{("outcome","result")})
    cells={x["sourceRowIndex"]:x["sourceRowRef"] for x in r["sourceCells"]}
    facts=[]; details=[]
    for m in r["members"]:
        need(m["memberRef"]==digest({k:v for k,v in m.items() if k!="memberRef"})
             and m["actualMethodCompletionClock"] is None and not m["actualActorOccurrenceObserved"],
             "SHADOW_COMMON_MEMBER_IDENTITY")
        ev=m["orderedEvents"]; same_history(m,ev)
        need(all(cells[e["sourceRowIndex"]]==e["sourceRowRef"] for e in ev),"SHADOW_COMMON_SOURCE_ROW")
        own=[e for e in ev if e["actor"]=="A"]
        need(len(own) in (1,2),"SHADOW_COMMON_A_PATH")
        first,target=own[0],own[-1]
        clock=target["globalOrdinal"]; result=target["casResponse"]
        need(0<clock<=s["H"] and target["after"]["terminalOutcomeClock"]["A"]==clock
             and target["after"]["phases"]["A"]=="done" and target["after"]["outcomes"]["A"]==result,
             "SHADOW_COMMON_MODELED_A_TARGET")
        ctx={"scopeRef":r["scopeRef"],"context":m["context"],"invocationRef":m["invocationRefs"]["A"]}
        if len(own)==2:
            cut=first["globalOrdinal"]; middle=ev[cut:clock-1]
            trans=shadow_transport(m,first,target,middle)
            cutref=first["occurrenceRef"]; disp="CUT_REACHED"; qualified_clock=cut
        else:
            need(first["phase"]=="claim1" and first["casResponse"]!="observed_cancelled"
                 and first["continuation"] is None,"SHADOW_COMMON_NO_CUT")
            cut=None;middle=[];cutref=target["occurrenceRef"];disp="QUALIFIED_NO_SELECTED_CUT"
            trans={"kind":"DIRECT_NO_CUT_TARGET","transportRef":digest({"memberRef":m["memberRef"],
                    "targetOccurrenceRef":target["occurrenceRef"],"noSelectedCut":True})};qualified_clock=clock
        admitted=available or not middle
        # The archived local candidate is audit data; no joint witness or upper
        # target use is licensed when the independent transport port is withheld.
        candidate={"targetRef":target["occurrenceRef"],"targetClock":clock,
                   "observation":{"outcome":{"result":result}},
                   "oldTargetJournalPrefixRef":digest(ev[:clock])}
        low=digest({"originalMemberRef":m["memberRef"],"targetRef":target["occurrenceRef"],
                    "transportRef":trans["transportRef"],"semanticScope":s}) if admitted else None
        details.append({"word":m["word"],"oldMemberRef":m["memberRef"],"worldRef":m["context"]["worldRef"],
            "ownerRef":m["context"]["ownerRef"],"epochRef":m["context"]["epochRef"],"invocationRef":m["invocationRefs"]["A"],
            "cutDisposition":disp,"cutOccurrenceRef":first["occurrenceRef"] if cut else None,"cutClock":cut,
            "interveningWord":m["word"][cut:clock-1] if cut else [],
            "interveningOccurrences":[e["occurrenceRef"] for e in middle],"targetOccurrenceRef":target["occurrenceRef"],
            "targetClock":clock,"result":result,"atomicAtResume":target["before"]["atomic"]})
        facts.append(make_member(s,r["pointRef"],m["memberRef"],ctx,disp,cutref,cut,qualified_clock,candidate,
              trans if admitted else None,low,None if admitted else
              "A_NONEMPTY_INTERVENING_RESUMPTION_QUALIFICATION_WITHHELD"))
    return s,q,coverage(s,facts,True),facts,details


def storybook(pins, request):
    p=archived(STORY+"check.json",pins);ledger=read_file(STORY+"archive/EXPECTED.json",pins)
    need(p["checked"] and p["independentOracleMatched"] and ledger["seal"]==p["fineLedgerSeal"]==
         digest({k:v for k,v in ledger.items() if k!="seal"}) and p["scopeRef"]==ledger["scopeRef"]
         and not p["separatePromiseCompletionClockQualified"] and not p["sameWorldContinuationQualified"],
         "STORY_COMMON_OLD_LEDGER")
    s=scope("storybook",p["scopeRef"],STORY+"check.json",pins,ledger["sourceIdentity"]["authority"],
            request["target"],request["clock"],ledger["sourceIdentity"]["observationClockKind"])
    q=typed_demand(s,request["goals"],{("afterPrefix","held"),("outcome","events")})
    facts=[]
    for a in ledger["assignments"]:
        ref=a["conditionalObservationRef"];target=a["target"];n=target["promiseTerminalSeenAtCut"]
        need(target["knownObservationOrdinal"]==1 and
             n==(a["observation"]["afterPrefix"]["phase"]=="settled") and
             target["terminalObservationOrdinal"]==(1 if n else None)
             and target["separatePromiseCompletionClockQualified"] is False,"STORY_COMMON_PHASE")
        ctx={"sourceScopeRef":p["scopeRef"],"assignmentRef":a["assignmentRef"],"responseSlotRef":a["responseSlotRef"],
             "conditionalObservationRef":ref,"identityKind":"DECLARED_OBSERVATION_NOT_ACTUAL_INVOCATION",
             "actualInvocationRef":None,"actualOwnerEpochRef":None,"actualGateOccurrenceRef":None,
             "sameWorldContinuationQualified":False}
        trans={"kind":"DIRECT_NO_CUT_TARGET","transportRef":digest({"observationRef":ref,"terminalAtCut":True})} if n else None
        candidate={"targetRef":ref,"targetClock":1,"observation":a["observation"]} if n else None
        facts.append(make_member(s,a["assignmentRef"],a["assignmentRef"],ctx,
             "QUALIFIED_NO_SELECTED_CUT" if n else "CUT_REACHED",ref,None if n else 1,1,
             candidate,trans,ref if n else None,None if n else "SAME_INVOCATION_TERMINAL_CONTINUATION_UNQUALIFIED"))
    opaque=p["opaqueInvokeLedger"]
    unknown=[r for r in opaque if r["status"]=="SOURCE_OPEN"]
    need(len(opaque)==144 and len(unknown)==72 and len({r["assignmentRef"] for r in opaque})==144
         and all(r["knownObservationOrdinal"] is None and r["terminalObservationOrdinal"] is None
                 and r["firstSourceGap"]=="invoke" for r in unknown)
         and p["opaqueInvokeProjection"]=="OPEN_RESPONSE_SET","STORY_COMMON_OPEN_BEFORE_CUT")
    other=scope("storybook-opaque-invoke",unknown[0]["scopeRef"],STORY+"check.json",pins,
                p["comparisonScopes"]["opaque-invoke"]["authority"],"NOT_ASSESSED_COMPARISON_ONLY",
                "UNQUALIFIED","SOURCE_EVENT_PREFIX_NOT_COMPLETED_OBSERVATION")
    early=[]
    for r in unknown:
        # Exact old early prefix, not observed gate/callback or completion.
        ctx={"scopeRef":r["scopeRef"],"assignmentRef":r["assignmentRef"],"rowRef":r["rowRef"],
             "knownEventPrefix":r["knownEventPrefix"],"observedPrefixHeld":r["observedPrefixHeld"]}
        f=make_member(other,r["assignmentRef"],r["assignmentRef"],ctx,"OPEN_BEFORE_CUT",digest(ctx),None,None,
                      None,None,None,"SOURCE_OPEN_INVOKE_BEFORE_OBSERVATION")
        z=c.qualify(*(f[k] for k in ORDER))
        need(z["prefix"]["status"]=="KNOWN" and z["target"]["status"]==z["lower"]["status"]=="UNKNOWN"
             and z["status"]["value"]["targetStatus"]=="OPEN_BEFORE_CUT","STORY_COMMON_EARLY_PREFIX")
        early.append(z)
    return s,q,coverage(s,facts,True),facts,{"openBeforeCut":len(unknown),"knownOtherContractObservation":len(opaque)-len(unknown),
                "terminalTargetEvaluatedInOtherContract":False,"actualRuntime":"UNKNOWN",
                "openBeforeCutRefs":[r["assignmentRef"] for r in unknown],"comparisonLedgerRef":digest(opaque),
                "comparisonScopeRef":unknown[0]["scopeRef"],"qualifiedEarlyPrefixPorts":early}


def python_retained(pins,request):
    p=archived(PYTHON+"PROOF.json",pins);checked=read_file(PYTHON+"CHECK.json",pins);r=p["relation"]
    need(p["seal"]=="13eee11578203ef63d68fc152b5908323497891b393aa781f897e351acfc2e10",
         "PY_COMMON_EXACT_ACCEPTED_STAGE92")
    need(checked["checked"] and checked["proofSeal"]==p["seal"] and r["broaderSourceCoverage"]=="NOT_REESTABLISHED"
         and r["wholeInvocationCompletionClock"] is None and r["actualRminus"]==[] and r["actualRplus"]=="OPEN"
         and [m["recordIndex"] for m in r["members"]]==[2,5],"PY_COMMON_ARCHIVED_SCOPE")
    s=scope("python",r["scopeRef"],PYTHON+"PROOF.json",pins,r["authority"],request["target"],
            request["clock"],request["cut"])
    q=typed_demand(s,request["goals"],set())
    facts=[]; cut=[]
    for m in r["members"]:
        need(m["wholeInvocationCompletionClock"] is None and not m["actualNativePointerIdentityLogged"]
             and m["candidateCutValueKnown"] and not m["modelRoles"]["actualOwnerEpochEstablished"],
             "PY_COMMON_PREFIX_AUTHORITY")
        ctx={"worldRef":m["worldRef"],"symbolicModelRoles":m["modelRoles"],"recordRef":m["recordRef"]}
        # The source only qualifies this instrumented manifest observation, not a
        # whole-call ordinal or native identity. All terminal ports remain absent.
        facts.append(make_member(s,r["pointRef"],m["memberRef"],ctx,"CUT_REACHED",m["memberRef"],None,None,
                  None,None,None,"ENCLOSING_INVOCATION_CONTINUATION_UNQUALIFIED"))
        expr=request["separateCutComparison"]["jointEntryAndLive"]; validate(expr)
        bad,why=evaluate(expr,m["observation"])
        need(type(bad) is bool and why is None,"PY_COMMON_CUT_READ")
        cut.append({"probeIndex":m["recordIndex"],"oldRecordRef":m["recordRef"],
                    "oldProjectionRef":m["actualModeProjectionRef"],"memberRef":m["memberRef"],
                    "worldRef":m["worldRef"],"cutJointEntryAndLiveLabel":"BAD" if bad else "PASS"})
    a,b=r["members"]
    need(a["observation"]["afterPrefix"]["returned"]==b["observation"]["afterPrefix"]["returned"]
         and a["observation"]["afterPrefix"]["liveProjection"]!=b["observation"]["afterPrefix"]["liveProjection"]
         and a["worldRef"]!=b["worldRef"] and a["recordRef"]!=b["recordRef"],
         "PY_COMMON_DISTINCT_SYMBOLIC_RECORDS")
    # Refuse cross-record candidate identity, not a witnessed terminal failure.
    need(not c.same_member(facts[0]["meta"]["value"],facts[1]["meta"]["value"]),"PY_COMMON_SPLICE")
    return s,q,coverage(s,facts,False),facts,cut


def synthetic(pins, request):
    p=archived(SYNTHETIC+"PROOF.json",pins);checked=read_file(SYNTHETIC+"CHECK.json",pins);r=p["relation"]
    need(checked["checked"] and checked["proofSeal"]==p["seal"] and r["authority"]=="EXPLICIT_FINITE_SYNTHETIC_MODEL_ONLY"
         and r["actualRminus"]==[] and r["actualRplus"]=="OPEN","SYN_COMMON_SCOPE")
    old=read_file(SYNTHETIC+"GOALS.json",pins); goals={g["id"]:g["forbidden"] for g in old["goals"]}
    out={}
    for point_id,names in request["pointGoals"].items():
        point=next(x for x in r["points"] if x["pointId"]==point_id)
        s=scope("synthetic-"+point_id,r["scopeRef"],SYNTHETIC+"PROOF.json",pins,r["authority"],
                request["target"],request["clock"],request["clock"])
        q=typed_demand(s,{n:goals[n] for n in names},{("outcome","p"),("outcome","q")})
        facts=[]; details=[]
        for m in r["members"]:
            if m["pointId"]!=point_id:continue
            need(m["evidenceClass"] in ("L","U") and m["firstOpenOrdinal"] is None and
                 m["jointRelationRef"] in point["syntheticRplus"]["completePossibleRows"],"SYN_COMMON_UPPER")
            low=m["jointRelationRef"] in point["syntheticRminus"]
            need(low==(m["evidenceClass"]=="L"),"SYN_COMMON_LOWER")
            left,right=m["fragments"]
            need(left["exitPortRef"]==right["entryPortRef"] and left["context"]==right["context"]==m["context"],
                 "SYN_COMMON_SEAM")
            cutref=left["exitPortRef"];candidate={"targetRef":m["jointRelationRef"],"targetClock":m["modelCompletionClock"],
                "observation":{"params":m["params"],"outcome":m["outcome"]}}
            transport={"kind":"SAME_CONTEXT_CONTINUATION","transportRef":m["jointRelationRef"]}
            facts.append(make_member(s,m["pointRef"],m["memberRef"],m["context"],"CUT_REACHED" if low else "UPPER_CANDIDATE_CUT",
                 cutref,1 if low else None,1 if low else None,candidate,transport,m["jointRelationRef"] if low else None,
                 None,prefix_known=low))
            details.append({"memberId":m["memberId"],"memberRef":m["memberRef"],"evidenceClass":m["evidenceClass"],
                            "qualifiedLowerPrefixClock":m["knownPrefixClock"],"possibleModelTargetClock":m["modelCompletionClock"]})
        need([x["meta"]["value"]["memberRef"] for x in facts]==point["memberRefs"] and
             not point["syntheticRplus"]["openResponseSlots"],"SYN_COMMON_POINT_COVERAGE")
        out[point_id]=(s,q,coverage(s,facts,point["syntheticRplus"]["carrierClosed"]),facts,details)
    return out


ORDER=("meta","prefix","candidate","transport","lower","gaps")
KINDS=("STATUS","PREFIX","ROW","ROW","WITNESS","GAPS")
OUT=("status","prefix","target","lower","gaps")
OUTKINDS=("STATUS","PREFIX","ROW","WITNESS","GAPS")


def direct(q,cov,facts):
    rows=[]
    for f in facts:
        qualified=c.qualify(*(f[k] for k in ORDER))
        rows.append(c.readout(*(qualified[k] for k in OUT),q)["readout"])
    return c.aggregate(cov,q,*rows)["result"],rows


def dag_plan(s,q,cov,facts):
    primitives={"cover":dag.primitive({"coverage":cov},{"sourceRoster":digest(cov)}),
                "demand":dag.primitive({"goals":q},{"requestRef":digest(q)})}
    rules=[]
    for i,f in enumerate(facts):
        name=f"source{i}"; target=f"target{i}"; read=f"read{i}"
        primitives[name]=dag.primitive(f,{"sourceRef":s["sourceProofSHA"],"currentPortsRef":digest(f)})
        rules.append(dag.Rule(target,tuple((name,k,v) for k,v in zip(ORDER,KINDS)),
                              tuple(zip(OUT,OUTKINDS)),c.qualify,context={"rule":"common-continuation-target/1","scope":s}))
        rules.append(dag.Rule(read,tuple((target,k,v) for k,v in zip(OUT,OUTKINDS))+(("demand","goals","ROW"),),
                              (("readout","ROW"),),c.readout,context={"rule":"common-continuation-readout/1","scope":s}))
    rules.append(dag.Rule("summary",(("cover","coverage","COVERAGE"),("demand","goals","ROW"),*
                    tuple((f"read{i}","readout","ROW") for i in range(len(facts)))),
                 (("result","ROW"),),c.aggregate,context={"rule":"common-continuation-summary/1","scope":s}))
    return primitives,rules


def compare_reference_shadow(q, facts, rows, aggregate):
    # Independently traverse currently admitted provider ports from scratch.
    # No old DAG records/derived outputs participate in this reference computation.
    goals=q["value"]["goals"]; expected=Counter()
    for f,row in zip(facts,rows):
        x=row["value"];t=f["candidate"]["value"] if f["transport"]["status"]=="KNOWN" else None
        lower=f["lower"]["value"] if t is not None else None;p=f["prefix"]["value"]
        need(x["memberRef"]==f["meta"]["value"]["memberRef"] and x["knownCutClock"]==p["knownCutClock"]
             and x["possibleTargetClock"]==(None if t is None else t["targetClock"])
             and x["lowerWitnessRef"]==(None if lower is None else lower["witnessRef"]),"SHADOW_REFERENCE_PHASE")
        for goal,expr in goals.items():
            if t is None: label="OPEN_CONTINUATION";why=f["gaps"]["value"][0]["reason"]
            else:
                bad,why=evaluate(expr,t["observation"])
                label="UNKNOWN_OBSERVATION" if bad is None else "BAD" if bad else "PASS"
            need(x["labels"][goal]=={"classification":label,"reason":why,"evaluated":t is not None},
                 "SHADOW_REFERENCE_MONITOR")
            expected[(goal,label)]+=1
    for goal in goals:
        counts={label:n for (g,label),n in expected.items() if g==goal}
        verdict="UNSAT" if counts.get("BAD") else "SAT" if counts.get("PASS")==len(facts) else "UNKNOWN"
        got=aggregate["value"]["goals"][goal]
        need(got["status"]==verdict and list(got["points"].values())[0]["counts"]==counts,"SHADOW_REFERENCE_AGGREGATE")


def member_labels(row):
    return {n:v["classification"] for n,v in row["value"]["labels"].items()}


def adjudicate(expected, results):
    # The independent oracle was frozen before implementation; it is read only here.
    old,new,detail=results["shadow"]["rowsOld"],results["shadow"]["rowsNew"],results["shadow"]["details"]
    e=expected["shadow"]["members"]
    need(len(old)==len(new)==len(detail)==len(e),"CONTINUATION_ORACLE_SHADOW_LENGTH")
    for a,b,d,x in zip(old,new,detail,e):
        need(d=={k:v for k,v in x.items() if k not in ("old","withdrawn")},"CONTINUATION_ORACLE_SHADOW_IDENTITY")
        for row,key in [(a,"old"),(b,"withdrawn")]:
            v=row["value"];r=x[key]
            need(v["targetStatus"]==r["status"] and v["possibleTargetClock"]==r["targetClock"]
                 and (v["lowerWitnessRef"] is not None)==r["lower"] and v["upperTarget"]==r["upper"]
                 and member_labels(row)==r["labels"],"CONTINUATION_ORACLE_SHADOW_TARGET")
        need(b["value"]["knownCutClock"]==x["withdrawn"]["retainedQualifiedCutClock"]
             and (b["value"]["gaps"][0]["reason"] if b["value"]["gaps"] else None)==x["withdrawn"]["firstGap"],
             "CONTINUATION_ORACLE_SHADOW_FRONTIER")
    for key,summary in [("old",results["shadow"]["fullSummary"]),("withdrawn",results["shadow"]["withdrawnSummary"])]:
        for goal,exp in expected["shadow"][key].items():
            v=summary["value"]["goals"][goal];counts=list(v["points"].values())[0]["counts"]
            need({**counts,"status":v["status"]}==exp,"CONTINUATION_ORACLE_SHADOW_SUMMARY")
    st=results["storybook"]
    for row,x in zip(st["rows"],expected["storybook"]["members"]):
        r=row["value"]
        need(r["memberRef"]==x["oldAssignmentRef"] and r["cutRef"]==x["oldObservationRef"]
             and r["context"]["responseSlotRef"]==x["oldSlotRef"]
             and r["disposition"]==x["cutDisposition"] and r["knownPrefixClock"]==x["knownObservationOrdinal"]
             and r["possibleTargetClock"]==x["terminalObservationOrdinal"] and r["targetStatus"]==x["targetStatus"]
             and member_labels(row)["terminalRelease"]==x["label"] and
             (r["lowerWitnessRef"] is not None)==x["lowerTerminal"] and r["upperTarget"]==x["upper"],
             "CONTINUATION_ORACLE_STORY_ROWS")
    count=Counter(r["value"]["labels"]["terminalRelease"]["classification"] for r in st["rows"])
    statuses=st["summary"]["value"]["goals"]["terminalRelease"]
    total={"knownObservation":sum(r["value"]["knownPrefixClock"]==1 for r in st["rows"]),
           "cutReached":sum(r["value"]["disposition"]=="CUT_REACHED" for r in st["rows"]),
           "qualifiedNoSelectedCut":sum(r["value"]["disposition"]=="QUALIFIED_NO_SELECTED_CUT" for r in st["rows"]),
           **dict(count),"status":statuses["status"]}
    need(len(st["rows"])==len(expected["storybook"]["members"])==144 and total==expected["storybook"]["counts"],
         "CONTINUATION_ORACLE_STORY_SCOPE")
    py=results["python"]
    need(len(py["rows"])==len(py["details"])==2,"CONTINUATION_ORACLE_PY_LENGTH")
    for row,d,x in zip(py["rows"],py["details"],expected["python"]["records"]):
        r=row["value"]
        need(all(d[k]==x[k] for k in ("probeIndex","oldRecordRef","oldProjectionRef","cutJointEntryAndLiveLabel"))
             and r["memberRef"]==d["memberRef"] and r["disposition"]==x["cutDisposition"]
             and r["possibleTargetClock"] is None and r["targetStatus"]==x["targetStatus"]
             and member_labels(row)["allComplete"]==x["terminalCompletionLabel"] and r["lowerWitnessRef"] is None
             and r["upperTarget"]==x["upper"],"CONTINUATION_ORACLE_PY_ROWS")
    need(py["summary"]["value"]["sourceRosterClosed"] is False and
         py["summary"]["value"]["goals"]["allComplete"]["status"]=="UNKNOWN" and
         py["cutComparisonStatus"]==expected["python"]["retainedComparison"]["status"] and
         py["broaderSourceUniversal"]==expected["python"]["retainedComparison"]["broaderSourceUniversal"],
         "CONTINUATION_ORACLE_PY_SCOPE")
    syn=results["synthetic"];ex={x["memberId"]:x for x in expected["synthetic"]["members"]}
    for point,z in syn.items():
        for row,d in zip(z["rows"],z["details"]):
            x=ex.pop(d["memberId"]);r=row["value"]
            need(d=={k:v for k,v in x.items() if k!="expected"} and r["memberRef"]==x["memberRef"]
                 and (r["lowerWitnessRef"] is not None)==x["expected"]["lower"]
                 and r["possibleTargetClock"]==x["possibleModelTargetClock"] and
                 r["qualifiedLowerTargetClock"]==(x["possibleModelTargetClock"] if x["expected"]["lower"] else None)
                 and member_labels(row)=={k:v for k,v in x["expected"].items() if k!="lower"},
                 "CONTINUATION_ORACLE_SYN_ROWS")
        need({k:v["status"] for k,v in z["summary"]["value"]["goals"].items()}==
             expected["synthetic"]["points"][point],"CONTINUATION_ORACLE_SYN_SUMMARY")
    need(not ex,"CONTINUATION_ORACLE_SYN_COVERAGE")


def rejection(fn,why):
    try:fn()
    except ValueError as e:
        need(str(e)==why,"CONTINUATION_NEGATIVE_REASON:"+str(e));return True
    raise ValueError("CONTINUATION_NEGATIVE_ACCEPTED:"+why)


def main():
    need(__debug__ and len(sys.argv)==1,"CONTINUATION_FIXED_OFFLINE_ENTRY")
    start=read_pins()
    request=decode(fixed("experiments/continuation-lifecycle/archive/GOALS.json",REQUEST_SHA))
    views=decode(fixed("experiments/continuation-lifecycle/archive/VIEWS.json",VIEWS_SHA))
    need(views["versions"]==[{"name":"full","available":True},{"name":"withdrawn","available":False}]
         and views["withdrawOnlyConsumerEvidenceNotSourceSemantics"] and not views["sourceOrEnvironmentChanged"],
         "CONTINUATION_VIEW")
    s,q,cov,facts,details=shadow(start,request["shadow"],True)
    s2,q2,cov2,newfacts,d2=shadow(start,request["shadow"],False)
    need((s,q,cov,details)==(s2,q2,cov2,d2),"CONTINUATION_VIEW_SCOPE_DRIFT")
    prim,rules=dag_plan(s,q,cov,facts); old_epoch={"view":"full","source":s["sourceProofSHA"]}
    prev=dag.issue(old_epoch,prim,rules)
    pnew,rnew=dag_plan(s2,q2,cov2,newfacts); epoch={"view":"withdrawn","source":s["sourceProofSHA"]}
    current=dag.issue(epoch,pnew,rnew,prev)
    cold=dag.issue(epoch,pnew,rnew)
    need(current.records==cold.records,"CONTINUATION_DAG_COLD_DIFFERS")
    need(dag.check(epoch,pnew,rnew,current.receipt,prev).records==current.records,"CONTINUATION_DAG_REPLAY")
    o=[prev.records[f"read{i}"]["ports"]["readout"] for i in range(len(facts))]
    n=[current.records[f"read{i}"]["ports"]["readout"] for i in range(len(facts))]
    oldsummary=prev.records["summary"]["ports"]["result"]; newsummary=current.records["summary"]["ports"]["result"]
    compare_reference_shadow(q,facts,o,oldsummary);compare_reference_shadow(q,newfacts,n,newsummary)
    need(len(current.receipt["work"]["reused"])>0 and len(current.receipt["work"]["rebuilt"])>0
         and all(current.records[f"target{i}"]["ref"]!=prev.records[f"target{i}"]["ref"] for i in range(len(facts))),
         "CONTINUATION_CURRENT_PROVENANCE")
    st,stq,stc,stf,opaque=storybook(start,request["storybook"]); stsum,strows=direct(stq,stc,stf)
    py,pyq,pyc,pyf,pyd=python_retained(start,request["python"]);pysum,pyrows=direct(pyq,pyc,pyf)
    syn={}; synth=synthetic(start,request["synthetic"])
    for key,(ss,sq,sc,sf,sd) in synth.items():
        sm,rr=direct(sq,sc,sf);syn[key]={"summary":sm,"rows":rr,"details":sd}
    # Actual rule admission negative controls; scope-specific cross-record inputs
    # are not fabricated as real targets.
    wrong=deepcopy(facts[0]);wrong["transport"]=facts[1]["transport"]
    controls={"crossWorldTransport":rejection(lambda:c.qualify(*(wrong[k] for k in ORDER)),"CONTINUATION_TRANSPORT_JOIN")}
    wrong=deepcopy(newfacts[1]);wrong["lower"]=facts[1]["lower"]
    controls["oldWitnessCannotBypassWithdrawnTransport"]=rejection(lambda:c.qualify(*(wrong[k] for k in ORDER)),
                                  "CONTINUATION_OPEN_REQUIRES_GAP")
    without_n=[r for r in o if r["value"]["disposition"]!="QUALIFIED_NO_SELECTED_CUT"]
    controls["omittedRequiredNoCut"]=rejection(lambda:c.aggregate(cov,q,*without_n),"CONTINUATION_REQUIRED_MEMBER_ROSTER")
    wrong=deepcopy(facts[0]);wrong["transport"]["scope"]={**wrong["transport"]["scope"],"clockKind":"WHOLE_ACTUAL_METHOD"}
    controls["otherClockCannotReplay"]=rejection(lambda:c.qualify(*(wrong[k] for k in ORDER)),
                                                "CONTINUATION_PORT_SCOPE_TYPE")
    m=archived(SHADOW+"PROOF.json",start)["relation"]["members"][2]
    ev=m["orderedEvents"]; own=[e for e in ev if e["actor"]=="A"]; middle=ev[own[0]["globalOrdinal"]:own[1]["globalOrdinal"]-1]
    controls["droppedInterveningOccurrence"]=rejection(lambda:shadow_transport(m,own[0],own[1],middle[:-1]),
                                                         "SHADOW_COMMON_INTERVENING_SEAM")
    controls["otherActorRetryNotSameInvocation"]=rejection(lambda:shadow_transport(m,middle[0],own[1],middle),
                                                          "SHADOW_COMMON_RETRY_BINDING")
    wrong=deepcopy(stf[next(i for i,f in enumerate(stf) if f["meta"]["value"]["disposition"]=="CUT_REACHED")])
    wrong["candidate"]=next(f["candidate"] for f in stf if f["candidate"]["status"]=="KNOWN")
    controls["otherObservationNotPendingTerminal"]=rejection(lambda:c.qualify(*(wrong[k] for k in ORDER)),
                                     "CONTINUATION_TARGET_SCOPE")
    controls["pythonDifferentArchivedWorldNotSuffix"]=not c.same_member(pyf[0]["meta"]["value"],pyf[1]["meta"]["value"])
    # A typed complete upper candidate is not a lower path: even a forged
    # self-consistent target reference cannot supply the missing lower prefix.
    scp,sq,sc,sf,sd=synth["A"]
    wrong=deepcopy(next(f for f in sf if f["meta"]["value"]["disposition"]=="UPPER_CANDIDATE_CUT"))
    mt=wrong["meta"]["value"]; tr=wrong["transport"]["value"]
    wrong["lower"]=c.known("WITNESS",scp,{"memberRef":mt["memberRef"],"contextRef":mt["contextRef"],
        "sourceCutRef":tr["sourceCutRef"],"targetRef":tr["targetRef"],"transportRef":tr["transportRef"],
        "witnessRef":digest(tr)})
    controls["upperOnlyNotLowerWitness"]=rejection(lambda:c.qualify(*(wrong[k] for k in ORDER)),"CONTINUATION_LOWER_JOIN")
    cut_comparison="CONDITIONAL_CUT_COUNTEREXAMPLE" if any(d["cutJointEntryAndLiveLabel"]=="BAD" for d in pyd) else "ALL_RETAINED_TWO_CUTS_PASS"
    results={"shadow":{"details":details,"rowsOld":o,"rowsNew":n,"fullSummary":oldsummary,"withdrawnSummary":newsummary,
                       "oldDAG":prev.receipt,"currentDAG":current.receipt,"coldReevaluationMatched":True,
                       "directNativeReevaluationMatched":True},
             "storybook":{"rows":strows,"summary":stsum,"otherContract":opaque},
             "python":{"rows":pyrows,"summary":pysum,"details":pyd,
                       "cutComparisonStatus":cut_comparison,"broaderSourceUniversal":"UNKNOWN",
                       "crossRecordJoin":"REFUSED_DIFFERENT_ARCHIVED_WORLD_AND_NO_QUALIFIED_SUFFIX"},
             "synthetic":syn}
    exp=decode(fixed("experiments/continuation-lifecycle/archive/EXPECTED.json",EXPECTED_SHA))
    need(exp["seal"]==digest({k:v for k,v in exp.items() if k!="seal"}),"CONTINUATION_ORACLE_SEAL")
    adjudicate(exp,results)
    need(read_pins()==start and all(controls.values()),"CONTINUATION_PIN_DRIFT")
    payload={"format":"sbs.continuation-lifecycle-check/1","checked":True,"oracleMatched":True,
             "actualRuntime":"UNKNOWN","newActualRows":0,"actualCompletionClock":None,
             "sourceQualifierInvocations":0,"nativeApplicationInvocations":0,
             "controls":controls,"results":results}
    print(canonical({**payload,"seal":digest(payload)}))


if __name__=="__main__":
    main()
