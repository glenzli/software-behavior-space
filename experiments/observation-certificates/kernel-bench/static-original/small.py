"""Only tiny actual JS mechanism check; no Rust invocation, no benchmark claim."""
import subprocess,json,hashlib,sys
from pathlib import Path
from oracle import verify
R=Path(__file__).resolve().parent;F=R/'fixtures-small'
def main():
 rows=[]
 for f in json.loads((F/'MANIFEST.json').read_text()):
  p=(F/(f['name']+'.bin')).read_bytes()
  assert hashlib.sha256(p).hexdigest()==f['input_sha256']
  modes=('original','instrumented','compact') if f['kind']=='power' else ('distance',)
  outs=[]
  for m in modes:
   e=subprocess.run(['node',str(R/'bench-js.mjs'),m],input=p,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True)
   outs.append(e.stdout)
  assert all(x==outs[0] for x in outs)
  q=verify(p,outs[0])
  # Corrupt a relation/distance output dimension/first entry: exact oracle
  # must not accept malformed result.
  z=bytearray(outs[0])
  if f['kind']=='power':z[24]^=1
  else:z[12]=255
  rejected=False
  try:verify(p,z)
  except ValueError:rejected=True
  assert rejected
  rows.append({'name':f['name'],'modes':modes,'oracle':q,'mutated_output_rejected':True})
 profiles=[]
 for f in ('distance-small','distance-64'):
  e=subprocess.run(['node',str(R/'bench-js.mjs'),'region-profile',str(F/(f+'.json'))],stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True)
  j=json.loads(e.stdout)
  assert j['normalized_distance_sha256']==next(x['oracle']['output_sha256'] for x in rows if x['name']==f)
  # Reproducible non-timing evidence only; no timing claim before grant.
  profiles.append({k:v for k,v in j.items() if not k.endswith('_ms')})
 print(json.dumps({'source_modes_exact':rows,'region_full_original_and_checker_exact':profiles,'rust_compiled_or_run':False,'timing_claim':False},sort_keys=True,indent=2))
if __name__=='__main__':main()
