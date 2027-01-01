"""Independent finite replay of a five-capability claim, no application execution."""
from collections import Counter, deque
from hashlib import sha256
from itertools import product
from pathlib import Path
import argparse
import json

NAMES = ("gA", "gB", "busy", "completeTicks", "memoryBit")
ROOT = Path.home() / "lab/code-formalization"
PINS = {
    "service": ("experiments/environment/receipts/storybook-service.json", "5c9f7f693331216ea1528faa1b98b9a7d995c3eab88e2263a6a91b1bb1e05be2"),
    "manual": ("experiments/enforcement/receipts/proof.json", "f2f8fdfcd53fd974c2db820e71137258ad763160b79ec95bf4912ceb4bb8f789"),
    "capability": ("experiments/capabilities/receipts/requirements-proof.json", "ca5cbf83e033609137c861c08d55de89bbf87965f6c446ed04786c064185bb78"),
}
SLOTS = {"gA": ("state_2", "start-A"), "gB": ("state_1", "start-B")}
STATS = ("installedSets", "candidatePolicies", "stateRegisterVisits", "opportunityChecks",
         "decisionQueries", "transitionChecks", "notificationSuccessors")

def digest(b):
    return sha256(b).hexdigest()

def canon(x):
    return json.dumps(x, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()

def pinned(k, override=None):
    path, expected = PINS[k]
    blob = (ROOT / path).read_bytes() if override is None else override
    if digest(blob) != expected:
        raise ValueError("STALE_INPUT:" + k)
    return json.loads(blob)

def need(ok, label):
    if not ok: raise ValueError(label)

def set_for(mask):
    return {n for i,n in enumerate(NAMES) if mask >> i & 1}

def mask_for(names):
    return sum(1 << NAMES.index(n) for n in names)

def init():
    service, manual, cap = (pinned(k) for k in PINS)
    A = service["arena"]
    rows, acts, initial = A["rows"], A["actions"], A["initial"]
    need(A["H"] == "all" and initial == "state_0" and len(rows) == 9
         and service["request"] == manual["request"] and service["request"]["due"] == 2
         and A["required"][initial] == acts and all(not a for s,a in A["required"].items() if s!=initial),
         "WRONG_BASE")
    need(manual["prior"] == service["seal"] and cap["inputs"]["storybook-service"] == service["seal"]
         and cap["inputs"]["caller"] == manual["seal"], "BROKEN_CERTIFICATE_LINK")
    table = {(r["stateId"], r["actionId"]): r for r in service["product"]["rows"]}
    need(len(table) == len(service["product"]["rows"]) == len(rows)*len(acts), "ROW_COVERAGE")
    for (s,a),r in table.items():
        expected = ({"kind":"unknown", "reason":r["outcome"]["reason"]} if r["sourceOutcome"] == "unknown" else
                    {"kind":"bad", "reason":r["outcome"]["reason"]} if r["outcome"]["breach"] else
                    {"kind":"pass","to":r["afterStateId"]})
        need(rows[s][a] == expected and expected["kind"]!="unknown", "OPEN_OR_DRIFTED_PRODUCT")
    values = {r["id"]:r["values"] for r in service["product"]["states"]}
    need(values.keys() == rows.keys() and all(v["count"] == len(v["live"]) for v in values.values()),"STATE_COVERAGE")
    passive = manual["boundaries"]["passive"]["rights"]
    active = manual["boundaries"]["beforeAccept"]["rights"]
    need(all((passive[s][a]=="absent") == (active[s][a]=="absent") for s in rows for a in acts)
         and all(passive[s][a]=="external" and active[s][a]=="gate" for s,a in SLOTS.values()),
         "AUTHORITY_DRIFT")
    target = manual["boundaries"]["beforeAccept"]["synthesis"]["reachable"]
    need(set(target) == {"state_0","state_1","state_2"}
         and set(target[initial]["allow"]) == {"start-A","start-B"}
         and set(target["state_1"]["allow"]) == {"finish-A","abort-A"}
         and set(target["state_2"]["allow"]) == {"finish-B","abort-B"}, "TARGET_DRIFT")
    need(manual["boundary"]["unit"] == "admission or settlement, excluding early false and pre-entry denial"
         and cap["registers"]["caller/none/tick"]["lower"]==2
         and cap["registers"]["caller/none/tick"]["upper"]==2,"TIME_OR_REGISTER_DRIFT")
    # Idle actions are gate-controlled and mandatory; non-idle installation only at two slots.
    return A, values, passive, active, target

def rights_for(installed, passive, active, initial):
    rights = {s: dict(r) for s,r in passive.items()}
    rights[initial] = dict(active[initial])
    for k in installed:
        s,a = SLOTS[k]
        rights[s][a] = "gate"
    return rights

def gate_allows(table, n_sensor, sensor, reg, action):
    # table has 2 decisions per (register, snapshot); only start proposals are gate-controlled.
    return bool(table >> (2*(reg*n_sensor+sensor)+(action=="start-B")) & 1)

def trial(A, values, rights, table, update, n_sensor, complete_ticks, count,
          *, noisy=False, missing_idle_B=False, stuck_busy=False, spurious_denials=False):
    Q = deque([(A["initial"],0)])
    path = {(A["initial"],0): []}
    reachable = {}
    while Q:
        s,r = Q.popleft()
        count["stateRegisterVisits"] += 1
        detected = int(n_sensor==2 and not stuck_busy and values[s]["count"]>0)
        offers = []
        denied = []
        for a in A["actions"]:
            right = rights[s][a]
            if right == "absent": continue
            count["opportunityChecks"] += 1
            allow = right == "external"
            if right == "gate":
                need(a.startswith("start-"),"GATE_ALPHABET")
                count["decisionQueries"] += 1
                allow = gate_allows(table,n_sensor,detected,r,a)
                if not allow: denied.append(a)
            if allow: offers.append(a)
        mandatory = ({"start-A"} if missing_idle_B else {"start-A","start-B"}) if s==A["initial"] else set()
        mandatory |= {a for a in A["actions"] if rights[s][a]=="external"}
        if missing := sorted(mandatory - set(offers)):
            return False,{"cause":"MANDATORY_REJECTED","prefix":path[s,r],"missing":missing}
        if not offers:
            return False,{"cause":"DEADLOCK","prefix":path[s,r]}
        reachable[s,r] = offers
        def append(t,r2,a,notice):
            count["notificationSuccessors"] += 1
            if (t,r2) not in path:
                path[t,r2] = path[s,r] + [[a,notice]]
                Q.append((t,r2))
        for a in offers:
            count["transitionChecks"] += 1
            e=A["rows"][s][a]
            if e["kind"]!="pass":
                return False,{"cause":e["kind"],"word":path[s,r]+[[a,"terminal"]],"reason":e["reason"]}
            t=e["to"]
            if complete_ticks:
                append(t,update[r],a,"tick")
                if noisy: append(t,r,a,"MISSING_TICK")
            else:
                append(t,r,a,"silent")
        if complete_ticks and spurious_denials:
            for a in denied: append(s,update[r],a,"SPURIOUS_DENIAL_TICK")
    return True, {"registerStates":len(update), "sensorStates":n_sensor, "policyBits":table,
                  "tickUpdate":list(update), "reachable":[{"state":s,"register":r,"allowed":a}
                   for (s,r),a in sorted(reachable.items())],
                  "retainedStateActionPairs":len({(s,a) for (s,r),aa in reachable.items() for a in aa})}

def oracle(mask, boundary, **kwargs):
    A, values, passive, active, _ = boundary
    ns = set_for(mask)
    nmem = 2 if "memoryBit" in ns else 1
    nsensor = 2 if "busy" in ns else 1
    complete = "completeTicks" in ns
    offered = ns & SLOTS.keys()
    counts = Counter(dict.fromkeys(STATS,0))
    failures=Counter()
    first={}
    for bits in range(4):
        installed=set_for(bits)
        if not installed <= offered: continue
        counts["installedSets"] += 1
        rights=rights_for(installed,passive,active,A["initial"])
        updates=product(range(nmem), repeat=nmem) if complete else (tuple(range(nmem)),)
        for update in updates:
            for table in range(1 << (nmem*nsensor*2)):
                counts["candidatePolicies"] += 1
                ok,x=trial(A,values,rights,table,update,nsensor,complete,counts,**kwargs)
                if ok:
                    return {"mask":mask,"features":sorted(ns),"status":"SAT","counts":dict(counts),
                            "installed":sorted(installed),"witness":x,"failedCounts":dict(failures)}
                failures[x["cause"]]+=1
                first.setdefault(x["cause"],x)
    return {"mask":mask,"features":sorted(ns),"status":"UNSAT","counts":dict(counts),
            "failedCounts":dict(failures),"firstFailures":first}

def formula(mask):
    gA,gB,busy,tick,mem=(name in set_for(mask) for name in NAMES)
    return gA and gB and (busy or (tick and mem))

def metrics(rows):
    c=Counter()
    for r in rows:c.update(r["counts"])
    return {"packageQueries":len(rows), "SAT":sum(r["status"]=="SAT" for r in rows),
            "UNSAT":sum(r["status"]=="UNSAT" for r in rows), **dict(c)}

def compact_certificate(boundary, positive, negative):
    """Validate proposed boundary witnesses, rather than rerun controller search."""
    A, values, passive, active, target = boundary
    certificates=[]
    total=Counter()
    for mask in positive:
        ns=set_for(mask)
        need({"gA","gB"}<=ns,"WITNESS_PERMISSION")
        rights=rights_for({"gA","gB"},passive,active,A["initial"])
        c=Counter(dict.fromkeys(STATS,0))
        c["installedSets"]+=1
        c["candidatePolicies"]+=1
        read_busy="busy" in ns
        need(read_busy or {"memoryBit","completeTicks"}<=ns,"WITNESS_INTERFACE")
        update=(0,) if read_busy else (1,0)
        ok,w=trial(A,values,rights,3,update,2 if read_busy else 1,not read_busy,c)
        need(ok and w["retainedStateActionPairs"]==6,"CERTIFICATE_POLICY_FAIL")
        need({r["state"]:r["allowed"] for r in w["reachable"]} ==
             {s:row["allow"] for s,row in target.items()},"CERTIFICATE_WRONG_TARGET")
        cert={"mask":mask,"status":"SAT","policy":w,"counters":dict(c)}
        total.update(c);certificates.append(cert)
    for mask in negative:
        ns=set_for(mask)
        lacking={"gA","gB"}-ns
        can_distinguish = "busy" in ns or {"memoryBit","completeTicks"}<=ns
        need(lacking or not can_distinguish,"UNSAT_CERT_NO_CAUSE")
        k=sorted(lacking)[0] if lacking else "gB"
        s,a=SLOTS[k]
        first="start-"+("B" if a[-1]=="A" else "A")
        last="finish-"+a[-1]
        c=Counter(dict.fromkeys(STATS,0))
        # Check one forced 3-edge path, independent of controller enumeration.
        i=A["initial"]
        c["stateRegisterVisits"]+=1;c["opportunityChecks"]+=1;c["transitionChecks"]+=1
        need(first in A["required"][i] and a in A["required"][i] and
             active[i][first]=="gate" and active[i][a]=="gate" and
             A["rows"][i][first]=={"kind":"pass","to":s},"UNSAT_IDLE_NOT_FORCED")
        c["stateRegisterVisits"]+=1;c["opportunityChecks"]+=1;c["transitionChecks"]+=1
        e=A["rows"][s][a]
        need(passive[s][a]=="external" and active[s][a]=="gate" and e["kind"]=="pass","UNSAT_CROSS_START")
        t=e["to"]
        if lacking:
            need(k not in ns,"UNSAT_GATE_ACTIVATABLE")
            reason="authority missing: cross start remains external"
        else:
            # If cross gate installed, queried key is the same at idle and after first start.
            # A package lacking memory has only one register state; lacking delivered ticks
            # has no updates at all. Either way the register at both prefixes is identical.
            need("busy" not in ns and ("memoryBit" not in ns or "completeTicks" not in ns),
                 "NONCONSTANT_OBSERVATION")
            c["decisionQueries"]+=2  # same query key at idle and first busy
            reason="if not installed external; if installed both query keys coincide"
        c["stateRegisterVisits"]+=1;c["opportunityChecks"]+=1;c["transitionChecks"]+=1
        terminal=A["rows"][t][last]
        need(passive[t][last]==active[t][last]=="external" and terminal["kind"]=="bad","UNSAT_SETTLEMENT")
        cert={"mask":mask,"status":"UNSAT","forcedWord":[first,a,last],"states":[i,s,t],
              "reason":reason,"terminal":terminal,"counters":dict(c)}
        total.update(c);certificates.append(cert)
    return {"packageQueries":len(certificates),"certificates":certificates,"metrics":dict(total)}


def prove_boundary():
    boundary = init()
    A,values,passive,active,target = boundary
    # Proposed certificate, not an algorithm for discovering the boundary.
    pos=[mask_for(x) for x in (("gA","gB","busy"),("gA","gB","completeTicks","memoryBit"))]
    neg=[mask_for(set(NAMES)-{n}) for n in ("gA","gB")] + [
        mask_for(("gA","gB","completeTicks")),mask_for(("gA","gB","memoryBit"))]
    low=[oracle(m,boundary) for m in pos]
    high=[oracle(m,boundary) for m in neg]
    need(all(r["status"]=="SAT" for r in low) and all(r["status"]=="UNSAT" for r in high),"BOUNDARY_WRONG")
    certified={}
    for m in range(32):
        s=[p for p in pos if p&m==p]
        f=[p for p in neg if p&m==m]
        need(bool(s)!=bool(f),"BOUNDARY_COVERAGE")
        certified[str(m)]={"status":"SAT" if s else "UNSAT","by":s or f}
    compact=compact_certificate(boundary,pos,neg)
    # Validate via same oracle, new independent runs, all packages. Counts include unsuccessful attempts.
    full=[oracle(m,boundary) for m in range(32)]
    for row in full:
        m=row["mask"]
        need((row["status"]=="SAT")==formula(m) and row["status"]==certified[str(m)]["status"],"FORMULA_COUNTEREXAMPLE")
        if row["status"]=="SAT":
            projected={}
            for r in row["witness"]["reachable"]:
                s=r["state"]
                need(r["allowed"]==target[s]["allow"],"NOT_EXACT_POLICY")
                projected[s]=r["allowed"]
            need(set(projected)==target.keys() and row["witness"]["retainedStateActionPairs"]==6,"TARGET_REACHABILITY")
    # Structural necessity: both idle branches mandatory, unmasked settlement can be bad after cross start.
    forced=[]
    for k,(busy_s,second) in SLOTS.items():
        first=second.replace(second[-1],"B" if second[-1]=="A" else "A")
        need(A["rows"][A["initial"]][first]=={"kind":"pass","to":busy_s},"FORCED_START")
        after=A["rows"][busy_s][second]["to"]
        last="finish-"+second[-1]
        need(passive[busy_s][second]=="external" and passive[after][last]=="external" and
             A["rows"][after][last]["kind"]=="bad","AUTHORITY_WITNESS")
        forced.append({"missing":k,"word":[first,second,last],"states":[A["initial"],busy_s,after],
                       "terminal":A["rows"][after][last]})
    # No bad move in the initial/one-pending opportunity subgraph. Every 3-step
    # forcing path therefore attains the global earliest breach in this domain.
    short=[(s,a) for s in ("state_0","state_1","state_2") for a in A["actions"]
           if passive[s][a]!="absent"]
    need(len(short)==8 and all(A["rows"][s][a]["kind"]=="pass" for s,a in short),"BREACH_SHORTER_THAN_THREE")
    # In the absence of an informative current snapshot and of complete delivered notices plus state,
    # the gate sees identical values at idle and after either compulsory start.
    conflict=[]
    for k,(s,a) in SLOTS.items():
        opposite="start-"+("B" if a[-1]=="A" else "A")
        need(A["rows"][A["initial"]][opposite]["to"]==s and
             active[A["initial"]][a]=="gate" and active[s][a]=="gate","NO_COMMON_QUERY")
        conflict.append({"leftPrefix":[],"rightPrefix":[opposite],"proposal":a,
                         "leftRequired":True,"rightMustReject":True,
                         "commonInterface":"no informative observation or memory update"})
    # Negative assumption controls: independently rerun full finite oracle on altered interfaces.
    tickm=pos[1]
    busy=pos[0]
    controls={
        "lostPulseAdversarial":oracle(tickm,boundary,noisy=True),
        "spuriousPulseOnDenial":oracle(tickm,boundary,spurious_denials=True),
        "staleBusyAlwaysFalse":oracle(busy,boundary,stuck_busy=True),
        "onlyIdleAMandatory":oracle(mask_for(("gB",)),boundary,missing_idle_B=True),
    }
    need([r["status"] for r in controls.values()] == ["UNSAT","UNSAT","UNSAT","SAT"],"CONTROL_WRONG")
    p=ROOT/PINS["manual"][0]
    try: pinned("manual",p.read_bytes()+b"\n")
    except ValueError as e: need(str(e)=="STALE_INPUT:manual","DRIFT_WRONG")
    else: raise ValueError("UNDETECTED_INPUT_DRIFT")
    # Monotone extension under optional install, read ignored, silent update identity and constant register.
    # Coverage is independently checked for all subset/superset pairs.
    pairs=0
    for m in range(32):
        for n in range(32):
            if m&n==m:
                pairs+=1
                need(not (full[m]["status"]=="SAT" and full[n]["status"]=="UNSAT"),"NONMONOTONE")
    return {"format":"sbs.manual-capability-experiment/1","sourcePins":PINS,
            "scope":{"relationStates":len(A["rows"]),"relationRows":sum(map(len,A["rows"].values())),
                     "physicalOpportunities":sum(x!="absent" for r in passive.values() for x in r.values()),
                     "mandatory":"both idle starts and all physically available external settlements; nonblocking",
                     "clock":"admission or settlement, before-entry denials and absent actions uncharged",
                     "capabilities":NAMES,"slots":SLOTS,"liveRuntime":"UNKNOWN",
                     "extraGateInstallation":"optional; active slots otherwise external",
                     "register":"deterministic, initial 0 WLOG, tick-only update; no implicit observation of gate calls"},
            "formula":"gA && gB && (busy || (completeTicks && memoryBit))",
            "minimalSAT":low,"maximalUNSAT":high,"fullEnumeration":full,"derived":certified,
            "compactBoundary":compact,"shortestBad":3,"shorterReachableOpportunityChecks":len(short),
            "metrics":{"boundary":metrics(low+high),"full":metrics(full),"subsetPairs":pairs,
                       "certificateClassifications":32,"newSourceObservations":0},
            "authorityWitnesses":forced,"observationConflict":conflict,
            "controls":controls,"driftControl":"STALE_INPUT:manual"}

if __name__=="__main__":
    result=prove_boundary()
    print(canon(result).decode())
