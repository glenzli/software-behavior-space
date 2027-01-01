"""Two fixed Python prior cross-checked cut records; no source execution."""
from hashlib import sha256
from pathlib import Path
import json
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT))
BASE = "experiments/observation-certificates/async-frame/"
ARCHIVE = "experiments/python-retained-cut/archive/"
LIMIT = 524288
AUTH = "TWO_FIXED_PRIOR_NATIVE_CROSS_CHECKED_MODEL_CUT_RECORDS_ONLY"
CLOCK = "AFTER_FIRST_AWAIT_CANDIDATE_MANIFESTS_CUT"
TARGET = "EXACT_TWO_RETAINED_CANDIDATE_MANIFESTS_CUTS"
RESULTS_SHA = "1db61c28a041496a6fbf033b30d60852f941c200df7a6dc2e9231c1c58881733"
SOURCE_KEY = "c6e23574a350405c64283cb90d52f511c7e3b603ba2c9d37a45a80ea3d710813"
BOUNDARY = "e1bde6c2c481cdd1bab6ad5bbc4796d11658313d15cb15091e299419cc69d61b"
SCOPE_SHA = "eef725b4d269db6ebec04d6cc4ca610bf8f0240485205576452f640ff642c6c9"
GOALS_SHA = "a1b24bb2c67ed6f5ec7e05186dcf522829ed245ec080ba9a8a9bbf844ebaccd8"
ORACLE_SHA = "0e624a46096aa9dd9815a2c24ed3a5fdb05dc56d6b757b0e43dd741a640a678c"
PRIOR = {
    "experiments/observation-certificates/async-frame/MANIFEST.sha256": "a6d03f059f458afb70f1b1ff4a8e08afc3270447acacde38593ae310c4469b92",
    "experiments/observation-certificates/async-frame/caller.py": "47926fa2ec8fc14cc4120dfeb2c765e2d55f5ff6b844ab14741016b8950fc64b",
    "experiments/observation-certificates/async-frame/run.py": "edda9b0b9cf5e65f4598b7d7cede0b68c250939deb50ce22c2281a8f55144f32",
    "experiments/observation-certificates/async-frame/pins.json": "2bfc73ded0ed3fc32e710e07dab7b6d32ed56bdc3a2456bb238bb9533fa991db",
    "experiments/observation-certificates/async-frame/REPORT.md": "9ea5d5a734cbcca323b39337c71cd3d55189a01ab89039b80afe4bdbe721efee",
    "experiments/observation-certificates/async-frame/results.json": "1db61c28a041496a6fbf033b30d60852f941c200df7a6dc2e9231c1c58881733",
    "experiments/observation-certificates/async-frame/replay.json": "1db61c28a041496a6fbf033b30d60852f941c200df7a6dc2e9231c1c58881733",
    "experiments/observation-certificates/python-lifecycle/frontend.py": "12fb34f52a788ae0e90035d2a4fea23db593ce66c0995fad94ff773817a34f61",
    "experiments/observation-certificates/python-lifecycle/case.py": "4f451f71463f7cc5cf460a53ecbac0cc0d75adbb3d300919d0e8b8ce10b0b993",
    "experiments/observation-certificates/incremental-source/evidence.py": "905149221e47faada9a11eda81bd7f228f7f27b8a7dae5f31cd9607605962873",
    "src/feedback/monitor.py": "ac763722f4f174e20f053c9e573d0e6dbc7b97c082aef0e62c1df82bfabc1ff4",
    "src/feedback/runtime.py": "6ebf85f70c3b16df2cd40b2a7059ba7c05a412b85ea19e7a4a03efc00a9a4d27",
    "src/feedback/__init__.py": "059215aa1c61d232425e9ccd4b34b5640a523320d45d04cccf49a6d67b1db5f1",
}
SOURCE_PINS = {
    "engine":"7accaf9e2f14b8167b6b52cfa5903172f96b8572e4af9ad59558d5f1c113fbb6",
    "models":"f431f6529c2124807f4451d204f2a61cbb71cfb91dd29a0760fce29ecf8c904b",
    "storage":"a06c193994de4130451720ae7512eb5dca9b3ae94d3f659a07580f6a2279d1a8",
    "prior_frontend":PRIOR["experiments/observation-certificates/python-lifecycle/frontend.py"],
    "prior_case":PRIOR["experiments/observation-certificates/python-lifecycle/case.py"],
    "evidence":PRIOR["experiments/observation-certificates/incremental-source/evidence.py"],
}
POINT = {"initialFixture":"initial_index","userInput":"synthetic","operation":"PagedContextEngine.process_query"}
SELECTION = ["B","I"]
MEMBERS = [{"probeIndex":2,"label":"clear_old_alias","environmentWord":["clear"]},
           {"probeIndex":5,"label":"irrelevant_write","environmentWord":["irrelevant"]}]
READS = {("before","offered"), ("afterPrefix","returned"),
         ("afterPrefix","requestAfter"), ("afterPrefix","liveProjection")}


def need(ok, reason):
    if not ok:
        raise ValueError(reason)


def raw(relative, bound=LIMIT):
    p = ROOT / relative
    need(p.is_relative_to(ROOT) and not any(q.is_symlink() for q in (p, *p.parents)
         if q.is_relative_to(ROOT)) and p.is_file() and 0 < p.stat().st_size <= bound,
         "RETAINED_CUT_FIXED_PATH")
    with p.open("rb") as h:
        b = h.read(bound+1)
    need(0 < len(b) <= bound, "RETAINED_CUT_FIXED_SIZE")
    return b


def fixed(relative, key):
    b = raw(relative)
    need(sha256(b).hexdigest() == key, "RETAINED_CUT_FIXED_HASH")
    return b


def decode(b):
    def unique(items):
        d = {}
        for k,v in items:
            need(k not in d, "RETAINED_CUT_DUPLICATE_JSON_KEY")
            d[k]=v
        return d
    def reject(_):
        raise ValueError("RETAINED_CUT_NONINTEGER_JSON")
    return json.loads(b.decode("utf-8"), object_pairs_hook=unique,
                      parse_float=reject, parse_constant=reject)


def pins():
    result = {k:sha256(fixed(k,h)).hexdigest() for k,h in PRIOR.items()}
    name = "experiments/python-retained-cut/check.py"
    result[name] = sha256(raw(name)).hexdigest()
    return result


# Only load the already pinned pure existing monitor. Never import old source
# caller.py/run.py/frontend.py or any actual application module.
pins()
from src.feedback.monitor import canonical, validate, evaluate, validate_json


def digest(value):
    return sha256(canonical(value).encode()).hexdigest()


def same(a,b):
    return canonical(a)==canonical(b)


def check_scope(s):
    exact = {"format":"sbs.archived-python-retained-cut-scope/1","authority":AUTH,
        "oldResultsSHA":RESULTS_SHA,"oldManifestSHA":PRIOR[BASE+"MANIFEST.sha256"],
        "oldSourceCallerActualKey":SOURCE_KEY,"oldModelEnvironmentBoundary":BOUNDARY,
        "oldMode":"actual","publicPoint":POINT,"conditionedRouterResponse":SELECTION,
        "responseMembers":MEMBERS,"clockKind":CLOCK,
        "assumptions":{"ordinaryRecordsAndStableIds":True,"oneControlledSuspension":True,
                        "separatelyResetWorlds":True,"onlyDeclaredTwoResponseWords":True},
        "allBroaderSourceCoverage":"NOT_REESTABLISHED",
        "rawRouterOutputAndEnvironmentNotPublicSelectableActions":True,
        "rawNativePointerIdentityLogged":False,
        "wholeInvocationCompletionClock":None,"actualRuntime":"UNKNOWN"}
    need(same(s,exact),"RETAINED_CUT_SCOPE")
    return digest(s)


def source_basis(old, declared_pins):
    """Check the old archive's source/shape/role statements, not raw source anew."""
    need(same(declared_pins,SOURCE_PINS) and same(old["source_pins"],SOURCE_PINS)
         and same(old["model_environment_boundary"]["source_dependency_pins"],SOURCE_PINS),
         "RETAINED_CUT_OLD_SOURCE_PINS")
    boundary=old["model_environment_boundary"]
    need(boundary["boundary_sha256"]==BOUNDARY and boundary["name"]=="heap_snapshot_replay"
         and same(boundary["typed_scope"],old["scope"])
         and old["scope"]["one_suspend"] is True and old["scope"]["ordinary_records"] is True
         and old["scope"]["words_max"]==2
         and all(w["environmentWord"][0] in old["scope"]["event_alphabet"] for w in MEMBERS),
         "RETAINED_CUT_OLD_BOUNDARY")
    caller=old["source_caller"]["actual"]
    anchors=caller["anchors"]
    need(caller["source_key"]==SOURCE_KEY and caller["pre"]==["pool","manifest_list","offer_index","offer_page"]
         and caller["post"]==["normalize","select","observe"]
         and [a["op"] for a in anchors]==caller["pre"]+["suspend"]+caller["post"]
         and [a["lines"] for a in anchors]==[[19,19],[21,21],[22,23],[24,25],[31,31],[32,32],[36,37],[38,38]]
         and caller["external"]["call"]=="self.router.broad_recall"
         and caller["external"]["argument"]=="cluster_manifests"
         and caller["external"]["result"]=="raw_ids"
         and anchors[-2]["loads"]==["ips_all","p","p_all","selected_ids"]
         and anchors[-1]["loads"]==["candidate_pages","p"],"RETAINED_CUT_CALLER_ANCHORS")
    store=old["store_read_write_aliases"]
    pool=store["get_search_pool"]; clear=store["clear"]
    need(["tuple_component",0,"List[IndexPage]","self.index_pages"] in pool["aliases"]
         and ["tuple_component",1,"List[Page]","fresh_list"] in pool["aliases"]
         and ["fresh_list_elements","self.pages[*]"] in pool["aliases"] and pool["writes"]==[]
         and clear["reads"]==[] and clear["aliases"]==[]
         and clear["writes"]==[["owner_rebind","PageStore",x,"self"] for x in
                                ("index_pages","keyword_index","pages","pages_by_id","theme_index")],
         "RETAINED_CUT_ALIAS_CONTRACT")
    fields=old["manifest_fields"]
    need(fields["IndexPage"]["fields"]["source_page_ids"]["shared_list_alias"]==["page_ids"]
         and all("content" not in f["reads"]
                 for obj in ("IndexPage","Page") for f in fields[obj]["fields"].values()),
         "RETAINED_CUT_MANIFEST_READ_SUPPORT")
    # Preserve exact historical aggregate evidence as lineage, not a reconstructed
    # full member roster. Only the two raw targeted probe records are consumed.
    need(old["requests_per_mode"]==2176 and old["native_comparisons"]==8704
         and old["admitted_environment_words"]==68
         and len(old["probes"])==7,"RETAINED_CUT_OLD_HISTORICAL_AGGREGATE")
    return {"authority":"ARCHIVED_OLD_CONDITIONAL_AST_HEAP_CONTRACT_LINEAGE_ONLY",
            "sourcePins":dict(declared_pins),"callerSourceKey":SOURCE_KEY,
            "environmentBoundaryRef":BOUNDARY,"exactCallerAnchorRef":digest(anchors),
            "exactAliasContractRef":digest({"get_search_pool":pool,"clear":clear}),
            "exactManifestObserverRef":digest(fields),
            "sourceRoleStatements":{"indexPool":"retained original index list referent",
                "freePages":"fresh list of retained Page records","clear":"owner roots rebound",
                "irrelevantContent":"outside the declared manifest observer reads",
                "post":"select and rebuild through retained ips_all/p_all"},
            "actualSourceBytesRechecked":False,"oldQualifierInvoked":False,
            "historicalValidation":{"priorModelNativeComparisons":old["native_comparisons"],
                "priorRequestsPerMode":old["requests_per_mode"],
                "priorAdmittedEnvironmentWords":old["admitted_environment_words"],
                "priorFullTableDigestOnly":old["per_mode_table_sha256"]["actual"],
                "fullMemberRosterReconstructed":False,"priorRawNativePointerTracesAvailable":False}}


def manifest_array(v):
    need(type(v) is list and len(v)<=8, "RETAINED_CUT_MANIFEST_ARRAY")
    ids=set()
    common={"id","semantic_keywords","summary","timestamp"}
    for m in v:
        need(type(m) is dict and common<=set(m) and all(type(m[k]) is str for k in common)
             and m["id"] not in ids, "RETAINED_CUT_MANIFEST_VALUE")
        ids.add(m["id"])
        if set(m)==common|{"source_page_ids"}:
            need(type(m["source_page_ids"]) is list and all(type(x) is str for x in m["source_page_ids"]),
                 "RETAINED_CUT_INDEX_MANIFEST")
        else:
            need(set(m)==common|{"is_pivot","parent_index_id"}
                 and type(m["is_pivot"]) is bool
                 and (m["parent_index_id"] is None or type(m["parent_index_id"]) is str),
                 "RETAINED_CUT_PAGE_MANIFEST")
        validate_json(m)


def model_roles(world, envword):
    """Symbolic role names licensed by old conditional source topology only."""
    def ref(name):
        return digest({"worldRef":world,"role":name,
                       "identityKind":"SYMBOLIC_SOURCE_CONDITIONAL_NOT_LOGGED_POINTER"})
    rebound=envword==["clear"]
    entry_index=ref("entryOwnerIndexList")
    entry_pages=ref("entryOwnerPagesList")
    return {"identityKind":"SYMBOLIC_SOURCE_CONDITIONAL_NOT_LOGGED_POINTER",
            "entryOwnerIndexRootRef":entry_index,"retainedIndexPoolBeforeAwaitRef":entry_index,
            "retainedIndexPoolAtCutRef":entry_index,
            "ownerIndexRootAtCutRef":ref("reboundOwnerIndexList") if rebound else entry_index,
            "retainedFreePageListRef":ref("freshListOfRetainedPageRefs"),
            "ownerPagesRootAtEntryRef":entry_pages,
            "ownerPagesRootAtCutRef":ref("reboundOwnerPagesList") if rebound else entry_pages,
            "ownerRebindWithinDeclaredModel":rebound,"actualPointerIdentityLogged":False,
            "actualOwnerEpochEstablished":False}


def derive(scope, old, source_pins):
    scope_ref=check_scope(scope)
    basis=source_basis(old,source_pins)
    point=digest({"scopeRef":scope_ref,"publicPoint":POINT,"conditionedRouterResponse":SELECTION})
    members=[]
    for s in scope["responseMembers"]:
        i=s["probeIndex"]; probe=old["probes"][i]
        need(probe["label"]==s["label"] and
             probe["input"]==[POINT["initialFixture"],s["environmentWord"],SELECTION],
             "RETAINED_CUT_RAW_PROBE_BINDING")
        raw=probe["results"][scope["oldMode"]]
        need(type(raw) is dict and set(raw)=={"status","offered","request_after","returned","live_projection","obligations"}
             and raw["status"]=="VALUE", "RETAINED_CUT_KNOWN_PREFIX")
        for k in ("offered","request_after","returned","live_projection"):
            manifest_array(raw[k])
        # Whole offered equality fits this comparison only because the fixed
        # normalized router response contains exactly all offered identities.
        need(sorted(m["id"] for m in raw["offered"])==SELECTION
             and set(m["id"] for m in raw["live_projection"])<=set(SELECTION),
             "RETAINED_CUT_SELECTED_DOMAIN")
        record_ref=digest(probe)
        projection_ref=digest(raw)
        world=digest({"scopeRef":scope_ref,"pointRef":point,"oldResultsSHA":RESULTS_SHA,
                      "recordIndex":i,"recordRef":record_ref,"declaredEnvironmentWord":s["environmentWord"]})
        # Never read raw['obligations'] as a goal verdict. Its hash is only
        # covered in the historical record/projection binding.
        obs={"before":{"offered":raw["offered"]},
             "afterPrefix":{"requestAfter":raw["request_after"],"returned":raw["returned"],
                            "liveProjection":raw["live_projection"]},
             "outcome":{"kind":"VALUE_AT_INSTRUMENTED_CANDIDATE_CUT"}}
        body={"scopeRef":scope_ref,"pointRef":point,"worldRef":world,
              "recordIndex":i,"recordLabel":probe["label"],"recordRef":record_ref,
              "actualModeProjectionRef":projection_ref,"oldMode":"actual",
              "environmentWord":s["environmentWord"],"conditionedRouterResponse":SELECTION,
              "sourceRoleBindingRef":digest(basis),"modelRoles":model_roles(world,s["environmentWord"]),
              "observation":obs,"candidateCutValueKnown":True,"clockKind":CLOCK,
              "wholeInvocationCompletionClock":None,"actualNativePointerIdentityLogged":False,
              "actualCallerReachability":"UNKNOWN","actualRuntime":"UNKNOWN",
              "authority":AUTH}
        members.append({"memberRef":digest(body),**body})
    need(len(members)==2 and len({m["worldRef"] for m in members})==len({m["memberRef"] for m in members})==2,
         "RETAINED_CUT_MEMBER_COVERAGE")
    return {"format":"sbs.archived-python-retained-cut-relation/1","authority":AUTH,
            "scopeRef":scope_ref,"pointRef":point,"sourceBasis":basis,
            "members":members,"retainedArchiveMemberRefs":[m["memberRef"] for m in members],
            "responsesControllable":False,"broaderSourceCoverage":"NOT_REESTABLISHED",
            "actualRminus":[],"actualRplus":"OPEN","actualRuntime":"UNKNOWN",
            "wholeInvocationCompletionClock":None,"newActualRows":0,"mayPromoteLive":False}


def request(req):
    need(type(req) is dict and set(req)=={"format","target","clockKind","goals"}
         and req["format"]=="sbs.archived-python-retained-cut-goals/1"
         and req["target"]==TARGET and req["clockKind"]==CLOCK
         and type(req["goals"]) is list and 0<len(req["goals"])<=16,"RETAINED_CUT_REQUEST")
    ids=set()
    for q in req["goals"]:
        need(type(q) is dict and set(q)=={"id","forbidden"} and type(q["id"]) is str
             and q["id"].isascii() and q["id"].isalnum() and q["id"] not in ids,"RETAINED_CUT_GOAL_ID")
        ids.add(q["id"]); validate(q["forbidden"]); stack=[q["forbidden"]]; count=0
        while stack:
            e=stack.pop(); count+=1; need(count<=64,"RETAINED_CUT_MONITOR_BOUND")
            if e[0]=="read":
                need(tuple(e[1:]) in READS,"RETAINED_CUT_MONITOR_ROLE")
            elif e[0]!="lit":
                stack.extend(e[1:])


def assess(rel, req):
    request(req)
    report=[]
    for q in req["goals"]:
        classified=[]
        for m in rel["members"]:
            truth,why=evaluate(q["forbidden"],m["observation"])
            label="UNKNOWN_OBSERVATION" if truth is None else "BAD" if truth else "PASS"
            classified.append({"memberRef":m["memberRef"],"recordIndex":m["recordIndex"],
                               "worldRef":m["worldRef"],"label":label,"reason":why})
        witnesses=[m["memberRef"] for m in classified if m["label"]=="BAD"]
        comparison=("CONDITIONAL_CUT_COUNTEREXAMPLE" if witnesses else
                    "ALL_RETAINED_TWO_CUTS_PASS" if all(m["label"]=="PASS" for m in classified)
                    else "UNDETERMINED_FIXED_CUT_COMPARISON")
        report.append({"id":q["id"],"classified":classified,"fixedArchiveComparison":comparison,
                       "conditionalCutWitnessRefs":witnesses,
                       "broaderSourceUniversal":"UNKNOWN","actualCounterexample":False})
    return {"format":"sbs.archived-python-retained-cut-assessment/1","authority":AUTH,
            "relationRef":digest(rel),"requestRef":digest(req),"results":report,
            "broaderSourceCoverage":"NOT_REESTABLISHED","actualRuntime":"UNKNOWN",
            "actualRminus":[],"actualRplus":"OPEN","wholeInvocationCompletionClock":None,
            "newActualRows":0}


def load_model():
    start=pins()
    manifest=fixed(BASE+"MANIFEST.sha256",PRIOR[BASE+"MANIFEST.sha256"])
    old_manifest={BASE+f:h for h,f in (line.split() for line in manifest.decode().splitlines())}
    need(len(old_manifest)==6 and all(PRIOR[k]==v for k,v in old_manifest.items()),"RETAINED_CUT_OLD_MANIFEST")
    old=fixed(BASE+"results.json",RESULTS_SHA)
    need(old==fixed(BASE+"replay.json",RESULTS_SHA),"RETAINED_CUT_OLD_REPLAY_BYTES")
    declared=decode(fixed(BASE+"pins.json",PRIOR[BASE+"pins.json"]))
    scope=decode(fixed(ARCHIVE+"SCOPE.json",SCOPE_SHA)); goals=decode(fixed(ARCHIVE+"GOALS.json",GOALS_SHA))
    need(pins()==start,"RETAINED_CUT_PINS_DRIFT")
    return scope,decode(old),declared,goals


def issue():
    start=pins()
    scope,old,declared,goals=load_model()
    relation=derive(scope,old,declared); assessment=assess(relation,goals)
    # Only after derivation may the separate frozen oracle be read.
    payload={"format":"sbs.archived-python-retained-cut-proof/1","authority":AUTH,
             "scopeSHA":SCOPE_SHA,"goalsSHA":GOALS_SHA,"archivedToolPins":start,
             "relation":relation,"assessment":assessment,"actualRuntime":"UNKNOWN",
             "actualRminus":[],"actualRplus":"OPEN","wholeInvocationCompletionClock":None,
             "actualSourceQualifierInvocations":0,"nativeInvocations":0,
             "newActualRows":0,"mayPromoteLive":False}
    need(pins()==start,"RETAINED_CUT_PINS_DRIFT")
    fixed(ARCHIVE+"SCOPE.json",SCOPE_SHA);fixed(ARCHIVE+"GOALS.json",GOALS_SHA)
    return {**payload,"seal":digest(payload)}


def adjudicate(proof):
    o=decode(fixed(ARCHIVE+"ORACLE.json",ORACLE_SHA))
    r,a=proof["relation"],proof["assessment"]
    need(o["authority"]==r["authority"]==a["authority"]==AUTH
         and same(o["sourcePins"],r["sourceBasis"]["sourcePins"])
         and o["oldSourceCallerActualKey"]==r["sourceBasis"]["callerSourceKey"]
         and o["oldModelEnvironmentBoundary"]==r["sourceBasis"]["environmentBoundaryRef"]
         and r["broaderSourceCoverage"]=="NOT_REESTABLISHED"
         and r["actualRuntime"]==a["actualRuntime"]=="UNKNOWN"
         and r["wholeInvocationCompletionClock"] is None,"RETAINED_CUT_ORACLE_SCOPE")
    common=o["canonicalCommonManifest"]
    need(digest(common)==o["canonicalCommonManifestSHA"]
         and len(canonical(common).encode())==o["canonicalCommonManifestBytes"]
         and digest([])==o["canonicalEmptyManifestSHA"],"RETAINED_CUT_ORACLE_BYTES")
    for m,e in zip(r["members"],o["records"]):
        v=m["observation"]; before=v["before"]["offered"]; after=v["afterPrefix"]
        need(m["recordIndex"]==e["probeIndex"] and m["recordLabel"]==e["label"]
             and m["recordRef"]==e["recordRef"] and m["actualModeProjectionRef"]==e["actualModeProjectionRef"]
             and m["environmentWord"]==e["input"][1] and m["conditionedRouterResponse"]==e["input"][2]
             and same(before,common) and same(after["requestAfter"],common) and same(after["returned"],common)
             and digest(before)==e["offeredSHA"] and digest(after["requestAfter"])==e["requestAfterSHA"]
             and digest(after["returned"])==e["returnedSHA"] and digest(after["liveProjection"])==e["liveProjectionSHA"]
             and [z["id"] for z in after["returned"]]==e["retainedReturnedIds"]
             and [z["id"] for z in after["liveProjection"]]==e["liveOwnerIds"]
             and m["wholeInvocationCompletionClock"] is None and not m["actualNativePointerIdentityLogged"],
             "RETAINED_CUT_ORACLE_RAW_RECORD")
    goals=decode(fixed(ARCHIVE+"GOALS.json",GOALS_SHA))["goals"]
    need(len(a["results"])==len(o["goals"])==len(goals)==4,"RETAINED_CUT_ORACLE_GOALS")
    for q,g,e in zip(a["results"],goals,o["goals"]):
        need(q["id"]==g["id"]==e["id"] and same(g["forbidden"],e["forbidden"])
             and [x["label"] for x in q["classified"]]==e["labels"]
             and [x["memberRef"] for x in q["classified"]]==[m["memberRef"] for m in r["members"]]
             and q["fixedArchiveComparison"]==e["fixedArchiveComparison"]
             and q["broaderSourceUniversal"]=="UNKNOWN" and q["actualCounterexample"] is False,
             "RETAINED_CUT_ORACLE_GOAL_LABELS")
    need(len(r["members"])==2 and len({m["worldRef"] for m in r["members"]})==2
         and len({digest(m["observation"]["afterPrefix"]["returned"]) for m in r["members"]})==1,
         "RETAINED_CUT_ORACLE_IDENTITY")
    return {"checked":True,"oracleSHA":ORACLE_SHA,"archiveMemberCount":2,
            "goalMemberClassifications":8,"sameReturnedValueClasses":1,"jointEntryLiveLabelClasses":2,
            "broaderSourceCoverage":"NOT_REESTABLISHED","actualRuntime":"UNKNOWN",
            "actualRminus":[],"actualRplus":"OPEN","wholeInvocationCompletionClock":None,"newActualRows":0}


def verify(proof):
    need(type(proof) is dict and proof.get("seal")==digest({k:v for k,v in proof.items() if k!="seal"}),
         "RETAINED_CUT_PROOF_SEAL")
    expected=issue()
    need(same(proof,expected),"RETAINED_CUT_PROOF_REPLAY")
    return {"proofSeal":proof["seal"],**adjudicate(expected)}


if __name__=="__main__":
    need(__debug__,"RETAINED_CUT_OPTIMIZED_DISABLED")
    if sys.argv[1:]==["--issue"]:
        p=issue();adjudicate(p);print(canonical(p))
    elif sys.argv[1:]==["--check"]:
        print(canonical(verify(decode(raw(ARCHIVE+"PROOF.json")))))
    else:
        raise ValueError("RETAINED_CUT_FIXED_MODE")
