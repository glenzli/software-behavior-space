"""Offline adapters for reviewed Storybook and Vox archives; no source execution."""
import json
import sys
from pathlib import Path
from hashlib import sha256
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from src.feedback.runtime import digest
from src.obligation.bridge import stages, snapshot
from src.obligation.product import lift
from src.call_link.admission import PINS as LINK_PINS, load as load_link

PINS = {
    "experiments/obligation/receipts/storybook-proof.json": "5831c303accf28cfc756aec86040e182153b4993071c8411c17d83e0ec49adf2",
    "experiments/obligation/receipts/storybook-source.json": "3c451e4d3d7da4a7c8e280f0b242aa80e7469dfa8fdb8dfc1e5056ab4e059cdc",
    "experiments/call-link/receipts/proof.json": "bc688efd8d2d614053b76ce5a6f7817bf59d78ddb45fd7a5e161f50effcea899",
    **LINK_PINS,
}


def need(condition, reason):
    if not condition:
        raise ValueError(reason)


def pinned(name):
    raw=(ROOT/name).read_bytes()
    need(len(raw)<=524288 and sha256(raw).hexdigest()==PINS[name], "FAMILY_ARCHIVE_DRIFT")
    return json.loads(raw)


def sealed(doc):
    need(doc["seal"]==digest({k:v for k,v in doc.items() if k!="seal"}), "FAMILY_OLD_SEAL")


def verify_tools(groups):
    for group in groups:
        for name, expected in group.items():
            need(sha256((ROOT/name).read_bytes()).hexdigest()==expected, "FAMILY_OLD_TOOL_DRIFT")


def storybook():
    proof=pinned("experiments/obligation/receipts/storybook-proof.json")
    source=pinned("experiments/obligation/receipts/storybook-source.json")
    sealed(proof); sealed(source)
    verify_tools([proof["tools"]["bridge"],proof["tools"]["host"]])
    need(proof["authority"]=="CONDITIONAL_CONTROLLED_CUT" and proof["origin"]["receipt"]==source["seal"]
         and proof["liveRuntime"]==source["liveRuntime"]=="UNKNOWN", "FAMILY_STORYBOOK_SCOPE")
    # Reuse native source-journal, AST location, and all four probe-identity checks.
    relation,effects=None,None
    for relation,effects in stages("storybook",source):
        pass
    binding, graph, rule=lift(relation,effects,proof["request"],{})
    need(graph==proof["finalProduct"] and binding==proof["stages"][-1]["binding"]
         and rule==proof["stages"][-1]["rule"], "FAMILY_STORYBOOK_PRODUCT")
    need(proof["quotient"]["invariant"]=="ALL_FINITE_PREFIXES" and proof["quotient"]["projections"]["holders"]["status"]=="EXACT", "FAMILY_HOLDERS_PROOF")
    state_map={s["id"]:i for i,s in enumerate(graph["states"])}
    source_rows={(r["stateId"],r["actionId"]):r for r in relation["rows"]}
    states=[{"id":s["id"],"values":{**s["values"],"holders":sorted(e["holder"] for e in s["values"]["live"])},
             "evidence":digest(s)} for s in graph["states"]]
    rows=[{"value":s["values"]["holders"],"edges":{}} for s in states]
    for r in graph["rows"]:
        need(r["sourceOutcome"]=="normal-live" and r["outcome"]["breach"] is False, "FAMILY_OPEN_STORYBOOK_ROW")
        i,j=state_map[r["stateId"]],state_map[r["afterStateId"]]
        need(r["actionId"] not in rows[i]["edges"] and r["afterPrefix"]==graph["states"][j]["values"], "FAMILY_STORYBOOK_EDGE")
        site=r["journal"][0]["sourceCell"]
        src=source_rows[site["stateId"],site["actionId"]]
        need(digest(src)==site["row"], "FAMILY_STORYBOOK_JOIN")
        events=r["journal"][1:]
        need(all("op" in e for e in events), "FAMILY_STORYBOOK_EVENT")
        rows[i]["edges"][r["actionId"]]={"to":j,"out":{"breach":False,"count":r["afterPrefix"]["count"]},
          "facts":{"sourceOutcome":src["outcome"],"events":events,"eventOps":[e["op"] for e in events],
                   "eventBirths":[e["birth"] for e in events if "birth" in e]},
          "evidence":{"productRow":digest(r),"sourceRow":site["row"]}}
    old=proof["quotient"]["projections"]["holders"]["classes"]
    old_map=[next(i for i,c in enumerate(old) if s["id"] in c) for s in states]
    return {"authority":"CONDITIONAL_CONTROLLED_CUT","sourceIdentity":{"kind":"SOURCE_BYTES","path":proof["origin"]["file"],"sha256":source["source"]["sourceSHA"]},"source":{"sourceSHA":source["source"]["sourceSHA"],
      "sourceReceipt":source["seal"],"IR":source["source"]["irDigest"]},
      "scope":{"clock":"one completed old driver action; event order inside archived action",
          "initial":"state_0","assumptions":proof["origin"]["scope"],"linearNames":proof["origin"]["linearNames"],
          "observations":"exact source outcome and derived archived obligation journal only; no external service"},
      "states":states,"rows":rows,"initial":state_map["state_0"],
      "bases":{"holders":{"returns":True,"expectedMap":old_map}}, "oldProof":proof["seal"],
      "coverage":{"productRows":len(graph["rows"]),"sourceRows":len(relation["rows"]),"sourceProbeRows":len(source["probes"]),
                  "sourceStages":len(source["stages"]),"sourceIR":source["source"]["irDigest"]}}


def vox():
    control,_,_,_=load_link()
    # All selected old inputs are read in native load(), and the receipt binds
    # those bytes. Read only archived witnesses; do not issue any new lifecycle proof.
    proof=pinned("experiments/call-link/receipts/proof.json")
    sealed(proof)
    verify_tools([proof["tools"]])
    vx=proof["links"]["vox"]
    need(proof["archivePins"]==LINK_PINS and proof["liveRuntime"]=="UNKNOWN"
         and vx["authority"]=="DECLARED_CONTROLS" and vx["liveRuntime"]==vx["nativeGenerationBinding"]=="UNKNOWN", "FAMILY_VOX_SCOPE")
    source=vx["sourceRefs"]
    need(source=={"caller":control["callerRef"],"link":control["linkRef"],"reports":control["reports"],
                  "anchors":control["anchors"],"sourceCounts":control["sourceCounts"]}, "FAMILY_VOX_SOURCE")
    states=[{"id":"root","values":{"phase":"select"},"evidence":PINS["experiments/capabilities/controls.json"]}]
    rows=[{"value":None,"edges":{}}]
    seen=set()
    for f in control["frames"]:
        key=(f["mode"],f["wire"],f["attempt"])
        need(key not in seen, "FAMILY_VOX_DUPLICATE"); seen.add(key)
        mode,w,g=key
        case=vx["cases"][mode]
        old=next(p for p in case["paths"] if p["identity"]==[w,g])
        ref=digest(f)
        need(ref==old["evidence"] and old["acceptedTerminal"] is f["second"]["result"]
             and old["binding"]["dispatch"]==[w,g] and old["binding"]["reply"]==[f["messageWire"],f.get("messageGen")]
             and [e["action"] for e in old["edges"]]==["send","receive"], "FAMILY_VOX_FRAME")
        need(f["first"]["effects"]==f["second"]["effects"]==[] and f["first"]["result"] is True, "FAMILY_VOX_OBS")
        i=len(states)
        context={"dispatchWire":w,"dispatchGeneration":g,"phase":"before"}
        for phase,values in (("before",f["start"]),("pending",f["first"]["state"]),("terminal",f["second"]["state"])):
            states.append({"id":f"{mode}:{w}:{g}:{phase}","values":{**values,**context,"phase":phase},"evidence":ref})
            rows.append({"value":None,"edges":{}})
        # Administrative selection is not an application step, and no links
        # between declared frames may be inferred from their local states.
        rows[0]["edges"][f"select:{mode}:{w}:{g}"]={"to":i,"out":None,"facts":{"administrative":True},"evidence":ref}
        rows[i]["edges"]["send"]={"to":i+1,"out":f["first"]["result"],
          "facts":{"dispatchWire":w,"dispatchGeneration":g},"evidence":{"frame":ref,"oldEdge":old["edges"][0]}}
        facts={"messageWire":f["messageWire"],"resolved":f["second"]["result"]}
        if "messageGen" in f: facts["replyGeneration"]=f["messageGen"]
        rows[i+1]["edges"]["receive"]={"to":i+2,"out":f["second"]["result"],"facts":facts,
          "evidence":{"frame":ref,"oldEdge":old["edges"][1]}}
    need(len(seen)==16 and len(control["frames"])==16 and {x[0] for x in seen}==set(vx["cases"])
         and all((mode,w,g) in seen for mode in vx["cases"] for w in (0,1) for g in (0,1)),"FAMILY_VOX_COVERAGE")
    return {"authority":"DECLARED_CONTROLS_ONLY","sourceIdentity":{"kind":"ARCHIVED_SOURCE_REFERENCES_NOT_LIVE_BYTES","caller":source["caller"],"link":source["link"],"anchors":source["anchors"]},"source":source,
            "scope":{"clock":"administrative selector then two declared action boundaries; selection is not native time",
                "initial":"root","assumptions":vx["assumptions"],"oldClock":vx["clock"],
                "observations":"local return and declared frame input only; missing reply generation is not observed"},
            "states":states,"rows":rows,"initial":0,"bases":{"local-return":{"returns":True}},
            "oldProof":proof["seal"],"coverage":{"declaredFrames":16,"declaredApplicationRows":32,"administrativeSelectors":16}}


if __name__=="__main__":
    print(json.dumps({"storybook":storybook(),"vox":vox()},sort_keys=True,separators=(",",":"),allow_nan=False))
