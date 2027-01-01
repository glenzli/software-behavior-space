from pathlib import Path
import datetime,json,os,re,shutil,subprocess,sys,time
s=Path.cwd()
label,*cmd=sys.argv[1:]
assert cmd and re.fullmatch(r'[a-z\d-]+',label)
def sample():
    mem=int(re.search(r'free percentage: (\d+)%',subprocess.check_output(['memory_pressure','-Q'],text=True))[1])
    count={k:int(v) for k,v in re.findall(r'(?m)^(Pageouts|Swapins|Swapouts):\s+(\d+)\.',subprocess.check_output(['vm_stat'],text=True))}
    assert len(count)==3
    return dict(time=datetime.datetime.now().astimezone().isoformat(),memory=mem,disk=shutil.disk_usage(s).free,load=os.getloadavg(),**count)
a=sample();print(a,flush=True);time.sleep(10);b=sample();print(b,flush=True)
valid=min(a['memory'],b['memory'])>=40 and b['memory']>=a['memory']-1 and min(a['disk'],b['disk'])>=37*2**30 and b['disk']>=a['disk']-2**29 and max(a['load']+b['load'])<15 and all(a[k]==b[k] for k in ('Pageouts','Swapouts')) and 0<=b['Swapins']-a['Swapins']<=64
(s/f'{label}-gate.json').write_text(json.dumps(dict(before=a,after=b,passed=valid),indent=2)+'\n')
if not valid:
    print('GATE BLOCKED; rustc not invoked',flush=True);raise SystemExit(71)
with (s/f'{label}.log').open('w') as f:
    p=subprocess.run(cmd,stdout=f,stderr=subprocess.STDOUT,timeout=120)
(s/f'{label}.exit').write_text(str(p.returncode)+'\n')
print((s/f'{label}.log').read_text(),end='')
raise SystemExit(p.returncode)
