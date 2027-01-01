import json,os,re,signal,subprocess,time,sys,hashlib
from pathlib import Path
P=Path(__file__).resolve().parent
def H(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def sample():
    v=subprocess.check_output(["vm_stat"],text=True)
    paging=[int(re.search(r"^"+k+r":\s*(\d+)\.",v,re.M).group(1)) for k in ("Pageouts","Swapins","Swapouts")]
    m=subprocess.check_output(["memory_pressure"],text=True)
    free=int(re.search(r"System-wide memory free percentage:\s*(\d+)%",m).group(1))
    disk=int(subprocess.check_output(["df","-k",str(Path.home())],text=True).splitlines()[-1].split()[3])
    return {"paging":paging,"freePercent":free,"load":os.getloadavg()[0],"diskKiB":disk}
plan=json.loads((P/"capture-plan.json").read_bytes())
for f,h in plan["files"].items():assert H(P/f)==h
assert H(Path.home()/"lab/wave/apps/desktop/src/playback_session_handoff.hpp")==plan["actualSourceSHA"]
receipt={"format":"private.sbs.tiny-compile-gate/1","compileInvocations":0,"probeInvocations":0,"samples":[]}
def end(status,code):
    receipt["status"]=status
    (P/"resource.json").write_text(json.dumps(receipt,indent=2)+"\n")
    print(status,flush=True);sys.exit(code)
def good(s,base,gate=False):
    return (s["paging"]==base["paging"] and s["diskKiB"]==base["diskKiB"]
            and s["diskKiB"]>=37*1024*1024 and s["freePercent"]>=40 and s["load"]<15
            and s["load"]-base["load"]<=.5)
a=sample();receipt["before"]=a
if not good(a,a,True):end("BEFORE_INVOCATION_ABORT",71)
time.sleep(10);b=sample();receipt["gate"]=b
if not good(b,a,True):end("BEFORE_INVOCATION_ABORT",71)
def run(label,args,stdin=None):
    with (P/(label+".log")).open("wb") as out:
        receipt[label+"Invocations"]+=1
        proc=subprocess.Popen(args,stdin=stdin,stdout=out,stderr=subprocess.STDOUT,start_new_session=True)
        started=time.monotonic()
        while proc.poll() is None:
            q=sample();receipt["samples"].append({"phase":label,**q})
            if not good(q,b) or time.monotonic()-started>15:
                try:os.killpg(proc.pid,signal.SIGTERM)
                except ProcessLookupError:pass
                try:proc.wait(timeout=2)
                except subprocess.TimeoutExpired:
                    try:os.killpg(proc.pid,signal.SIGKILL)
                    except ProcessLookupError:pass
                    proc.wait()
                receipt[label+"Exit"]=proc.returncode;end("RESOURCE_ABORT",72)
            time.sleep(.25)
        receipt[label+"Exit"]=proc.wait()
        q=sample();receipt["samples"].append({"phase":label+"-end",**q})
        if not good(q,b):end("RESOURCE_ABORT",72)
        if proc.returncode:end(label.upper()+"_FAILED",73)
# One Clang command, no syntax-only or second attempt.
run("compile",["/usr/bin/clang++","-std=c++20","-O0","-I"+str(P),str(P/"probe.cpp"),"-o",str(P/"probe")])
with (P/"input.txt").open("rb") as inp:run("probe",[str(P/"probe")],inp)
results=[json.loads(line) for line in (P/"probe.log").read_text().splitlines()]
assert len(results)==1402
assert H(P/"original.hpp")==plan["actualSourceSHA"] and H(P/"graph.json")==plan["graphSHA"]
(P/"native.json").write_text(json.dumps({"source":plan["actualSourceSHA"],"probeSHA":H(P/"probe.cpp"),"graphSHA":plan["graphSHA"],"results":results},indent=2)+"\n")
receipt["after"]=sample()
if not good(receipt["after"],b):end("RESOURCE_ABORT_AFTER_CAPTURE",72)
end("COMPLETE",0)
