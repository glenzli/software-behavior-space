"""Issue and check a supplied capability boundary, not its discovery."""
from ..feedback.runtime import digest, files
from ..obligation.machine import need
from . import admission, cover, storybook

PROPOSED = [7,11,19,27,29,30]
COSTS = dict.fromkeys(storybook.NAMES,1)
REPRICED = {**COSTS,"busy":3}


def tools():
    # Pin the checker plus the reused source-qualified native dependencies.
    from ..capabilities.certificate import tools as cap_tools
    from ..enforcement.certificate import tools as caller_tools
    from ..environment.certificate import _tools as env_tools
    return {**cap_tools(), **caller_tools(), "nativeEnvironment": env_tools("storybook"), **files(
        "scripts/capability_frontier.py", "src/capability_frontier/__init__.py",
        "src/capability_frontier/admission.py", "src/capability_frontier/certificate.py",
        "src/capability_frontier/cover.py", "src/capability_frontier/storybook.py",
        "src/feedback/runtime.py", "src/obligation/machine.py")}


def admitted():
    s,c,cap,oracle=admission.load()
    boundary,scope=storybook.bind(s,c)
    # Compiler experiment is comparative evidence, not a truth table used by
    # the structural checker. Its complete finite enumeration is not rerun.
    need(oracle["format"]=="sbs.manual-capability-experiment/1"
         and oracle["scope"]["liveRuntime"]=="UNKNOWN" and oracle["scope"]["capabilities"]==scope["names"]
         and oracle["scope"]["slots"]==scope["slots"], "FRONTIER_ORACLE_SCOPE")
    return boundary,scope,oracle


def classify(boundary, points):
    need(type(points) is list and len(points)<=32 and all(type(r) is dict for r in points), "FRONTIER_POINTS")
    masks=[r.get("mask") for r in points]
    need(all(type(m) is int and 0<=m<=31 for m in masks) and masks==sorted(set(masks)), "FRONTIER_POINTS_ORDER")
    positive,negative,pending=[],[],[]
    for row in points:
        status=storybook.verify(boundary,row)
        (positive if status=="SAT" else negative if status=="UNSAT" else pending).append(row["mask"])
    return positive,negative,pending


def derive(scope, pos, neg, pending, tree, costs):
    stats=cover.verify(scope["names"],pos,neg,tree,costs)
    return {"minimalSAT":pos,"maximalUNSAT":neg,"checkedUnknown":pending,
            "coverage":stats,"necessityHyperedges":cover.necessity(scope["names"],neg),
            "repricedWithoutBehaviorQueries":cover.verify(scope["names"],pos,neg,tree,REPRICED)["cost"]}


def issue(costs=COSTS, proposed=PROPOSED):
    pins=tools()
    boundary,scope,oracle=admitted()
    points=[storybook.query(boundary,p) for p in proposed]
    positive,negative,pending=classify(boundary,points)
    tree=cover.build(scope["names"],positive,negative)
    stats=derive(scope,positive,negative,pending,tree,costs)
    need(tools()==pins,"FRONTIER_PROGRAM_DRIFT")
    body={"format":"sbs.capability-frontier/1","inputs":admission.PINS,"tools":pins,
          "scope":scope,"costs":costs,"points":points,"tree":tree,"result":stats,
          "liveRuntime":"UNKNOWN"}
    return {**body,"seal":digest(body)}


def check(candidate, costs=COSTS):
    pins=tools()
    boundary,scope,oracle=admitted()
    need(type(candidate) is dict and set(candidate)=={"format","inputs","tools","scope","costs","points","tree","result","liveRuntime","seal"}
         and candidate["format"]=="sbs.capability-frontier/1", "FRONTIER_FORMAT")
    need(candidate["scope"]==scope and candidate["inputs"]==admission.PINS and candidate["tools"]==pins
         and candidate["costs"]==costs and candidate["liveRuntime"]=="UNKNOWN", "FRONTIER_SCOPE_DRIFT")
    need(candidate["seal"]==digest({k:v for k,v in candidate.items() if k!="seal"}),"FRONTIER_SEAL")
    pos,neg,pending=classify(boundary,candidate["points"])
    verified=derive(scope,pos,neg,pending,candidate["tree"],costs)
    need(verified==candidate["result"] and tools()==pins,"FRONTIER_RESULT_DIFFERS")
    return {"checked":True,"seal":candidate["seal"],"liveRuntime":"UNKNOWN",
            "scopeRef":digest(scope),"nativeBoundaryChecks":len(candidate["points"]),**verified}
