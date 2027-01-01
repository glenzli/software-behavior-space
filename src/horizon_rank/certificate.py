"""Admit the archived old Storybook driver cut. Never reuse the manual-caller clock."""
from pathlib import Path

from ..capabilities.certificate import _read
from ..environment import certificate as previous
from ..feedback.runtime import ROOT, digest, sha
from ..obligation.machine import need
from . import frontier

SOURCE = "experiments/environment/receipts/storybook-service.json"
PIN = "5c9f7f693331216ea1528faa1b98b9a7d995c3eab88e2263a6a91b1bb1e05be2"
FORMAT = "sbs.horizon-rank-proof/1"
LENGTH=2
OWNER=Path(__file__).resolve().parents[2]


def tools():
    names=("__init__","rank","frontier","certificate","reference")
    owned=["src/horizon_rank/"+x+".py" for x in names]+["scripts/horizon_rank.py"]
    native=("src/environment/coarse.py","src/environment/check.py","src/environment/policy.py",
            "src/enforcement/domain.py","src/capabilities/certificate.py","src/feedback/runtime.py",
            "src/obligation/machine.py","scripts/evaluate.py")
    return {"owner":{p:sha((OWNER/p).read_bytes()) for p in owned},
            "native":{p:sha((ROOT/p).read_bytes()) for p in native},
            "serviceTools":previous._tools("storybook")}


def admitted():
    path=ROOT/SOURCE
    need(path.stat().st_size<=8_388_608 and sha(path.read_bytes())==PIN,"HORIZON_STALE_SOURCE")
    # Existing offline admission reissues and validates fixed historical service
    # proof. No app, live capture, or new qualification. The manual boundary
    # of capability_frontier has different supports, mandatory actions and clock.
    service=_read("storybook-service")
    model=service["arena"]; obs=service["memoryless"]["count"]["observations"]
    need(service["origin"]["kind"]=="CONTROLLED_POINT_EVIDENCE" and service["liveRuntime"]=="UNKNOWN"
         and service["request"]["due"]==2 and model["H"]=="all" and service["memoryless"]["count"]["status"]=="UNSAT"
         and service["contract"]["steps"]=="A driver command including rejection or idle. No clock or fairness assumption."
         and len(model["rows"])==9 and len(model["actions"])==6
         and all(e["kind"]!="unknown" for row in model["rows"].values() for e in row.values()),"HORIZON_SOURCE_SCOPE")
    states=service["product"]["states"]
    need(obs=={s["id"]:str(len(s["values"]["live"])) for s in states}
         and model["required"]=={s["id"]:model["actions"] if not s["values"]["live"] else [] for s in states},
         "HORIZON_MANDATORY_OR_IDENTITY")
    scope={"format":"sbs.stationary-horizon-scope/1","authority":"ARCHIVED_CONTROLLED_POINT_EVIDENCE",
           "source":SOURCE,"sourceSHA":PIN,"sourceSeal":service["seal"],"sourceProgram":service["origin"]["source"]["sourceSHA"],
           "productRef":digest(service["product"]),"stateIdentityRef":digest(states),"arenaRef":digest(model),
           "observationRef":digest(obs),"mandatoryRef":digest(model["required"]),
           "clock":service["contract"]["steps"],
           "arrival":"check nonblocking and mandatory also at terminal depth",
           "command":"check nonblocking and mandatory only before each counted action",
           "phase":"C_h=2h; A_h=2h+1; local obstruction at 2d+1; terminal edge from d at 2d+2",
           "policy":"fixed stationary masks with uniform authority; all offered environment choices",
           "measure":"maximum admitted passing length-two words under one fixed policy; horizon >=2",
           "priorAllPrefixStatus":service["memoryless"]["count"]["status"],"liveRuntime":"UNKNOWN"}
    return model,obs,scope


def issue():
    pins=tools();model,obs,scope=admitted()
    proof=frontier.issue(model,obs,scope,LENGTH)
    need(proof.get("format")==frontier.FORMAT,"HORIZON_UNPROVEN")
    frontier.verify(model,obs,scope,LENGTH,proof)
    need(tools()==pins,"HORIZON_TOOL_DRIFT")
    payload={"format":FORMAT,"scope":scope,"tools":pins,"proof":proof,"liveRuntime":"UNKNOWN"}
    return {**payload,"seal":digest(payload)}


def check(candidate):
    pins=tools();model,obs,scope=admitted()
    need(type(candidate) is dict and set(candidate)=={"format","scope","tools","proof","liveRuntime","seal"}
         and candidate["format"]==FORMAT and candidate["liveRuntime"]=="UNKNOWN"
         and candidate["scope"]==scope and candidate["tools"]==pins,"HORIZON_SCOPE_DRIFT")
    need(candidate["seal"]==digest({k:v for k,v in candidate.items() if k!="seal"}),"HORIZON_SEAL")
    stats=frontier.verify(model,obs,scope,LENGTH,candidate["proof"])
    need(tools()==pins,"HORIZON_TOOL_DRIFT")
    return {"checked":True,"seal":candidate["seal"],"scopeRef":digest(scope),
            "liveRuntime":"UNKNOWN","priorAllPrefixStatus":scope["priorAllPrefixStatus"],**stats}
