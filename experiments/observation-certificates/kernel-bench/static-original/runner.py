"""Exclusive-window benchmark runner. No work before explicit flag.
Do not invoke --approved-window until root designates resource window.
"""
import argparse,subprocess,hashlib,json,time,re,statistics,os,sys,random,threading,signal
from pathlib import Path
from oracle import verify
R=Path(__file__).resolve().parent
BIN=R/'kernel-bin'
TOOLCHAIN=Path.home()/'.rustup/toolchains/1.96.0-aarch64-apple-darwin'
RUSTC=TOOLCHAIN/'bin/rustc'
SDK=Path('/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk')
RSS_CAP=768*1024*1024
def process(args,raw=b'',timeout=90):
 cmd=['/usr/bin/time','-l',*args]
 start=time.perf_counter_ns()
 p=subprocess.Popen(cmd,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,start_new_session=True,env={**os.environ,'LC_ALL':'C','SDKROOT':str(SDK)})
 stop=threading.Event();observed=[0];killed=[False]
 def monitor():
  while not stop.is_set() and p.poll() is None:
   try:
    rows=[tuple(map(int,line.split())) for line in subprocess.check_output(['ps','-axo','pid=,ppid=,rss='],text=True,timeout=2).splitlines() if line.split()]
    tree={p.pid};changed=True
    while changed:
     old=len(tree);tree|={pid for pid,ppid,rss in rows if ppid in tree};changed=len(tree)>old
    rss=sum(rss*1024 for pid,ppid,rss in rows if pid in tree)
    observed[0]=max(observed[0],rss)
    if rss>RSS_CAP and p.poll() is None:
     killed[0]=True;os.killpg(p.pid,signal.SIGKILL);break
   except (OSError,ValueError,subprocess.SubprocessError):pass
   stop.wait(0.075)
 thread=threading.Thread(target=monitor,daemon=True);thread.start()
 try:
  out,errb=p.communicate(raw,timeout=timeout)
 except subprocess.TimeoutExpired:
  os.killpg(p.pid,signal.SIGKILL);p.communicate();raise
 finally:
  stop.set();thread.join(timeout=3)
 wall=(time.perf_counter_ns()-start)/1e6
 err=errb.decode('utf8','replace')
 if killed[0]:raise RuntimeError('sampled process-tree RSS budget exceeded: '+str(args))
 if p.returncode:raise RuntimeError(str(args)+' failed '+err[-2000:])
 rss=re.search(r'(\d+)\s+maximum resident set size',err)
 j=[x for x in err.splitlines() if x.startswith('{') and x.endswith('}')]
 meta=json.loads(j[-1]) if j else {}
 return out,{'wall_ms':wall,'max_rss_bytes':int(rss.group(1)) if rss else None,'sampled_process_tree_rss_bytes':observed[0],'internal':meta}
def mk(mode,repeat):
 return [str(BIN),str(repeat)] if mode=='rust' else ['node',str(R/'bench-js.mjs'),mode,str(repeat)]
def kernel_samples(measure):return measure['internal'].get('samples',[])
def median(a):return statistics.median(a) if a else None
def summarized(meas):
 ph={}
 for x in meas:
  for s in kernel_samples(x)[-1:]:
   for k,v in s.items():ph.setdefault(k,[]).append(v)
 return {'wall_median_ms':median([x['wall_ms'] for x in meas]),'rss_peak_bytes':max([x['max_rss_bytes'] for x in meas if x['max_rss_bytes'] is not None],default=None),'internal_last_sample_medians_ms':{k:median(v) for k,v in ph.items()}}
def warm_summary(m):
 s=kernel_samples(m);q={}
 for x in s[1:]:
  for k,v in x.items():q.setdefault(k,[]).append(v)
 return {'first_sample':s[0] if s else None,'warm_medians_ms':{k:median(v) for k,v in q.items()},'peak_rss_bytes':m['max_rss_bytes'],'whole_process_wall_ms':m['wall_ms'],'samples':s}
def main():
 p=argparse.ArgumentParser();p.add_argument('--approved-window',action='store_true');p.add_argument('--compile',action='store_true');p.add_argument('--perf',action='store_true');p.add_argument('--case',action='append',default=[]);p.add_argument('--cold',type=int,default=3);p.add_argument('--warm',type=int,default=5);p.add_argument('--verify-only',action='store_true');p.add_argument('--max-rss-mib',type=int,default=768)
 x=p.parse_args()
 if not x.approved_window:raise SystemExit('No Rust execution/large fixture generation without explicit root resource approval')
 global RSS_CAP
 RSS_CAP=x.max_rss_mib*1024*1024
 if x.cold<1 or x.cold>9 or x.warm<2 or x.warm>12 or not 128<=x.max_rss_mib<=2048:raise SystemExit('bounded sampling budget')
 src_sha=hashlib.sha256((R/'kernel.rs').read_bytes()).hexdigest()
 if x.compile:
  # std-only, system compiler, no cargo/network or build of main repository.
  assert RUSTC.is_file() and SDK.is_dir() and Path('/usr/bin/clang').is_file(),'installed toolchain/SDK missing; no acquisition permitted'
  version=subprocess.check_output([str(RUSTC),'--version'],text=True,timeout=5).strip()
  cmd=[str(RUSTC),'--sysroot',str(TOOLCHAIN),'--edition=2021','-C','opt-level=3','-C','debuginfo=0','-C','linker=/usr/bin/clang',str(R/'kernel.rs'),'-o',str(BIN)]
  _,compile_meta=process(cmd,timeout=60)
  (R/'compiler-receipt.json').write_text(json.dumps({'source_sha256':src_sha,'compiler':version,'argv':cmd,'sdk':str(SDK),'compile_meta':compile_meta,'max_rss_cap_bytes':RSS_CAP,'binary_sha256':hashlib.sha256(BIN.read_bytes()).hexdigest()},indent=2)+'\n')
 if not BIN.exists() or not (R/'compiler-receipt.json').exists():raise SystemExit('compile only inside approved window')
 comp=json.loads((R/'compiler-receipt.json').read_text())
 assert comp['source_sha256']==src_sha and comp['binary_sha256']==hashlib.sha256(BIN.read_bytes()).hexdigest()
 if x.perf:
  subprocess.run([sys.executable,str(R/'gen.py'),'--perf',*[v for k in x.case for v in ('--case',k)]],check=True,stdout=subprocess.DEVNULL)
 F=R/('fixtures-perf' if x.perf else 'fixtures-small');cases=json.loads((F/'MANIFEST.json').read_text())
 if x.case:cases=[c for c in cases if any(k in c['name'] for k in x.case)]
 records=[]
 for case in cases:
  name=case['name'];raw=(F/(name+'.bin')).read_bytes();assert hashlib.sha256(raw).hexdigest()==case['input_sha256']
  modes=['original','instrumented','compact','rust'] if case['kind']=='power' else ['distance','rust']
  initial={};outs={}
  for mode in modes:outs[mode],initial[mode]=process(mk(mode,1),raw)
  original=outs[modes[0]];assert all(o==original for o in outs.values()),'kernel output disagreement '+name
  t=time.perf_counter_ns();proof=verify(raw,original);oracle_ms=(time.perf_counter_ns()-t)/1e6
  record={'case':case,'proof':proof,'independent_oracle_ms':oracle_ms,'initial':initial}
  if case['kind']=='region':
   out,meta=process(['node',str(R/'bench-js.mjs'),'region-profile',str(F/(name+'.json'))])
   prof=json.loads(out);assert prof['normalized_distance_sha256']==proof['output_sha256']
   record['full_region_profile']={**prof,'wall_ms':meta['wall_ms'],'max_rss_bytes':meta['max_rss_bytes']}
  if not x.verify_only:
   cold={m:[] for m in modes};warm={}
   for i in range(x.cold):
    order=sorted(modes);random.Random(710+i).shuffle(order)
    for m in order:
     out,meta=process(mk(m,1),raw);assert out==original;cold[m].append(meta)
   for m in reversed(modes):
    out,meta=process(mk(m,x.warm),raw);assert out==original;warm[m]=meta
   record['cold_samples']=cold;record['warm_processes']=warm
   record['cold_summary']={m:summarized(v) for m,v in cold.items()}
   record['warm_summary']={m:warm_summary(v) for m,v in warm.items()}
  records.append(record)
  # Progressive checkpoint is private. A failed/wall-bounded later case
  # cannot erase prior exact measurements. Never imply uncompleted cases run.
  (R/('measurements-perf.json' if x.perf else 'measurements-small.json')).write_text(json.dumps({'compiler':comp,'suite':F.name,'records':records,'planned_cases':[c['name'] for c in cases]},sort_keys=True,indent=2)+'\n')
  print(name,'exact verified',flush=True)
if __name__=='__main__':main()
