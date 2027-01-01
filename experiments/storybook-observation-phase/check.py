#!/usr/bin/env python3
"""Fixed Stage27 response-cover replay and phase-aware requirement readout; no app execution."""
from collections import Counter
from copy import deepcopy
from hashlib import sha256
from itertools import product
import json
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT))

def need(ok, reason):
    if not ok:
        raise ValueError(reason)

def canonical(x):
    return json.dumps(x, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)

def digest(x):
    return sha256(canonical(x).encode()).hexdigest()

def unseal(x):
    return {k:v for k,v in x.items() if k != "seal"}

def checked_json(path, expected=None, limit=4*1024*1024):
    need(path.is_file() and not path.is_symlink(), "FIXED_DOCUMENT_ONLY")
    with path.open("rb") as f:
        b = f.read(limit+1)
    need(len(b) <= limit, "DOCUMENT_LIMIT")
    if expected is not None:
        need(sha256(b).hexdigest() == expected, "STALE_DOCUMENT:" + path.name)
    return json.loads(b)

def verify_read_pins():
    rows = (HERE/"READ_PINS.sha256").read_text().splitlines()
    seen = {}
    for row in rows:
        h, rel = row.split("  ", 1)
        path = ROOT/rel
        need(rel not in seen and path.is_file() and not path.is_symlink()
             and path.resolve().is_relative_to(ROOT), "INVALID_PIN")
        need(sha256(path.read_bytes()).hexdigest() == h, "STALE_PIN:" + rel)
        seen[rel] = h
    return seen

def matches(point, partial):
    return all(k in point and canonical(point[k]) == canonical(v) for k,v in partial.items())

def selected_rows(table, guard):
    return [(i,r) for i,r in enumerate(table["rows"])
            if all(k not in r["when"] or r["when"][k] == v for k,v in guard.items())]

def assignment_membership(point, rows):
    hits = [(i,r) for i,r in rows if matches(point,r["when"])]
    need(len(hits)==1,"NONPARTITIONED_ASSIGNMENT")
    return hits[0]

def read_design(design, doc, mode, guard):
    need(design["initial"] == ["free"] and design["unit"] == "action"
         and len(design["actions"]) == 1 and design["actions"][0]["id"] == "observe"
         and len(design["rows"]) == 1,"OBSERVATION_ACTION_SCOPE")
    act=design["actions"][0]
    need(act["choices"] == {"sourceSHA":doc["ir"]["sourceSHA"],"entryGuard":guard,
                           "irDigest":digest(doc["ir"]),"contractDigest":digest(doc["tables"][mode]["contract"])},
         "DESIGN_SOURCE_SCOPE")
    r=design["rows"][0]
    need(r["stateId"] == "free" and r["actionId"] == "observe" and not r["open"]
         and len(r["options"])==1 and r["options"][0]["id"]=="program", "DESIGN_RESPONSE_AUTHORITY")
    states={s["id"]:s for s in design["states"]}
    branches=r["options"][0]["branches"]
    need(len({canonical(b) for b in branches})==len(branches)>0,"VISIBLE_BRANCH_IDENTITY")
    need(states["free"]["values"] == {"phase":"entry","held":False}
         and states["free"]["enabled"] == ["observe"],"ENTRY_SCOPE")
    return states,branches

def observe(row, design_view):
    """Maps a known archived response to the exact old visible branch, never synthesizes an exit."""
    need(row["gap"] is None,"SOURCE_OPEN_NOT_OBSERVATION")
    states,branches=design_view
    hits=[b for b in branches if b["outcome"]["result"] == row["result"]
          and b["outcome"]["events"] == row["events"]
          and states[b["to"]]["values"]["held"] == row["held"]]
    need(len(hits)==1,"VISIBLE_RESPONSE_JOIN")
    branch=hits[0]
    need(not states[branch["to"]]["enabled"],"NOT_OBSERVATION_CUTOFF")
    observation={"before":states["free"]["values"],"afterPrefix":states[branch["to"]]["values"],
                 "outcome":branch["outcome"]}
    return branch,observation

def terminal_target(observation):
    # The qualified archive contract explicitly stops at settled or suspended.
    # In particular outcome.kind == "return" cannot establish Promise completion.
    phase=observation["afterPrefix"]["phase"]
    need(phase in ("settled","suspended"),"UNQUALIFIED_OBSERVATION_PHASE")
    seen=phase=="settled"
    return {"knownObservationOrdinal":1,"promisePhysicalCompletionTime":"UNKNOWN",
            "promiseTerminalSeenAtCut":seen,"separatePromiseCompletionClockQualified":False,
            "requestedTerminalTargetStatus":"QUALIFIED_TERMINAL_SEEN_AT_CUT" if seen else "OPEN_CONTINUATION",
            "terminalObservationOrdinal":1 if seen else None}

def read_requirements(observation, target, requirements):
    from src.feedback.monitor import evaluate
    need(target == terminal_target(observation),"OBSERVATION_NOT_PROMISE_TERMINAL")
    env={**observation,"params":{},"choices":{}}
    labels={}
    for name, req in requirements.items():
        if req["goal"]=="ALL_DECLARED_ATTEMPTS_REACH_SAME_INVOCATION_TERMINAL_RELEASE":
            if not target["promiseTerminalSeenAtCut"]:
                labels[name]="OPEN_CONTINUATION"
                continue
        else:
            need(req["goal"]=="ALL_FIRST_OBSERVATIONS","UNSUPPORTED_REQUIREMENT")
        bad, diagnostic=evaluate(req["forbidden"],env)
        need(diagnostic is None and type(bad) is bool,"UNQUALIFIED_MONITOR_ROLE")
        labels[name]="BAD" if bad else "PASS"
    return labels

def make_identity(doc,pin,guard,site,mode):
    ir=doc["ir"]
    need(site["line"]==1171 and site["column"]==17 and site["automatic"] is True
         and site["evidence"]=="ABSENT" and site["calls"]==[]
         and guard=={"automatic":True,"busy":False,"hasCurrent":False},"SITE_GUARD_SCOPE")
    need(ir["sourceReceipt"]["origin"]["sha256"]==ir["sourceSHA"] and
         ir["sourceReceipt"]["sourceSHA"]==ir["sourceSHA"],"SOURCE_IDENTITY")
    return {"authority":"FIXED_ARCHIVED_CONDITIONAL_CONTROLLED_ONCE_STUB_OBSERVATION_ONLY"
            if mode=="controlled" else "FIXED_ARCHIVED_COMPARISON_CONTRACT_ONLY",
            "actualRuntime":"UNKNOWN","callerReachability":"UNKNOWN","guard":guard,
            "mode":mode,"observationClockKind":"ONE_DECLARED_BOUNDARY_OBSERVATION_NOT_PROMISE_SETTLEMENT_CLOCK",
            "sourceSHA":ir["sourceSHA"],"receiptSHA":pin["sha256"],"receiptSeal":doc["seal"],
            "irRef":digest(ir),"sourceReceiptRef":digest(ir["sourceReceipt"]),
            "site":site,"siteRef":digest(site),"contractRef":digest(doc["tables"][mode]["contract"])}

def source_observation(row):
    return {k:row[k] for k in ("events","held","result")}

def same_scope(a,b):
    need(canonical(a)==canonical(b),"CROSS_CONTRACT_OR_SOURCE_SCOPE")

def historical_rows(evidence, eSHA, slot_map, row_table, assignments, guard):
    records=evidence["book2"]["records"]
    # Historical data was recorded in separately reset fixture contexts. The input
    # join is not an actual caller reachability or a same-world continuation edge.
    history=[]
    for record_index,record in enumerate(records):
        if not matches(record["input"],guard):
            continue
        a=assignments.get(canonical(record["input"]))
        need(a is not None,"HISTORICAL_INPUT_OUTSIDE_CARRIER")
        i,row=assignment_membership(record["input"],row_table)
        need(record["actual"]==source_observation(row),"HISTORICAL_RECORD_MISMATCH")
        history.append({"recordIndex":record_index,
                        "recordRef":digest({"evidenceSHA":eSHA,"recordIndex":record_index,"record":record}),
                        "record":record,"assignmentRef":a["assignmentRef"],
                        "responseSlotRef":slot_map[i]["responseSlotRef"],
                        "authority":"ARCHIVED_ISOLATED_SOURCE_SLICE_FIXTURE_OBSERVATION_NOT_ACTUAL_CALLER_REACHABILITY",
                        "actualRuntime":"UNKNOWN","sameWorldContinuationQualified":False})
    return history

def historical_trio(history):
    h={r["recordIndex"]:r for r in history}
    trio=[h[i] for i in (12,13,14)]
    inputs=[dict(r["record"]["input"]) for r in trio]
    deliveries=[v.pop("delivery") for v in inputs]
    need(inputs[0]==inputs[1]==inputs[2] and deliveries==["pending","fulfill","reject"],"FIXTURE_TRIO_SCOPE")
    events=[r["record"]["actual"]["events"] for r in trio]
    need(events[1]==events[2]==events[0]+["delete"],"FIXTURE_TRIO_PREFIX")
    need(all(not r["sameWorldContinuationQualified"] for r in trio),"UNQUALIFIED_CONTINUATION")
    return {"actualCallerReachability":"UNKNOWN","recordIndices":[12,13,14],
            "sameAllInputExceptDelivery":True,"sameWorldContinuationQualified":False,
            "postDrainArchiveExists":False}

def expect_rejected(fn, code):
    try:
        fn()
    except ValueError as e:
        need(str(e)==code,"WRONG_NEGATIVE_CONTROL:"+str(e))
        return True
    raise ValueError("NEGATIVE_CONTROL_ACCEPTED:"+code)

def report():
    pins=verify_read_pins()
    req=checked_json(HERE/"REQUEST.json")
    need(req["format"]=="sbs.storybook-observation-phase-request/1" and req["mode"]=="controlled",
         "EXPERIMENT_SCOPE")
    guard=req["guard"]
    p=req["pins"]
    for meta in p.values():
        need(pins.get(meta["path"])==meta["sha256"],"REQUEST_PIN")
    doc=checked_json(ROOT/p["receipt"]["path"],p["receipt"]["sha256"])
    evidence=checked_json(ROOT/p["evidence"]["path"],p["evidence"]["sha256"])
    need(doc["seal"]==p["receipt"]["seal"]==digest(unseal(doc))
         and evidence["seal"]==p["evidence"]["seal"]==digest(unseal(evidence))
         and evidence["book2"]["seal"]==doc["seal"],
         "ARCHIVED_SEAL_OR_BINDING")
    need(doc["authority"]=="CONDITIONAL_ON_CUT" and doc["liveRuntime"]=="UNKNOWN"
         and evidence["liveRuntime"]=="UNKNOWN","ARCHIVE_AUTHORITY")
    need(all(pins.get(k)==h for k,h in doc["tools"].items()),"COVER_TOOL_PIN")
    for rel,h in evidence["tools"].items():
        name=(ROOT/"experiments/closure"/rel).resolve().relative_to(ROOT).as_posix()
        need(pins.get(name)==h,"FIXTURE_TOOL_PIN")
    # Only pure mathematical archive check and projection; no source extraction/check
    # and no code-under-analysis or historical fixture invocation.
    completed=subprocess.run(["node",str(HERE/"archive-bridge.mjs")],cwd=ROOT,
                             capture_output=True,check=True,timeout=60)
    bridge=json.loads(completed.stdout)
    need(bridge["checked"]["checked"] is True and bridge["checked"]["seal"]==doc["seal"]
         and bridge["receiptSHA"]==p["receipt"]["sha256"] and bridge["irRef"]==digest(doc["ir"])
         and bridge["guard"]==guard and bridge["actualRuntime"]=="UNKNOWN","ARCHIVE_BRIDGE_REBIND")
    # Import pinned evaluator owners for pure mathematical goal checking.
    from src.feedback.monitor import validate
    from src.compatibility.certificate import issue
    requirements=req["requirements"]
    need(set(requirements)=={"observation-hold-protocol","must-be-settled-at-observation",
                             "all-terminal-release-targets"},"FIXED_REQUIREMENT_ROSTER")
    for r in requirements.values():
        validate(r["forbidden"])
    ir=doc["ir"]; sites=[s for s in ir["callers"]["sites"] if
                         all(s[k]==v for k,v in req["site"].items())]
    need(len(sites)==1,"LEXICAL_SITE")
    identity=make_identity(doc,p["receipt"],guard,sites[0],"controlled")
    scope=digest(identity)
    table=doc["tables"]["controlled"]; domains=table["contract"]["domains"]
    keys=list(domains)
    need(set(guard)<=set(keys) and all(guard[k] in domains[k] for k in guard),"DECLARED_GUARD")
    points=[dict(zip(keys,values)) for values in
            product(*([guard[k]] if k in guard else domains[k] for k in keys))]
    need(points and len({canonical(x) for x in points})==len(points),"DECLARED_CARRIER")
    rows=selected_rows(table,guard)
    design=bridge["designs"]["controlled"]
    view=read_design(design,doc,"controlled",guard)
    slots={i:{"rowIndex":i,"row":row,"rowRef":digest(row),"responseSlotRef":
              digest({"scopeRef":scope,"rowIndex":i,"rowRef":digest(row)}),"assignmentRefs":[]} for i,row in rows}
    classes={canonical(b):{"branch":b,"visibleClassRef":digest({"scopeRef":scope,"branch":b}),
                           "responseSlots":set(),"weight":0} for b in view[1]}
    assignments=[]
    for point in points:
        i,row=assignment_membership(point,rows)
        branch,observation=observe(row,view)
        target=terminal_target(observation)
        a=digest({"scopeRef":scope,"assignment":point})
        slot=slots[i]; c=classes[canonical(branch)]
        slot["assignmentRefs"].append(a); c["responseSlots"].add(slot["responseSlotRef"]);c["weight"]+=1
        refs={"assignmentRef":a,"responseSlotRef":slot["responseSlotRef"],"visibleClassRef":c["visibleClassRef"]}
        assignments.append({**refs,"input":point,"observation":observation,"target":target,
                            "conditionalObservationRef":digest({"scopeRef":scope,**refs}),
                            "requirements":read_requirements(observation,target,requirements)})
    for slot in slots.values():
        slot["assignmentRefs"].sort(); slot["weight"]=len(slot["assignmentRefs"])
        need(slot["weight"]>0,"EMPTY_SLOT")
    for c in classes.values():
        # Keep source partition order rather than sorting the content hashes.
        c["responseSlots"]=[s["responseSlotRef"] for _,s in sorted(slots.items())
                            if s["responseSlotRef"] in c["responseSlots"]]
        need(c["weight"]>0,"EMPTY_VISIBLE_CLASS")
    assignments.sort(key=lambda a:a["assignmentRef"])
    by_input={canonical(a["input"]):a for a in assignments}
    by_ref={a["assignmentRef"]:a for a in assignments}
    hist=historical_rows(evidence,p["evidence"]["sha256"],slots,rows,by_input,guard)
    reps=evidence["book2"]["records"][:evidence["book2"]["representatives"]]
    need(len(reps)==len(table["rows"]),"REPRESENTATIVE_ROSTER")
    non_site=[i for i,_ in rows if not matches(reps[i]["input"],guard)]

    # Separate authority for comparison-only modes. Opaque-invoke cannot be made into
    # a complete design. A reached first source gap has no completed observation.
    oc_id=make_identity(doc,p["receipt"],guard,sites[0],"opaque-current")
    oi_id=make_identity(doc,p["receipt"],guard,sites[0],"opaque-invoke")
    oc_rows=selected_rows(doc["tables"]["opaque-current"],guard)
    oi_rows=selected_rows(doc["tables"]["opaque-invoke"],guard)
    oc_view=read_design(bridge["designs"]["opaque-current"],doc,"opaque-current",guard)
    need(bridge["rejectedOpaqueProjection"]=="OPEN_RESPONSE_SET","OPAQUE_SOURCE_CLOSURE")
    same=0; oi_known=0; oi_gaps=Counter(); oi_ledger=[]
    for point in points:
        _,row=assignment_membership(point,oc_rows)
        _,observation=observe(row,oc_view)
        same+=observation==by_input[canonical(point)]["observation"]
        i,row=assignment_membership(point,oi_rows)
        if row["gap"] is None:
            oi_known+=1
            # A complete observation in that mode, not authority from controlled.
            status="QUALIFIED_OBSERVATION_SOURCE_ROW"
        else:
            oi_gaps[row["gap"]]+=1
            status="SOURCE_OPEN"
        oi_scope=digest(oi_id)
        oi_ledger.append({"scopeRef":oi_scope,"assignmentRef":digest({"scopeRef":oi_scope,"assignment":point}),
                          "rowRef":digest(row),"rowIndex":i,"firstSourceGap":row["gap"],
                          "knownEventPrefix":row["events"],"observedPrefixHeld":row["held"],
                          "status":status,"knownObservationOrdinal":1 if row["gap"] is None else None,
                          "terminalObservationOrdinal":None,"terminalTargetNotEvaluated":True,"actualRuntime":"UNKNOWN"})
    oi_ledger.sort(key=lambda r:r["assignmentRef"])
    summary={}
    native={}
    for name,r in requirements.items():
        count=Counter(a["requirements"][name] for a in assignments)
        verdict="UNSAT" if count["BAD"] else ("SAT" if count["PASS"]==len(points) else "UNKNOWN")
        summary[name]={"counts":dict(count),"status":verdict}
        if r["goal"]=="ALL_FIRST_OBSERVATIONS":
            q={"format":"sbs.evaluate/1","environment":design["environment"],"unit":"action",
               "initial":design["initial"],"H":1,"actions":["observe"],"role":name,"forbidden":r["forbidden"]}
            proof=issue(design,[q]) # issue independently checks its native proof
            need(proof["status"]==verdict,"NATIVE_VISIBLE_VS_FINE_VERDICT")
            native[name]={"request":q,"certificate":proof}
    # Fine semantic ledger is independently built above; only now read the frozen oracle.
    actual={"format":"sbs.storybook-observation-phase-expectation/1","scopeRef":scope,"sourceIdentity":identity,
            "pins":p,"requirements":requirements,"assignments":assignments,
            "responseSlots":[s for _,s in sorted(slots.items())],
            "visibleClasses":sorted(classes.values(),key=lambda c:c["visibleClassRef"]),
            "requirementSummary":summary,
            "observedPhaseCounts":dict(Counter(a["observation"]["afterPrefix"]["phase"] for a in assignments)),
            "observedResultCounts":dict(Counter(a["observation"]["outcome"]["result"] for a in assignments)),
            "historicalRecords":hist,"historicalDistinctInputs":len({r["assignmentRef"] for r in hist}),
            "historicalNotSiteCompatibleRepresentativeSlots":non_site,
            "pendingTrioControl":historical_trio(hist),"newActualRows":0,"actualRuntime":"UNKNOWN",
            "otherContractsComparisonOnly":{"opaque-current":{"matchingSlots":[i for i,_ in oc_rows],
                "sameObservations":same,"differentObservations":len(points)-same},
                "opaque-invoke":{"matchingSlots":[i for i,_ in oi_rows],"known":oi_known,
                "open":sum(oi_gaps.values()),"firstGaps":dict(oi_gaps)}}}
    actual["seal"]=digest(actual)
    expected=checked_json(HERE/"archive/EXPECTED.json",
                          "efe74220dbcc95f515e1de71a015d7df74ae405fa537893d3b4a7b6b2aca9f61")
    need(canonical(actual)==canonical(expected),"INDEPENDENT_FINE_ORACLE_MISMATCH")
    # Narrow negative controls call the actual phase/scope/slot admission boundaries.
    pending=next(a for a in assignments if a["target"]["terminalObservationOrdinal"] is None)
    forged=deepcopy(pending["target"])
    forged.update(promiseTerminalSeenAtCut=True,terminalObservationOrdinal=1,
                  requestedTerminalTargetStatus="QUALIFIED_TERMINAL_SEEN_AT_CUT")
    controls={"observationReturnNotPromiseTerminal":expect_rejected(
         lambda:read_requirements(pending["observation"],forged,requirements),"OBSERVATION_NOT_PROMISE_TERMINAL"),
       "opaqueCurrentCannotReplayControlled":expect_rejected(lambda:same_scope(identity,oc_id),
                                                             "CROSS_CONTRACT_OR_SOURCE_SCOPE"),
       "opaqueInvokeCannotReplayControlled":expect_rejected(lambda:same_scope(identity,oi_id),
                                                            "CROSS_CONTRACT_OR_SOURCE_SCOPE"),
       "opaqueSourceCannotBecomeObservation":expect_rejected(
         lambda:observe(next(r for _,r in oi_rows if r["gap"]),view),"SOURCE_OPEN_NOT_OBSERVATION"),
       "droppedGuardSlot":expect_rejected(lambda:assignment_membership(
         by_ref[slots[rows[0][0]]["assignmentRefs"][0]]["input"],rows[1:]),"NONPARTITIONED_ASSIGNMENT"),
       "duplicateGuardSlot":expect_rejected(lambda:assignment_membership(
         by_ref[slots[rows[0][0]]["assignmentRefs"][0]]["input"],rows+[rows[0]]),"NONPARTITIONED_ASSIGNMENT")}
    for si in ir["callers"]["sites"]:
        if si!=sites[0]:
            controls["otherLexicalSite"+str(si["line"])]=expect_rejected(
               lambda si=si:make_identity(doc,p["receipt"],guard,si,"controlled"),"SITE_GUARD_SCOPE")
    bad_hist=deepcopy(hist)
    next(r for r in bad_hist if r["recordIndex"]==13)["sameWorldContinuationQualified"]=True
    controls["separatelyResetNotSameWorld"]=expect_rejected(lambda:historical_trio(bad_hist),"UNQUALIFIED_CONTINUATION")
    need(verify_read_pins()==pins,"ARCHIVE_PIN_DRIFT")
    out={"format":"sbs.storybook-observation-phase-check/1","checked":True,
         "actualRuntime":"UNKNOWN","newActualRows":0,"scopeRef":scope,
         "fineLedgerSeal":actual["seal"],"independentOracleMatched":True,
         "counts":{"declaredAssignments":len(points),"guardSlots":len(slots),"visibleClasses":len(classes),
                   "historicalRecords":len(hist),"historicalDistinctInputs":actual["historicalDistinctInputs"],
                   "knownObservationOrdinal1":len(points),"terminalObservationOrdinal1":actual["observedPhaseCounts"]["settled"],
                   "openContinuation":actual["observedPhaseCounts"]["suspended"]},
         "requirementSummary":summary,"archivedCoverCheck":bridge["checked"],"design":design,
         "nativeObservationProofs":native,"controls":controls,
         "comparisonScopes":{"opaque-current":oc_id,"opaque-invoke":oi_id},
         "opaqueInvokeProjection":"OPEN_RESPONSE_SET","opaqueInvokeLedger":oi_ledger,
         "opaqueCurrentComparison":actual["otherContractsComparisonOnly"]["opaque-current"],
         "sameWorldContinuationQualified":False,
         "separatePromiseCompletionClockQualified":False,
         "qualification":"ARCHIVED_CONDITIONAL_SOURCE_SCOPE_AND_HISTORICAL_FIXTURE_OBSERVATION_ONLY"}
    out["seal"]=digest(out)
    return out

if __name__=="__main__":
    need(len(sys.argv)==1,"FIXED_OFFLINE_CHECK_ONLY")
    print(canonical(report()))
