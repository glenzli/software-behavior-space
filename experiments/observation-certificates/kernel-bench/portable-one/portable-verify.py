"""One tiny correctness window, independently authorized. No perf, no RSS,
no system introspection. Never invoke on old denied wrapper or reuse old binary.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import time
from oracle import verify

R = Path(__file__).resolve().parent
TOOLCHAIN = Path.home()/'.rustup/toolchains/1.96.0-aarch64-apple-darwin'
RUSTC = TOOLCHAIN/'bin/rustc'
SDK = Path('/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk')
BIN = R/'portable-kernel-bin'
ATTEMPT = R/'portable-attempt.json'
SOURCE = Path.home()/'lab/code-formalization'
SOURCE_PATHS = {
    'powers':'src/behavior/powers.mjs',
    'solve':'src/region/solve.mjs',
    'input':'src/region/input.mjs',
    'check':'src/region/check.mjs',
    'compile_ir':'src/compile/ir.mjs',
    'transfer_challenge':'src/transfer/challenge.mjs',
}
def sha(raw): return hashlib.sha256(raw).hexdigest()
def file_sha(p): return sha(p.read_bytes())
def need(ok, message):
    if not ok: raise ValueError(message)
def sealed():
    paths=set()
    for line in (R/'MANIFEST.sha256').read_text().splitlines():
        expected,name=line.split('  ',1)
        need(name not in paths and '/' not in name and name!='MANIFEST.sha256','bad seal entry')
        paths.add(name)
        need(file_sha(R/name)==expected,'sealed file drift '+name)
    need(paths=={'kernel.rs','bench-js.mjs','oracle.py','pins.json','one-case.json','wide-mixed.bin','previous-denial.json','portable-verify.py','READY.md'},'seal file set mismatch')
    pins=json.loads((R/'pins.json').read_text())
    for k,p in SOURCE_PATHS.items():
        need(file_sha(SOURCE/p)==pins[k], 'source drift '+p)
    return file_sha(R/'MANIFEST.sha256')

def direct(argv, data, timeout, log):
    """Ordinary subprocess, monotonic elapsed time; no time -l/ps/sysctl.
    Timeout is Python's standard direct-child subprocess lifecycle only.
    We cannot enforce or measure process-tree RSS in this runner.
    """
    t=time.monotonic_ns()
    row={'argv':[str(a) for a in argv], 'timeout_seconds':timeout}
    log.append(row)
    env={**os.environ,'LC_ALL':'C','SDKROOT':str(SDK)}
    try:
        p = subprocess.run(row['argv'],input=data,stdout=subprocess.PIPE,stderr=subprocess.PIPE,
                           timeout=timeout,check=False,env=env)
    except (OSError,subprocess.TimeoutExpired):
        row['monotonic_wall_ms']=(time.monotonic_ns()-t)/1e6
        row['direct_status']='START_OR_TIMEOUT_FAILURE'
        raise
    row.update({'monotonic_wall_ms':(time.monotonic_ns()-t)/1e6,
                'direct_exit':p.returncode,
                'stdout_sha256':sha(p.stdout),'stderr_sha256':sha(p.stderr),
                'stderr_excerpt':p.stderr.decode('utf-8','replace')[-2000:]})
    if p.returncode:
        row['direct_status']='FAILED_DIRECT_EXIT'
        raise RuntimeError('direct process failed, no retry')
    row['direct_status']='SUCCESS_DIRECT_EXIT'
    rows=[x for x in p.stderr.decode('utf8','replace').splitlines() if x.startswith('{') and x.endswith('}')]
    if rows: row['reported_phases']=json.loads(rows[-1])
    return p.stdout

def save(path,obj):
    path.write_text(json.dumps(obj,sort_keys=True,indent=2)+'\n',encoding='utf8')

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--approved-window',action='store_true')
    p.add_argument('--compile',action='store_true')
    p.add_argument('--verify-one',action='store_true')
    x=p.parse_args()
    if not(x.approved_window and x.compile and x.verify_one):
        p.error('requires new explicit compile+one-fixture resource grant; no perf option')
    manifest=sealed()
    need(not BIN.exists() and not ATTEMPT.exists(),'single attempt only; do not reuse or retry')
    need(RUSTC.is_file() and SDK.is_dir() and Path('/usr/bin/clang').is_file(),'local SDK/tools unavailable; no acquisition')
    fixture=json.loads((R/'one-case.json').read_text())
    raw=(R/'wide-mixed.bin').read_bytes()
    need(fixture['case']['name']=='wide-mixed' and len(raw)==992 and file_sha(R/'wide-mixed.bin')==fixture['case']['input_sha256'],'one fixed fixture mismatch')
    need(fixture['case']['n']==70 and fixture['case']['length_decimal']=='3','static work bound')
    receipt={'manifest_sha256':manifest,'source_sha256':file_sha(R/'kernel.rs'),
             'case':fixture['case'],'sdk':str(SDK),'rss_bytes':None,
             'rss_status':'UNAVAILABLE_NOT_MEASURED_OR_ENFORCED',
             'measurement_scope':'monotonic direct subprocess wall + reported native phases; not performance benchmark',
             'status':'STARTED_NO_ACCEPTANCE','processes':[]}
    # Exclusive admission prevents accidentally rerunning with an old output.
    with ATTEMPT.open('x',encoding='utf8') as f:
        json.dump(receipt,f,sort_keys=True,indent=2)
        f.write('\n')
    try:
        v=direct([RUSTC,'--version'],b'',5,receipt['processes'])
        receipt['rustc_version']=v.decode('utf8').strip()
        cmd=[RUSTC,'--sysroot',TOOLCHAIN,'--edition=2021','-C','opt-level=3','-C','debuginfo=0',
             '-C','linker=/usr/bin/clang',R/'kernel.rs','-o',BIN]
        direct(cmd,b'',60,receipt['processes'])
        need(BIN.is_file(),'successful process but no binary')
        receipt['direct_compile_completed']=True
        receipt['binary_sha256']=file_sha(BIN)
        receipt['status']='COMPILE_OK_PARITY_PENDING'
        save(ATTEMPT,receipt)
        # Recheck intact seal and live source before invoking original JS.
        need(sealed()==manifest and file_sha(BIN)==receipt['binary_sha256'],'pin drift')
        old=fixture['prior_js_evidence']['oracle']
        outs={}
        for mode in ('original','instrumented','compact'):
            outs[mode]=direct(['node',R/'bench-js.mjs',mode,'1'],raw,10,receipt['processes'])
            need(sha(outs[mode])==old['output_sha256'],'prior JS evidence mismatch')
        outs['rust']=direct([BIN,'1'],raw,10,receipt['processes'])
        need(all(o==outs['original'] for o in outs.values()),'byte parity failed')
        t=time.monotonic_ns()
        proof=verify(raw,outs['rust'])
        receipt['oracle_monotonic_ms']=(time.monotonic_ns()-t)/1e6
        need(proof==old,'independent oracle differs from frozen exact evidence')
        receipt['proof']=proof
        receipt['output_modes']={k:sha(v) for k,v in outs.items()}
        need(sealed()==manifest and file_sha(BIN)==receipt['binary_sha256'],'pin drift after execution')
        receipt['status']='DIRECT_COMPILE_AND_ONE_FIXTURE_EXACT'
        (R/'portable-output.bin').write_bytes(outs['rust'])
        save(ATTEMPT,receipt)
        print(receipt['status'],receipt['binary_sha256'],proof['output_sha256'])
    except BaseException as exc:
        receipt['status']='STOPPED_NOT_ACCEPTED'
        receipt['error_type']=type(exc).__name__
        receipt['error_message']=str(exc)
        save(ATTEMPT,receipt)
        raise

if __name__=='__main__':
    main()
