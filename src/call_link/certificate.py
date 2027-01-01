"""A thin outer proof binds already-reviewed source witnesses and native checkers."""
from ..feedback.runtime import digest, files
from ..obligation.machine import need
from . import admission, paint, vox

def tools():
    groups = {
        "call_link": ("__init__", "admission", "certificate", "paint", "paths", "vox"),
        "compatibility": ("__init__", "certificate", "check", "schema", "solve"),
        "environment": ("__init__", "game", "check"),
        "obligation": ("__init__", "machine", "product", "protocol", "balance"),
        "feedback": ("__init__", "monitor", "relation", "solve", "runtime"),
    }
    theory = "experiments/observation-certificates/python-vertical-slice/theory/"
    return files("scripts/call_link.py", "scripts/evaluate.py",
                 *(f"src/{group}/{name}.py" for group, names in groups.items() for name in names),
                 *(theory+name for name in ("SHA256SUMS", "pins.py", "registry.py")))

def body():
    pins = tools()
    vx,q,n,c = admission.load()
    impacts={"paint":paint.verify(q,n,c),"vox":vox.verify(vx)}
    need(tools()==pins,"PROGRAM_DRIFT")
    return {"format":"sbs.call-link/1","scope":"Reviewed archived fixed paths only",
            "archivePins":admission.PINS,"tools":pins,"liveRuntime":"UNKNOWN",
            "sourceBinding":"PINNED_ARCHIVES_NOT_CURRENT_RUNTIME",
            "links":impacts}

def issue():
    out=body()
    return {**out,"seal":digest(out)}

def check(candidate):
    need(type(candidate) is dict and candidate.get("format")=="sbs.call-link/1","LINK_CERTIFICATE_FORMAT")
    # The external catalog and source witnesses are read anew; never derive
    # trust, identity, wanted scope or coverage from the submitted receipt.
    out=body()
    need(candidate.get("tools")==out["tools"],"STALE_LINK_TOOLS")
    need(candidate.get("archivePins")==out["archivePins"],"STALE_LINK_SOURCE")
    need(digest({k:v for k,v in candidate.items() if k!="seal"})==candidate.get("seal"),"LINK_SEAL")
    need(digest(candidate)==digest({**out,"seal":digest(out)}),"LINK_PROOF_DIFFERS")
    return {"checked":True,"seal":candidate["seal"],"liveRuntime":"UNKNOWN"}

def summary(receipt):
    return {"checked":True,"seal":receipt["seal"],"liveRuntime":"UNKNOWN",
            "paint":{name:{"local":case["local"]["status"],"joint":case["joint"]["status"],
                      "accepted":case["accepted"],"tuple":case["tupleEvidence"]}
                     for name,case in receipt["links"]["paint"]["cases"].items()},
            "vox":{name:{"localSafety":case["local"]["status"],"sameGenerationSafety":case["joint"]["status"],
                    "declaredDeadlineOne":case["declaredCompletion"]}
                   for name,case in receipt["links"]["vox"]["cases"].items()}}
