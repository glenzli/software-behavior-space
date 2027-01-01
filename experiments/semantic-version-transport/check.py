"""Fixed synthetic source-version transport experiment. No source/runtime authority."""
from collections import Counter
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import re
import sys
from unittest.mock import patch

if not __debug__ or len(sys.argv)!=1: raise ValueError("TRANSPORT_FIXED_OFFLINE_ENTRY")
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
REL="experiments/semantic-version-transport/"
ARCH=REL+"archive/"
PIN_SHA="bcd66cd0b129fb3a056be7424b76f66a908c24c8be887437a5386b8162a40d46"
PLAN_SHA="6465db1dcbcdc47717c920327dbfe7ed7f2b94a9b0e99fae52ffc73a44d3eb65"
GOALS_SHA="56b5f9bcaa6c779bbc6f3b8bd1625c4ba5b6f3362260a0f8a50b15045092bb4e"
SCOPE_SHA="18ea64688bc2f4ce4df6e1d89c88ad38d7c2e2bbcd556e13e0d30dd7d57f5f6a"
ORACLE_SHA="55c062f3ed7d39c9fd46d208da0f3f5f658f16990196d79969b8f811a0de9b4b"
LIMIT=8*1024*1024
EMPTY="e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
OLD_GOALS="experiments/assessment-wave-synthetic/receipts/proof.json"
OLD_CHECK="experiments/assessment-wave-synthetic/receipts/check.json"
OLD_AND="experiments/incremental-conjunction/check.json"
CLANG="experiments/clang-statement/receipts/"
FIXTURES="experiments/ssa-statement/archive/FIXTURES.json"
G2="g2-local"
G1="g1-all-positive"
BOTH="reject-false-with-clear"
VERSIONS=("baseline","variant")
H=lambda b:sha256(b).hexdigest()

def need(ok,reason):
    if not ok: raise ValueError(reason)

def raw(path):
    need(type(path) is str and re.fullmatch(r"[A-Za-z0-9_./-]+",path)
         and all(x and x not in (".","..") for x in path.split("/")),"TRANSPORT_FIXED_PATH")
    p=ROOT/path
    need(all(not q.is_symlink() for q in (p,*p.parents) if q.is_relative_to(ROOT))
         and p.is_file(),"TRANSPORT_FIXED_PATH")
    with p.open("rb") as f: b=f.read(LIMIT+1)
    need(len(b)<=LIMIT,"TRANSPORT_FIXED_SIZE")
    return b

def fixed(path,h):
    b=raw(path)
    need(H(b)==h and (bool(b) or h==EMPTY),"TRANSPORT_FIXED_SHA:"+path)
    return b

def parse(b):
    def unique(xs):
        z={}
        for k,v in xs:
            need(k not in z,"TRANSPORT_DUPLICATE_JSON");z[k]=v
        return z
    def invalid(x):raise ValueError("TRANSPORT_NUMERIC_JSON")
    return json.loads(b,object_pairs_hook=unique,parse_constant=invalid,parse_float=invalid)

def read_pins():
    pinraw=fixed(REL+"READ_PINS.sha256",PIN_SHA)
    out={}
    for line in pinraw.decode().splitlines():
        m=re.fullmatch(r"([0-9a-f]{64})  ([A-Za-z0-9_./-]+)",line)
        need(m is not None and m[2] not in out,"TRANSPORT_PIN_FORMAT")
        h,p=m.groups();fixed(p,h);out[p]=h
    need(len(out)==56,"TRANSPORT_PIN_COUNT")
    return out

# Verify existing code/data bytes before any owner import.
read_pins()
fixed(ARCH+"MANIFEST.sha256",PLAN_SHA)
sys.path.insert(0,str(ROOT))
from src.feedback.runtime import canonical,digest
from src.assessment.wave_goal_projection import synthetic_readout as wave,core
from src.assessment import wave_chain_roster as native
from src.certificate_dag import ports,dag

def same(a,b):return canonical(a)==canonical(b)
def seal_ok(p):return p.get("seal")==digest({k:v for k,v in p.items() if k!="seal"})
def document(p,pins):
    need(p in pins,"TRANSPORT_PIN_MISSING:"+p)
    return parse(fixed(p,pins[p]))

def select_keys(x,keys):return {k:x[k] for k in keys}

# ---------------- Qualified old/new behavior provider, independent of goals ----------------

ID_FIELDS=("sourceRef","scopeRef","ownerPatternRef","epochPatternRef")
PATH_FIELDS=("path","guards","status","post","outcome","methodClock","collectClock",
             "clearExpressionCount","roleMap","mayRead","mayWrite","framePreserved",
             "projectedFootprintComplete")
RESET_FIELDS=("pre","post","guard","completedClock","authority")

def admit_versions(p,bs,fixtures):
    need(tuple(bs)==VERSIONS and p["actualRuntime"]=="UNKNOWN"
         and p["actualRminus"]==[] and p["actualRplus"]=={"kind":"OPEN","carrierClosed":False}
         and p["newActualRows"]==0 and p["sourceASTQualification"]=="ABSENT_SYNTHETIC_NORMALIZED_FIXTURE_ONLY",
         "TRANSPORT_VERSION_AUTHORITY")
    a,b=[p["derived"][v] for v in VERSIONS]
    need(all(a[k]!=b[k] for k in ID_FIELDS),"TRANSPORT_DISTINCT_SEMANTIC_VERSIONS")
    for v,d in zip(VERSIONS,(a,b)):
        z=bs[v];f=fixtures[v]
        need(z["view"]==v and not z["withdrawnSites"] and not d["withdrawnSites"]
             and z["statementProofSeal"]==p["seal"] and z["sourceAuthority"]==wave.AUTH
             and all(z[k]==d[k]==f[k] for k in ID_FIELDS)
             and f["scopeRef"]==digest(f["scope"]) and f["scope"]["sourceRef"]==d["sourceRef"]
             and z["phaseCounts"]=={"complete":352,"unoffered":152}
             and seal_ok(z),"TRANSPORT_FULL_VERSION_ONLY")
    contracts=[{k:v for k,v in fixtures[n]["scope"].items() if k!="sourceRef"} for n in VERSIONS]
    need(same(*contracts) and same(select_keys(a["reset"],RESET_FIELDS),select_keys(b["reset"],RESET_FIELDS)),
         "TRANSPORT_COMMON_DECLARED_PREMISES_AND_RESET")
    # Matched guard, complete normal target, full projected state transformation.
    # The projected source role references are separate from their symbolic values.
    def paths(d):return {canonical(z["guards"]):z for z in d["paths"]}
    pa,pb=paths(a),paths(b)
    need(len(pa)==len(pb)==2 and set(pa)==set(pb),"TRANSPORT_COMPLETE_BRANCH_ALIGNMENT")
    entries=[]
    for k,x in pa.items():
        y=pb[k]
        need(all(z["status"]=="COMPLETE_SYNTHETIC_CONDITIONAL_RESPONSE" and z["methodClock"]==2
                 and z["collectClock"]==1 and z["projectedFootprintComplete"] is True for z in (x,y))
             and all(same(x[f],y[f]) for f in ("path","guards","resetGuards","post","framePreserved","clearExpressionCount"))
             and same({a:b for a,b in x["roleMap"].items() if a!="returnBool"},
                      {a:b for a,b in y["roleMap"].items() if a!="returnBool"}),
             "TRANSPORT_COMMON_POST_FRAME")
        entries.append({"oldPathRef":digest(x),"newPathRef":digest(y),"guards":x["guards"],
                        "postTermRef":digest(x["post"]),"frameRef":digest(x["framePreserved"]),
                        "oldReturnTerm":x["outcome"],"newReturnTerm":y["outcome"],
                        "clock":2,"roleOrderEqual":[e["primitive"] for e in x["primitiveEvents"]]==
                                                     [e["primitive"] for e in y["primitiveEvents"]]})
    return {"commonPremiseRef":digest(contracts[0]),"premiseRefs":[digest(fixtures[v]["scope"]) for v in VERSIONS],
            "resetValueProjectionRef":digest(select_keys(a["reset"],RESET_FIELDS)),"paths":entries,
            "actualIdentityTransported":False}

def archived_clang(p,pins,scope):
    syntax=document(CLANG+"syntax-proof.json",pins)
    effect=document(CLANG+"effect-proof.json",pins)
    checks=[document(CLANG+k+"-check.json",pins) for k in ("syntax","effect")]
    for z,c in zip((syntax,effect),checks):
        need(seal_ok(z) and c["checked"] and c["seal"]==z["seal"]
             and z["newActualRows"]==c["newActualRows"]==0
             and z["actualRuntime"]==c["actualRuntime"]=="UNKNOWN"
             and c["compilerInvocationsInThisCheck"]==c["currentSourceVerifierInvocations"]==0,
             "TRANSPORT_CLANG_ARCHIVED_CHECK")
    s=scope["stage85"]
    need(effect["captureSeal"]==syntax["captureSeal"]==s["captureSeal"] and
         effect["syntaxProofSeal"]==syntax["seal"]==s["syntaxProofSeal"]
         and effect["seal"]==s["seal"] and effect["comparison"]["priorProofSeal"]==p["seal"]
         and effect["declaredContractAuthority"]==s["authority"]
         and not effect["comparison"]["actualOrSourceIdentityTransported"],
         "TRANSPORT_CLANG_ARCHIVE_BINDING")
    maps=effect["comparison"]["transport"]
    need(same(maps,s["roleOnlyTermCalibration"]) and len(maps)==len(effect["items"])==2,
         "TRANSPORT_CLANG_TERM_CALIBRATION")
    need(len(syntax["typedSyntax"])==len(s["versions"])==2,"TRANSPORT_CLANG_SYNTAX_ROSTER")
    for v,item,t,sv,syntax_entry in zip(VERSIONS,effect["items"],maps,s["versions"],syntax["typedSyntax"]):
        d=item["derived"];old=p["derived"][v];prem=item["premise"]
        typed=syntax_entry["syntax"]
        need(all(d[k]==sv[k] and d[k]!=old[k] for k in ID_FIELDS)
             and item["sourceFile"]==sv["sourceFile"]==t["sourceFile"] and item["syntaxRef"]==sv["syntaxRef"]
             and typed["sourceFile"]==item["sourceFile"] and typed["sourceSHA"]==prem["sourceSHA"]
             and typed["syntaxRef"]==prem["syntaxRef"]==item["syntaxRef"]
             and syntax_entry["conditionalInterpretationNotEstablished"] is True
             and pins["experiments/clang-statement/archive/"+item["sourceFile"]]==prem["sourceSHA"]==sv["sourceSHA"]
             and seal_ok(prem) and prem["seal"]==sv["premiseSeal"]
             and prem["actualCallerQualified"] is prem["externalLibraryBodiesQualified"] is False
             and t["newScopeRef"]==d["scopeRef"] and t["oldScopeRefCalibrationOnly"]==old["scopeRef"]
             and t["newSyntheticSourceRef"]==d["sourceRef"] and t["oldSyntheticSourceRefCalibrationOnly"]==old["sourceRef"]
             and t["allGuardsOrderedEffectPayloadsStoreReturnClockEqual"] is True
             and t["pointOrPhysicalIdentityTransported"] is False
             and same(select_keys(d["reset"],RESET_FIELDS),select_keys(old["reset"],RESET_FIELDS))
             and same([select_keys(x,PATH_FIELDS) for x in d["paths"]],
                      [select_keys(x,PATH_FIELDS) for x in old["paths"]]),
             "TRANSPORT_CLANG_SEPARATE_CONDITIONAL_TERM_LINK")
    return {"syntaxSeal":syntax["seal"],"effectSeal":effect["seal"],"termOnlyLinks":maps,
            "concretePointOrActualIdentityTransported":False}

def unique_map(items,key,reason):
    out={}
    for x in items:
        k=key(x);need(k not in out,reason);out[k]=x
    return out

def basis_index(b):
    return unique_map([(c,z) for c in b["members"] for z in c["points"]],
                      lambda x:(x[1]["beforeStateRef"],x[1]["slot"]),"TRANSPORT_BASIS_POINT_KEY")

def aligned_roster(p,parent,bs,frame):
    r=parent["relation"]
    # Original archive provides only independent declared input/slot identities.
    template=unique_map([(z["release"]["stateRef"],z["release"]["params"]["slot"],z["release"]["pointRef"]) for z in r["known"]]
                        +[(z["stateRef"],z["params"]["slot"],z["pointRef"]) for z in r["open"]],
                        lambda z:(z[0],z[1]),"TRANSPORT_TEMPLATE_KEY")
    matches=unique_map(p["comparison"]["matchedKnown"]+p["comparison"]["matchedOpen"],
                       lambda x:x["oldPointRefCalibrationOnly"],"TRANSPORT_MATCH_DUPLICATE")
    indices={v:basis_index(bs[v]) for v in VERSIONS}
    rawrows={v:unique_map(p["syntheticRows"][v],lambda x:x["pointRef"],"TRANSPORT_SOURCE_POINT_DUPLICATE") for v in VERSIONS}
    paths={(x["oldPathRef"],x["newPathRef"]):x for x in frame["paths"]}
    out=[];used={v:set() for v in VERSIONS}
    for t in r["carrier"]:
        s=t["state"]
        for i in (0,1):
            inp=template[(t["stateRef"],i)][2];m=matches[inp];cc={};rows={}
            for v in VERSIONS:
                d=p["derived"][v];before_ref=digest({"syntheticScopeRef":d["scopeRef"],"state":s})
                c,z=indices[v][(before_ref,i)];row=rawrows[v][z["pointRef"]]
                need(z["pointRef"]==m[v+"SyntheticPointRef"] and z["pointRef"] not in used[v]
                     and row["beforeStateRef"]==before_ref and row["params"]=={"slot":i}
                     and all(row[k]==d[k] for k in ID_FIELDS)
                     and row["offer"] is c["offer"] and row["actualRuntime"]=="UNKNOWN",
                     "TRANSPORT_INDEPENDENT_POINT_ALIGNMENT")
                used[v].add(z["pointRef"]);cc[v]=c;rows[v]=row
            a,b=[rows[v] for v in VERSIONS];x,y=[cc[v] for v in VERSIONS]
            need(a["pointRef"]!=b["pointRef"] and x["key"]==y["key"]
                 and x["offer"] is y["offer"] and x["targetComplete"] is y["targetComplete"],
                 "TRANSPORT_INPUT_OFFER_ALIGNMENT")
            if x["offer"]:
                f=paths[(a["generatedPathRef"],b["generatedPathRef"])]
                need(x["targetComplete"] and y["targetComplete"] and
                     a["methodClock"]==b["methodClock"]==f["clock"]==2 and
                     a["relationRef"]==m["baselineSyntheticRelationRef"] and b["relationRef"]==m["variantSyntheticRelationRef"]
                     and a["relationRef"]!=b["relationRef"]
                     and all(z["status"]=="COMPLETE_SYNTHETIC_CONDITIONAL_TEMPLATE" and z["conditionalRows"]==[z["relationRef"]]
                             and z["outcome"]["kind"]=="RETURN" and z["outcome"]["type"]=="bool"
                             and type(z["outcome"]["value"]) is bool for z in (a,b))
                     and f["roleOrderEqual"]==same(a["primitiveOrder"],b["primitiveOrder"]),
                     "TRANSPORT_COMPLETE_DECLARED_MODEL_ROWS")
            else:
                f=None
                need(not x["targetComplete"] and not y["targetComplete"] and
                     all(z["conditionalRows"]==[] and z["methodClock"] is None and z["outcome"] is None for z in (a,b)),
                     "TRANSPORT_UNOFFERED_OPEN_NOT_TARGET")
            out.append({"inputTemplateRef":inp,"inputStateRef":t["stateRef"],"stateIndex":t["oldStateIndex"],"slot":i,
                        "before":s,"cellKey":x["key"],"offer":x["offer"],"frame":f,"rows":rows})
    need(len(out)==len(matches)==len(template)==504 and len(r["carrier"])==252
         and len(used["baseline"])==len(used["variant"])==504 and not used["baseline"]&used["variant"]
         and len({x["inputTemplateRef"] for x in out})==504 and sum(z["offer"] for z in out)==352,
         "TRANSPORT_COMPLETE_INPUT_ROSTER")
    return out

# ---------------- Goal-relative evidence and transport, no new monitor ----------------

def goal_scope(b,q,fixture,alignment):
    return {**select_keys(b,ID_FIELDS),"version":b["view"],"viewRef":b["viewRef"],"basisRef":b["seal"],
            "authority":wave.AUTH,"premiseRef":digest(fixture["scope"]),"alignmentRef":alignment,
            "goalRef":digest(q),"clock":q["clock"],"phase":"COMPLETE_SYNTHETIC_RESET_AND_COLLECT_PAIR",
            "actualRuntime":"UNKNOWN"}

def get_cells(b):
    return unique_map(b["members"],lambda c:tuple(c["key"]),"TRANSPORT_CELL_KEY")

def classify_native(result):
    return unique_map([{"pointRef":ref,"label":c["classification"],"clock":c["targetCompletedClock"]}
                       for c in result["classes"] for ref in c["pointRefs"]],
                      lambda x:x["pointRef"],"TRANSPORT_NATIVE_POINT_CLASS")

def selected(q,b):
    cells=[c for c in b["members"] if c["key"][3] in q["slots"]]
    where,_=wave.group(cells,q["where"],"where")
    need(all(type(v[0]) is bool for v in where.values()),"TRANSPORT_SELECTION_DEFINED")
    return {k:v[0] for k,v in where.items()}

def require_goal(q):
    native.requirement(q)
    need(q["goal"]==native.ADMITTED and q["clock"]==native.CLOCK and q["additionalCollects"]==0,
         "TRANSPORT_ONLY_FIXED_ADMITTED_TARGET")

def goal_inputs(g,bs,ledger,fixtures,alignment):
    q=g["requirement"];require_goal(q)
    _,deps,_=core.compile_monitor(q["forbidden"],"forbidden")
    oldres=wave.assessment(q,bs["baseline"])
    oldlabels=classify_native(oldres)
    need(len(oldlabels)==504 and oldres["allDeclaredCompletionsQualified"] and oldres["nonemptyDeclaredDomain"],
         "TRANSPORT_OLD_PROOF_DOMAIN")
    scopes={v:goal_scope(bs[v],q,fixtures[v],alignment) for v in VERSIONS}
    sels={v:selected(q,bs[v]) for v in VERSIONS};cells={v:get_cells(bs[v]) for v in VERSIONS};mem={v:{} for v in VERSIONS}
    for x in ledger:
        key=tuple(x["cellKey"]);take=sels["baseline"].get(key,False)
        need(take==sels["variant"].get(key,False),"TRANSPORT_SELECTOR_MEMBERSHIP_CHANGED")
        phase="NOT_SELECTED" if not take else "OUTSIDE_ENTERED_DOMAIN" if not x["offer"] else "TARGET"
        for v in VERSIONS:
            row=x["rows"][v];cell=cells[v][key];pid=row["pointRef"]
            projection=select_keys(cell["roleValues"],deps) if phase=="TARGET" else None
            entry={"pointRef":pid,"inputTemplateRef":x["inputTemplateRef"],"slot":x["slot"],"phase":phase,
                   "conditionalRelationRef":row.get("relationRef") if phase=="TARGET" else None,
                   "targetClock":row["methodClock"] if phase=="TARGET" else None,"roleProjection":projection,
                   "coherentDeclaredModelLower":phase=="TARGET"}
            if v=="baseline":
                z=oldlabels[pid]
                need((phase=="TARGET" and z["label"] in ("PASS","BAD") and z["clock"]==entry["targetClock"]==2)
                     or (phase!="TARGET" and z["label"]==phase and z["clock"] is None),"TRANSPORT_OLD_TARGET_PHASE")
                entry["label"]=z["label"]
            mem[v][pid]=entry
    o,n=[mem[v] for v in VERSIONS]
    old=ports.port("ROW",scopes["baseline"],{"nativeResultRef":digest(oldres),"status":oldres["primaryStatus"],
                       "roster":o,"completeUpper":True,"nonemptyTargetLower":True})
    target=[x for x in n.values() if x["phase"]=="TARGET"]
    need(len(n)==len(o)==504 and target and all(x["coherentDeclaredModelLower"] and x["targetClock"]==2 for x in target),
         "TRANSPORT_NEW_INDEPENDENT_TARGET_COVER")
    cover=ports.port("COVERAGE",scopes["variant"],{"roster":n,"completeUpper":True,"nonemptyTargetLower":True})
    pair_scope={"kind":"EXPLICIT_QUALIFIED_SYNTHETIC_SEMANTIC_VERSION_TRANSPORT","oldScopeRef":digest(old["scope"]),
                "newScopeRef":digest(cover["scope"]),"goalRef":digest(q),"clock":q["clock"],"alignmentRef":alignment}
    oldby=unique_map(o.values(),lambda x:x["inputTemplateRef"],"TRANSPORT_OLD_INPUT_DUPLICATE")
    upper=[];residual=[];lifts=[]
    for b in target:
        a=oldby[b["inputTemplateRef"]]
        need(a["phase"]=="TARGET" and a["slot"]==b["slot"] and a["targetClock"]==b["targetClock"]==2,
             "TRANSPORT_MATCHED_GOAL_DOMAIN")
        edge={"oldPointRef":a["pointRef"],"newPointRef":b["pointRef"],"inputTemplateRef":a["inputTemplateRef"],
              "oldRelationRef":a["conditionalRelationRef"],"newRelationRef":b["conditionalRelationRef"]}
        equal=same(a["roleProjection"],b["roleProjection"])
        if g["id"]==G1:
            if a["label"]=="BAD" and equal:lifts.append(edge)
        elif equal:
            need(a["label"]=="PASS","TRANSPORT_OLD_GOOD_SUPPORT");upper.append(edge)
        else:residual.append(edge)
    kind="LOWER_BAD_LIFT" if g["id"]==G1 else "UPPER_GOOD_COVER"
    bridge=ports.port("ROW",pair_scope,{"kind":kind,"oldClaimRef":digest(old),"newCoverRef":digest(cover),
                                      "covered":upper,"residual":residual,"lowerLifts":lifts})
    return {"q":q,"old":old,"cover":cover,"bridge":bridge,"oldResult":oldres}

def residual_evidence(x,b):
    residual={e["newPointRef"] for e in x["bridge"]["value"]["residual"]}
    need(residual,"TRANSPORT_EMPTY_RESIDUAL_QUERY")
    cells=[]
    for c in b["members"]:
        ids={z["pointRef"] for z in c["points"]}
        if ids&residual:
            need(ids<=residual and c["targetComplete"] and c["offer"],"TRANSPORT_RESIDUAL_CELL_COVER")
            cells.append(c)
    need({z["pointRef"] for c in cells for z in c["points"]}==residual,"TRANSPORT_RESIDUAL_ROSTER")
    classified,audit=wave.group(cells,x["q"]["forbidden"],"forbidden")
    roster=x["cover"]["value"]["roster"];entries=[]
    for c in cells:
        f,why=classified[tuple(c["key"])]
        label="UNKNOWN_OBSERVATION" if f is None else "BAD" if f else "PASS"
        for z in c["points"]:
            member=roster[z["pointRef"]]
            entries.append({"newPointRef":member["pointRef"],"newRelationRef":member["conditionalRelationRef"],
                            "roleProjection":member["roleProjection"],"classification":label,"reason":why})
    return ports.port("ROW",x["cover"]["scope"],{"transportRef":digest(x["bridge"]),
                        "nativeMonitorAudit":audit,"entries":entries})

# ---------------- Fixed proof rules: consume only typed ports ----------------

def admitted(old,cover,bridge):
    for x in (old,cover,bridge):ports.valid(x)
    need([x["kind"] for x in (old,cover,bridge)]==["ROW","COVERAGE","ROW"] and
         all(x["status"]=="KNOWN" for x in (old,cover,bridge)),"TRANSPORT_RULE_PORTS")
    a,b,t=old["scope"],cover["scope"],bridge["scope"]
    need(a["version"]=="baseline" and b["version"]=="variant" and
         all(a[k]!=b[k] for k in ID_FIELDS) and
         all(a[k]==b[k] for k in ("authority","alignmentRef","goalRef","clock","phase")) and
         a["authority"]==wave.AUTH and a["actualRuntime"]==b["actualRuntime"]=="UNKNOWN" and
         a["premiseRef"]!=b["premiseRef"] and
         a["clock"]==native.CLOCK and a["phase"]=="COMPLETE_SYNTHETIC_RESET_AND_COLLECT_PAIR"
         and t=={"kind":"EXPLICIT_QUALIFIED_SYNTHETIC_SEMANTIC_VERSION_TRANSPORT","oldScopeRef":digest(a),
                "newScopeRef":digest(b),"goalRef":a["goalRef"],"clock":a["clock"],"alignmentRef":a["alignmentRef"]},
         "TRANSPORT_RULE_SCOPE")
    o,n,z=[x["value"] for x in (old,cover,bridge)]
    need(z["oldClaimRef"]==digest(old) and z["newCoverRef"]==digest(cover)
         and all(x["completeUpper"] is True and x["nonemptyTargetLower"] is True for x in (o,n)),
         "TRANSPORT_RULE_COVER_BINDING")
    orows=o["roster"];nr=n["roster"]
    need(len(orows)==len(nr)==504 and set(orows).isdisjoint(nr) and
         all(k==v["pointRef"] for rs in (orows,nr) for k,v in rs.items()),"TRANSPORT_RULE_ROSTER")
    ta={v["inputTemplateRef"]:(k,v["phase"],v["slot"]) for k,v in orows.items()}
    tb={v["inputTemplateRef"]:(k,v["phase"],v["slot"]) for k,v in nr.items()}
    need(len(ta)==len(tb)==504 and set(ta)==set(tb) and all(ta[k][1:]==tb[k][1:] for k in ta),
         "TRANSPORT_RULE_FULL_SELECTION_COVER")
    target={k for k,v in nr.items() if v["phase"]=="TARGET"}
    need(target and all(nr[k]["coherentDeclaredModelLower"] and nr[k]["targetClock"]==2 and nr[k]["conditionalRelationRef"]
                        for k in target),"TRANSPORT_RULE_NONEMPTY")
    return o,orows,nr,z,target

def edge_rows(e,oldrows,newrows):
    a=oldrows.get(e["oldPointRef"]);b=newrows.get(e["newPointRef"])
    need(a is not None and b is not None and
         a["phase"]==b["phase"]=="TARGET" and a["inputTemplateRef"]==b["inputTemplateRef"]==e["inputTemplateRef"]
         and a["slot"]==b["slot"] and a["targetClock"]==b["targetClock"]==2
         and a["coherentDeclaredModelLower"] and b["coherentDeclaredModelLower"] and
         a["conditionalRelationRef"]==e["oldRelationRef"] and b["conditionalRelationRef"]==e["newRelationRef"]
         and e["oldRelationRef"]!=e["newRelationRef"],"TRANSPORT_RULE_EDGE_IDENTITY")
    return a,b

def witness(a,b,kind):
    result={"kind":kind,"newPointRef":b["pointRef"],"newRelationRef":b["conditionalRelationRef"],
            "inputTemplateRef":b["inputTemplateRef"],"clock":b["targetClock"],"conditionalModelOnly":True}
    if a is not None:result.update(oldPointRef=a["pointRef"],oldRelationRef=a["conditionalRelationRef"])
    return result

def upper_rule(old,cover,bridge,resolved):
    o,ar,br,t,target=admitted(old,cover,bridge);s=cover["scope"]
    ports.valid(resolved)
    need(resolved["kind"]=="ROW" and resolved["scope"]==s and t["kind"]=="UPPER_GOOD_COVER"
         and t["lowerLifts"]==[] and o["status"]=="SAT","TRANSPORT_RULE_UPPER_PREMISE")
    good=set();pending=set()
    for group,expect,dst in ((t["covered"],True,good),(t["residual"],False,pending)):
        for e in group:
            a,b=edge_rows(e,ar,br)
            need(a["label"]=="PASS" and same(a["roleProjection"],b["roleProjection"]) is expect,
                 "TRANSPORT_RULE_GOOD_PROJECTION")
            pid=b["pointRef"];need(pid not in good|pending,"TRANSPORT_RULE_OVERLAP");dst.add(pid)
    need(good|pending==target,"TRANSPORT_RULE_UNCOVERED_MEMBER")
    proved=set();bad=[];unknown=set()
    if resolved["status"]=="KNOWN":
        rv=resolved["value"]
        need(rv["transportRef"]==digest(bridge),"TRANSPORT_RULE_RESIDUAL_BINDING")
        for z in rv["entries"]:
            k=z["newPointRef"];b=br.get(k)
            need(k in pending and k not in proved|unknown|{w["newPointRef"] for w in bad}
                 and z["newRelationRef"]==b["conditionalRelationRef"] and same(z["roleProjection"],b["roleProjection"]),
                 "TRANSPORT_RULE_RESIDUAL_MEMBER")
            if z["classification"]=="PASS":proved.add(k)
            elif z["classification"]=="BAD":bad.append(witness(None,b,"NEWLY_CHECKED_CONDITIONAL_RESIDUAL_BAD"))
            elif z["classification"]=="UNKNOWN_OBSERVATION":unknown.add(k)
            else:raise ValueError("TRANSPORT_RULE_RESIDUAL_LABEL")
        need(proved|unknown|{w["newPointRef"] for w in bad}==pending,"TRANSPORT_RULE_RESIDUAL_COVER")
    else:unknown=pending.copy()
    status="UNSAT" if bad else "SAT" if len(good|proved)==len(target) else "UNKNOWN"
    value={"status":status,"mode":"UPPER_GOOD_TRANSPORT","transportedPass":len(good),
           "newResidualPass":len(proved),"newResidualBad":len(bad),"unresolvedTransportResidual":len(unknown),
           "selectedAdmittedTargetCount":len(target),"completeUpper":True,"nonemptyDeclaredModelLower":True,
           "actualRuntime":"UNKNOWN","newActualRows":0}
    return {"status":ports.port("STATUS",s,value),
            "gaps":ports.port("GAPS",s,sorted(unknown)),
            "witness":ports.port("WITNESS",s,bad) if bad else ports.port("WITNESS",s,known=False)}

def lower_rule(old,cover,bridge):
    o,ar,br,t,target=admitted(old,cover,bridge);s=cover["scope"]
    need(t["kind"]=="LOWER_BAD_LIFT" and not t["covered"] and not t["residual"] and o["status"]=="UNSAT",
         "TRANSPORT_RULE_LOWER_PREMISE")
    eligible=[];seen=set()
    for e in t["lowerLifts"]:
        a,b=edge_rows(e,ar,br)
        need(a["label"]=="BAD" and same(a["roleProjection"],b["roleProjection"])
             and b["pointRef"] not in seen,"TRANSPORT_RULE_BAD_LIFT")
        seen.add(b["pointRef"]);eligible.append(witness(a,b,"COHERENT_NEW_CONDITIONAL_BAD_LIFT"))
    value={"status":"UNSAT" if eligible else "UNKNOWN","mode":"LOWER_BAD_LIFT","eligibleLiftCount":len(eligible),
           "otherMembersNotClassifiedByLift":len(target)-len(eligible),"actualRuntime":"UNKNOWN","newActualRows":0}
    return {"status":ports.port("STATUS",s,value),"gaps":ports.port("GAPS",s,[]),
            "witness":ports.port("WITNESS",s,eligible) if eligible else ports.port("WITNESS",s,known=False)}

def dag_plan(inputs,resolved=None):
    primitives={};rules=[]
    outputs=(("status","STATUS"),("gaps","GAPS"),("witness","WITNESS"))
    for i,(name,x) in enumerate(inputs.items()):
        base="g"+str(i);prims=base+"e";keys=["old","cover","bridge"]
        facts={k:x[k] for k in keys}
        if name!=G1:
            facts["resolved"]=resolved if name==BOTH and resolved is not None else ports.port("ROW",x["cover"]["scope"],known=False)
            keys.append("resolved")
        primitives[prims]=dag.primitive(facts,{"oldScopeRef":digest(x["old"]["scope"]),
              "newScopeRef":digest(x["cover"]["scope"]),"transportRef":digest(x["bridge"]),
              "goalRef":digest(x["q"]),"currentProofInputsRef":digest(facts)})
        rules.append(dag.Rule(base,tuple((prims,k,facts[k]["kind"]) for k in keys),outputs,
                       lower_rule if name==G1 else upper_rule,context={"localRule":"fixed-semantic-version-transport/1",
                         "goal":name,"oldScope":x["old"]["scope"],"newScope":x["cover"]["scope"]}))
    return primitives,rules

def rule_outputs(x,inputs):
    return {name:x.records["g"+str(i)]["ports"] for i,name in enumerate(inputs)}

def rejected(fn,why):
    try:fn()
    except ValueError as e:
        need(str(e)==why,"TRANSPORT_NEGATIVE_REASON:"+str(e));return True
    raise ValueError("TRANSPORT_NEGATIVE_ACCEPTED:"+why)

def controls(inputs,ledger,p,bs,fixtures):
    x=inputs[BOTH];o,c,t=[x[k] for k in ("old","cover","bridge")];unknown=ports.port("ROW",c["scope"],known=False)
    y=deepcopy(t);y["value"]["covered"].append(y["value"]["residual"].pop())
    out={"samePostCannotTransportChangedReturn":rejected(lambda:upper_rule(o,c,y,unknown),"TRANSPORT_RULE_GOOD_PROJECTION")}
    y=deepcopy(t);y["value"]["residual"].pop()
    out["omittedResidualNotCovered"]=rejected(lambda:upper_rule(o,c,y,unknown),"TRANSPORT_RULE_UNCOVERED_MEMBER")
    y=deepcopy(t);y["value"]["covered"][0]["inputTemplateRef"]=y["value"]["covered"][1]["inputTemplateRef"]
    out["wrongInputTemplate"]=rejected(lambda:upper_rule(o,c,y,unknown),"TRANSPORT_RULE_EDGE_IDENTITY")
    y=deepcopy(t);y["scope"]["oldScopeRef"],y["scope"]["newScopeRef"]=y["scope"]["newScopeRef"],y["scope"]["oldScopeRef"]
    out["wrongTransportDirection"]=rejected(lambda:upper_rule(o,c,y,unknown),"TRANSPORT_RULE_SCOPE")
    y=deepcopy(t);y["value"]["covered"][0]["newPointRef"]=next(k for k,v in c["value"]["roster"].items() if v["phase"]=="OUTSIDE_ENTERED_DOMAIN")
    out["unofferedNotCompletion"]=rejected(lambda:upper_rule(o,c,y,unknown),"TRANSPORT_RULE_EDGE_IDENTITY")
    y=deepcopy(t);y["scope"]["clock"]="ACTUAL_RUNTIME"
    out["actualClockNotTransport"]=rejected(lambda:upper_rule(o,c,y,unknown),"TRANSPORT_RULE_SCOPE")
    l=inputs[G1];y=deepcopy(l["bridge"]);e=y["value"]["lowerLifts"][0];e["newRelationRef"]=e["oldRelationRef"]
    out["oldWitnessNotNewWitness"]=rejected(lambda:lower_rule(l["old"],l["cover"],y),"TRANSPORT_RULE_EDGE_IDENTITY")
    # A proof about ordered occurrence cannot be based on equal final/return values.
    v=next(z for z in ledger if z["offer"] and not z["frame"]["roleOrderEqual"] and
           z["rows"]["baseline"]["outcome"]==z["rows"]["variant"]["outcome"])
    def require_order(z):need(z["frame"]["roleOrderEqual"],"TRANSPORT_ORDERED_ROLE_TRACE_CHANGED")
    out["sameReturnNotOrderedTrace"]=rejected(lambda:require_order(v),"TRANSPORT_ORDERED_ROLE_TRACE_CHANGED")
    y=deepcopy(bs);y["variant"]["withdrawnSites"]=["unqualified-clear"]
    out["withdrawnViewNotNewVersion"]=rejected(lambda:admit_versions(p,y,fixtures),"TRANSPORT_FULL_VERSION_ONLY")
    q=deepcopy(x["q"]);q["goal"]=native.CONTINUE;q["additionalCollects"]=2
    out["repeatNotPairTarget"]=rejected(lambda:require_goal(q),"TRANSPORT_ONLY_FIXED_ADMITTED_TARGET")
    return out

# ---------------- Cold readout and frozen oracle adjudication, after transport ----------------

def check_prior_results(prior,prior_and,bs,inputs,cold):
    need(seal_ok(prior) and seal_ok(prior_and) and prior["statementSeal"]==bs["baseline"]["statementProofSeal"]
         and prior_and["checked"] and prior_and["expressions"]["syntheticWave"]["full"]==inputs[BOTH]["q"]["forbidden"],
         "TRANSPORT_PRIOR_GOAL_AUTHORITY")
    for v in VERSIONS:
        b=bs[v];old=v=="baseline";previous=next(z for z in prior["results"] if z["view"]==v)
        need(previous["basisRef"]==b["seal"],"TRANSPORT_PRIOR_BASIS")
        for name in (G1,G2):
            a=inputs[name]["oldResult"] if old else cold[name]
            prior_entry=next(z for z in previous["requirements"] if z["id"]==name)
            need(prior_entry["requirementRef"]==digest(inputs[name]["q"]) and same(a,prior_entry["result"]),
                 "TRANSPORT_PRIOR_RESULT_MATCH")
        a=inputs[BOTH]["oldResult"] if old else cold[BOTH]
        old_and=next(z for z in prior_and["views"] if z["language"]=="syntheticWave" and z["basisRef"]==b["seal"])
        need(a["primaryStatus"]==old_and["primaryStatus"] and a["counts"]==old_and["summary"]["combinedCounts"],
             "TRANSPORT_PRIOR_ORDERED_CONJUNCTION_MATCH")

def oracle_check(oracle,ledger,inputs,cold,initial,final):
    exp=unique_map(oracle["rows"],lambda x:x["inputTemplateRefCalibrationOnly"],"TRANSPORT_ORACLE_DUPLICATE")
    need(len(exp)==len(ledger)==504,"TRANSPORT_ORACLE_ROSTER")
    names={G2:"g2Local",BOTH:"rejectFalseWithClear",G1:"g1AllPositive"}
    oldlabels={g:classify_native(x["oldResult"]) for g,x in inputs.items()}
    newlabels={g:classify_native(x) for g,x in cold.items()}
    got={g:{"covered":{i["newPointRef"] for i in x["bridge"]["value"]["covered"]},
            "residual":{i["newPointRef"] for i in x["bridge"]["value"]["residual"]},
            "lift":{i["newPointRef"] for i in x["bridge"]["value"]["lowerLifts"]}} for g,x in inputs.items()}
    changes=Counter()
    for x in ledger:
        e=exp.pop(x["inputTemplateRef"]);a,b=[x["rows"][v] for v in VERSIONS]
        need(e["inputStateRefCalibrationOnly"]==x["inputStateRef"] and e["oldStateIndex"]==x["stateIndex"]
             and e["slot"]==x["slot"] and same(e["before"],x["before"]) and e["offer"]==x["offer"]
             and e["sourceSpecificRefs"]["baselineSyntheticPointRef"]==a["pointRef"] and
             e["sourceSpecificRefs"]["variantSyntheticPointRef"]==b["pointRef"],"TRANSPORT_ORACLE_IDENTITY")
        for v,z,ret in (("baseline",a,e["oldReturn"]),("variant",b,e["newReturn"])):
            need(z["status"]==e["phase"] and z["methodClock"]==e["completionClock"]
                 and digest({"syntheticScopeRef":z["scopeRef"],"state":e["before"]})==z["beforeStateRef"],
                 "TRANSPORT_ORACLE_CLOCK_PHASE")
            if x["offer"]:
                need(z["outcome"]["value"] is ret and z["clearExpressionCount"]==e["clear"]
                     and e["sourceSpecificRefs"][v+"SyntheticRelationRef"]==z["relationRef"]
                     and z["middleStateRef"]==digest({"syntheticScopeRef":z["scopeRef"],"state":e["middle"]})
                     and z["finalStateRef"]==digest({"syntheticScopeRef":z["scopeRef"],"state":e["final"]}),
                     "TRANSPORT_ORACLE_FULL_CONDITIONAL_VALUE")
            else:need(z["outcome"] is None and z["middleStateRef"] is None and z["finalStateRef"] is None,
                      "TRANSPORT_ORACLE_UNOFFERED")
        if x["offer"]:
            changes["postValueProjectionSame"]+=1
            changes["returnValueProjectionSame" if a["outcome"]["value"]==b["outcome"]["value"] else "returnValueProjectionChanged"]+=1
            need(x["frame"]["roleOrderEqual"]==e["primitiveRoleOrderSame"],"TRANSPORT_ORACLE_ROLE_ORDER")
            if not x["frame"]["roleOrderEqual"]:
                changes["primitiveRoleOrderChanged"]+=1
                if a["outcome"]["value"]==b["outcome"]["value"]:changes["sameReturnStillReordered"]+=1
        for g,name in names.items():
            q=e["expected"][name];pid=b["pointRef"]
            need(q["old"]==oldlabels[g][a["pointRef"]]["label"] and q["new"]==newlabels[g][pid]["label"],
                 "TRANSPORT_ORACLE_INDEPENDENT_GOAL")
            if g==G1:need((pid in got[g]["lift"])==q["oldBadLiftEligible"],"TRANSPORT_ORACLE_LOWER_ELIGIBILITY")
            else:
                need((pid in got[g]["covered"])==(q["upper"]=="COVERED") and
                     (pid in got[g]["residual"])==(q["upper"]=="RESIDUAL"),"TRANSPORT_ORACLE_UPPER_RESIDUAL")
    need(not exp and all(oracle["summary"][k]==n for k,n in changes.items()),"TRANSPORT_ORACLE_SUMMARY")
    need(initial[G2]["status"]["value"]["status"]=="SAT" and initial[BOTH]["status"]["value"]["status"]=="UNKNOWN"
         and initial[BOTH]["status"]["value"]["transportedPass"]==280
         and initial[BOTH]["status"]["value"]["unresolvedTransportResidual"]==72
         and initial[BOTH]["witness"]["status"]=="UNKNOWN"
         and final[BOTH]["status"]["value"]["status"]=="UNSAT"
         and final[BOTH]["status"]["value"]["newResidualBad"]==72
         and initial[G1]["status"]["value"]["status"]=="UNSAT"
         and initial[G1]["status"]["value"]["eligibleLiftCount"]==192
         and initial[G2]["status"]["value"]["transportedPass"]==88,"TRANSPORT_ORACLE_DERIVED_DECISIONS")
    for g,name in names.items():
        for v,r in (("old",inputs[g]["oldResult"]),("new",cold[g])):
            want=oracle["summary"][name][v];need({"status":r["primaryStatus"],**r["counts"]}==want,
                                               "TRANSPORT_ORACLE_NATIVE_AGGREGATE")
    return dict(changes)

def main():
    pins=read_pins()
    request=parse(fixed(ARCH+"GOALS.json",GOALS_SHA));scope=parse(fixed(ARCH+"SCOPE.json",SCOPE_SHA))
    need(request["semanticVersions"]==list(VERSIONS) and not request["evidenceWithdrawal"] and
         request["authority"]==wave.AUTH and {x["id"] for x in request["requirements"]}=={G1,G2,BOTH},
         "TRANSPORT_FIXED_GOALS")
    p,parent,bridge,owner_pins=wave.replay()  # exactly one existing pure mathematical replay, no source/Clang/app
    need(all(pins[k]==v for k,v in owner_pins.items()),"TRANSPORT_PROVIDER_PIN_BINDING")
    bs={v:wave.basis(v,p,parent,bridge) for v in VERSIONS};fixtures=document(FIXTURES,pins)
    need(p["seal"]==scope["stage82"]["seal"] and all(same(select_keys(p["derived"][v],ID_FIELDS),
              select_keys(scope["stage82"]["versions"][v],ID_FIELDS)) for v in VERSIONS),"TRANSPORT_FROZEN_VERSION_IDENTITIES")
    frame=admit_versions(p,bs,fixtures)
    clang=archived_clang(p,pins,scope)
    ledger=aligned_roster(p,parent,bs,frame)
    alignment=digest({"frame":frame,"ledger":[{"inputTemplateRef":x["inputTemplateRef"],
                     "old":x["rows"]["baseline"]["pointRef"],"new":x["rows"]["variant"]["pointRef"]} for x in ledger]})
    # Independent boundary spy over the existing group owner, not a substitute
    # evaluator. Source qualification already computed roles on both sides; only
    # native target-predicate calls on the new basis are disallowed at this stage.
    memberships={v:{z["pointRef"] for c in bs[v]["members"] for z in c["points"]} for v in VERSIONS}
    pre_monitor={v:{"whereArgumentClasses":0,"forbiddenArgumentClasses":0} for v in VERSIONS}
    original_group=wave.group
    def guarded_group(rows,expr,phase):
        ids={z["pointRef"] for c in rows for z in c["points"]}
        owners=[v for v in VERSIONS if ids and ids<=memberships[v]]
        need(len(owners)==1 and phase in ("where","forbidden"),"TRANSPORT_MONITOR_OWNER")
        v=owners[0]
        need(v!="variant" or phase!="forbidden","TRANSPORT_NEW_TARGET_MONITOR_TOO_EARLY")
        ans,audit=original_group(rows,expr,phase)
        pre_monitor[v][phase+"ArgumentClasses"]+=len(audit["argumentClasses"])
        return ans,audit
    with patch.object(wave,"group",guarded_group):
        inputs={g["id"]:goal_inputs(g,bs,ledger,fixtures,alignment) for g in request["requirements"]}
    need(wave.group is original_group and pre_monitor["variant"]["forbiddenArgumentClasses"]==0,
         "TRANSPORT_NATIVE_MONITOR_PHASE_RESTORE")
    # First issue on the new semantic proof scope, not reusing old scope DAG rulebook.
    ep={"newScopeRef":bs["variant"]["scopeRef"],"evidenceView":"TRANSPORT_ONLY","actualRuntime":"UNKNOWN"}
    prim,rules=dag_plan(inputs);old=dag.issue(ep,prim,rules);initial=rule_outputs(old,inputs)
    need(initial[BOTH]["status"]["value"]["status"]=="UNKNOWN" and initial[BOTH]["witness"]["status"]=="UNKNOWN",
         "TRANSPORT_RESIDUAL_NOT_PREMATURE_BAD")
    # Source rows were already independently qualified. Only residual goal proof is selected here.
    res=residual_evidence(inputs[BOTH],bs["variant"])
    p2,r2=dag_plan(inputs,res);ep2={**ep,"evidenceView":"RESIDUAL_GOAL_PROOF_ADMITTED"}
    cur=dag.issue(ep2,p2,r2,old);final=rule_outputs(cur,inputs)
    cold_dag=dag.issue(ep2,p2,r2)
    need(cur.records==cold_dag.records and dag.check(ep2,p2,r2,cur.receipt,old).records==cur.records
         and len(cur.receipt["work"]["reused"])==2 and len(cur.receipt["work"]["rebuilt"])==1
         and all(old.records["g"+str(i)]["ref"]!=cur.records["g"+str(i)]["ref"] for i in range(len(inputs))),
         "TRANSPORT_FRESH_RECEIPT_REBIND")
    controls_report=controls(inputs,ledger,p,bs,fixtures)
    # Independent full new goal assessment only now, not input to transport or residual proof.
    cold={g:wave.assessment(x["q"],bs["variant"]) for g,x in inputs.items()}
    prior=document(OLD_GOALS,pins);pc=document(OLD_CHECK,pins);prior_and=document(OLD_AND,pins)
    need(pc["checked"] and pc["seal"]==prior["seal"]==scope["stage84"]["seal"] and
         prior_and["seal"]==scope["stage89"]["seal"],"TRANSPORT_PRIOR_GOAL_CHECK")
    check_prior_results(prior,prior_and,bs,inputs,cold)
    oracle=parse(fixed(ARCH+"ORACLE.json",ORACLE_SHA))
    changes=oracle_check(oracle,ledger,inputs,cold,initial,final)
    need(read_pins()==pins and all(controls_report.values()),"TRANSPORT_TOOL_OR_CONTROL_DRIFT")
    result={"format":"sbs.synthetic-semantic-version-transport-check/1","checked":True,"oracleMatched":True,
            "actualRuntime":"UNKNOWN","newActualRows":0,"actualRminus":[],"actualRplus":"OPEN",
            "newSourceQualificationIssued":False,"currentSourceVerifierInvocations":0,"compilerInvocations":0,
            "nativeApplicationInvocations":0,"existingMathematicalReplayInvocations":1,
            "scope":scope,"frame":frame,"clangTermOnlyCorroboration":clang,"alignmentRef":alignment,
            "independentRosterCounts":{"all":504,"complete":352,"unofferedOpen":152},"roleDelta":changes,
            "transportOnly":initial,"afterResidual":final,"transportOnlyIsEvidenceRestrictedPreview":True,
            "sourceRowsQualifiedBeforeResidualGoalReadout":True,"transportDAG":old.receipt,"currentDAG":cur.receipt,
            "coldDAGMatched":True,"coldNativeResults":{g:{"status":v["primaryStatus"],"counts":v["counts"],
                "syntheticBadPointRefs":v["syntheticBadPointRefs"]} for g,v in cold.items()},
            "residualTargetMembers":len(res["value"]["entries"]),
            "residualNativeArgumentClasses":len(res["value"]["nativeMonitorAudit"]["argumentClasses"]),
            "preResidualNativeMonitorArgumentClassesByVersionAndPhase":pre_monitor,
            "transportNewGoalMonitorCallsBeforeResidual":pre_monitor["variant"]["forbiddenArgumentClasses"],
            "qualificationWork":{"basisReplayInvocations":1,"independentBasisVersions":2,
                                 "fullDeclaredInputPointsPerVersion":504},"controls":controls_report}
    out={**result,"seal":digest(result)}
    encoded=canonical(out)
    need(len(encoded.encode())+1<=LIMIT,"TRANSPORT_OUTPUT_BOUND")
    print(encoded)

if __name__=="__main__":main()
