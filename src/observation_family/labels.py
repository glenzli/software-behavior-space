"""Batch evaluation through the existing monitor DSL, not another predicate engine."""
from pathlib import Path
import sys
import json
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT))
from src.feedback import monitor

def need(ok,reason):
    if not ok: raise ValueError(reason)

def roots(expr):
    op,*parts=expr
    if op=="read": return {parts[0]}
    if op=="lit": return set()
    return set().union(*(roots(part) for part in parts))

def validate(obs):
    expr=obs["expr"]
    monitor._shape(expr)
    if obs["type"]=="predicate":
        monitor.validate(expr)
    else:
        need(expr[0]=="read", "FAMILY_VALUE_MUST_BE_READ")
    if obs["kind"]=="state":
        need(roots(expr)<= {"before"}, "FAMILY_STATE_READ_SCOPE")

def label(obs,env):
    if obs["type"]=="predicate":
        output,reason=monitor.evaluate(obs["expr"],env)
        return {"status":"UNKNOWN","reason":reason} if reason is not None else {"status":"KNOWN","value":output}
    try:
        output=monitor._evaluate(obs["expr"],env)
        monitor.validate_json(output)
        return {"status":"KNOWN","value":output}
    except monitor._Unresolved as exc:
        return {"status":"UNKNOWN","reason":str(exc)}

if __name__=="__main__":
    batch=json.loads(sys.stdin.buffer.read(16*1024*1024+1))
    need(type(batch) is list and len(batch)<=128,"FAMILY_BATCH_LIMIT")
    result=[]
    for item in batch:
        obs,envs=item["observer"],item["environments"]
        validate(obs)
        need(type(envs) is list and len(envs)<=4096,"FAMILY_ENV_LIMIT")
        result.append([label(obs,env) for env in envs])
    print(json.dumps(result,sort_keys=True,separators=(",",":"),allow_nan=False))
