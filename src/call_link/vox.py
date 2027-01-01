"""Declared request-identity controls; no actual IPC or lifecycle proof."""
from collections import Counter
from ..compatibility import certificate as joint
from ..environment import check, game
from ..feedback.runtime import digest
from ..obligation.machine import advance, need
from ..obligation.protocol import compile_plan
from ..obligation.product import evaluate
from ..obligation.balance import balance
from .paths import walk

MODES = {"exact":"SAT","generation_mismatch":"UNSAT","hidden_identity":"UNKNOWN","wrong_wire":"SAT"}


def event(op, w, g, at, version):
    return {"op":op,"at":at,"actor":"caller","owner":"caller",
            "resource":f"wire:{w}","version":version,"ticket":f"gen:{g}"}


def declared_lifecycle(frame, scope, extra=False):
    """Derived interpretation only; archived frame effects did NOT contain these events."""
    w,g = frame["wire"],frame["attempt"]
    steps = [[event("create",w,g,0,scope),event("dispatch",w,g,1,scope)]]
    if extra: steps.append([])
    if frame["second"]["result"] and "messageGen" in frame:
        rw,rg = frame["messageWire"],frame["messageGen"]
        steps.append([event("deliver",rw,rg,0,scope),event("fulfil",rw,rg,1,scope)])
    else:
        steps.append([])
    if frame["second"]["result"] and "messageGen" not in frame:
        created=advance([],steps[0],site="send",grants={},deadline=1)
        outcome=advance(created["live"],[],site="receive",grants={},deadline=1,missing="MISSING_REPLY_GENERATION")
        need(outcome["status"]=="unknown","HIDDEN_GENERATION_PROMOTED")
        return {"status":"UNKNOWN","reason":outcome["reason"],"plan":None}
    plan={"format":"sbs.lifecycle/1","grants":{},
          "steps":[[{k:v for k,v in e.items() if k!="at"} for e in seq] for seq in steps]}
    src,events,grants=compile_plan(plan)
    prod,rec=evaluate(src,events,{"format":"sbs.obligation/1","property":"matched-close","H":len(steps),"due":1},grants)
    r=rec["result"]
    reason=rec["traces"]["bad"][-1]["outcome"]["reason"] if rec["traces"]["bad"] else None
    return {"status":r["status"],"reason":reason,"plan":digest(plan),"product":digest(prod),"balance":balance(prod)}


def frame_witness(frame, pin):
    w,g = frame["wire"],frame["attempt"]
    need(type(w) is type(g) is int and w in (0,1) and g in (0,1), "VOX_TYPED_IDENTITY")
    msg = frame["messageWire"]
    need(type(msg) is int and msg in (0,1)
         and ("messageGen" not in frame or type(frame["messageGen"]) is int and frame["messageGen"] in (0,1)),
         "VOX_REPLY_IDENTITY")
    need(all(frame[k]["kind"]=="ok" and frame[k]["effects"]==[] for k in ("first","second")),
         "VOX_UNQUALIFIED_FRAME")
    resolved=frame["second"]["result"]
    need(frame["first"]["result"] is True and resolved is (msg==w), "VOX_LOCAL_RECEIVE")
    expected = {"pending":False,"pendingGen":g,"pendingWire":w}
    need(frame["start"]=={"pending":False,"pendingGen":0,"pendingWire":0} and frame["first"]["state"]=={**expected,"pending":True}
         and frame["second"]["state"]=={**expected,"pending":not resolved}, "VOX_LOCAL_STATE")
    def phase(state,p):return {**state,"dispatchWire":w,"dispatchGeneration":g,"phase":p}
    received={"kind":"return","phase":"receive","messageWire":msg,"resolved":resolved}
    if "messageGen" in frame:received["replyGeneration"]=frame["messageGen"]
    contextual = ("NO_RESOLUTION" if not resolved else "UNKNOWN" if "messageGen" not in frame
                  else "EXACT" if frame["messageGen"]==g else "MISMATCH")
    steps=[("send",{"kind":"return","phase":"send","resolved":False},phase(frame["first"]["state"],"pending")),
           ("receive",received,phase(frame["second"]["state"],"terminal"))]
    return {"identity":[w,g],"initial":phase(frame["start"],"before"),"steps":steps,"evidence":digest(frame),
            "binding":{"dispatch":[w,g],"reply":[msg,frame.get("messageGen")],"generation":contextual,
                       "declaredDeadlineOne":declared_lifecycle(frame,pin)},
            "accepted":resolved}


def verify(archive):
    need(set(archive["links"])==set(MODES) and len(archive["frames"])==16,"VOX_MODE_DOMAIN")
    pin=digest(archive)
    out={}
    for mode, expected in MODES.items():
        case=archive["links"][mode]; d,r=case["design"],case["rules"]
        frames=[f for f in archive["frames"] if f["mode"]==mode]
        need(len(frames)==4 and {(f["wire"],f["attempt"]) for f in frames}=={(i,j) for i in (0,1) for j in (0,1)},
             "VOX_FRAME_COVERAGE")
        witnesses=[frame_witness(f,pin) for f in frames]
        paths=walk(d,r,witnesses)
        proofs=[joint.issue(d,rr) for rr in (r[:2],r)]
        checked=[joint.check(d,rr,p) for rr,p in zip((r[:2],r),proofs)]
        need([p["seal"] for p in proofs]==case["seals"] and checked[0]["status"]=="SAT" and checked[1]["status"]==expected,
             "VOX_JOINT_STATUS")
        lifecycles=Counter(w["binding"]["declaredDeadlineOne"]["status"] for w in witnesses)
        expected_life={"exact":"PROVED_CONDITIONAL","generation_mismatch":"MODEL_COUNTEREXAMPLE",
                       "hidden_identity":"UNKNOWN","wrong_wire":"MODEL_COUNTEREXAMPLE"}[mode]
        need(lifecycles=={expected_life:4},"VOX_COMPLETION_DRIFT")
        out[mode]={"local":checked[0],"joint":checked[1],"paths":paths,
                   "accepted":sum(w["accepted"] for w in witnesses),"declaredCompletion":dict(lifecycles),
                   "gaps":proofs[1]["gaps"],"core":proofs[1]["core"]["indices"] if proofs[1]["core"] else []}
    starter=next(f for f in archive["frames"] if f["mode"]=="exact")
    late=declared_lifecycle(starter,pin,extra=True)
    need(late["status"]=="MODEL_COUNTEREXAMPLE" and late["reason"]=="DEADLINE_EXCEEDED","VOX_CLOCK_DRIFT")
    environmental={}
    for name, case in archive["controls"].items():
        model=case["arena"]; proof=game.solve(model)
        need(check.verify(model,proof) and proof["status"]==case["status"],"VOX_CONTROL_DRIFT")
        environmental[name]={"status":proof["status"],"H":model["H"],"proof":digest(proof),
             "lower":game.depth(model,proof["lower"]),"upper":game.depth(model,proof["upper"])}
    return {"authority":"DECLARED_CONTROLS","liveRuntime":"UNKNOWN","nativeGenerationBinding":"UNKNOWN",
            "sourceRefs":{"caller":archive["callerRef"],"link":archive["linkRef"],"reports":archive["reports"],
                          "anchors":archive["anchors"],"sourceCounts":archive["sourceCounts"]},
            "assumptions":["Two wire keys and two generations; exact declared frame input and response.",
             "Obligation interpretation is a declared monitor extension; one action tick, not physical time.",
             "No production IPC, actual submission veto or external settlement qualification."],
            "clock":{"unit":"action","H":2,"completionDeadline":1,
                     "scope":"declared send then receive; inserted tick is a separate control"},
            "cases":out,"environmentControls":environmental,"insertedTick":late}
