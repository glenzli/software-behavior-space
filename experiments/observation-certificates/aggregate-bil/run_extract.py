"""Prepare isolated continuation of already accepted source-only TS extractor."""
import os,hashlib,subprocess,tempfile,json
from pathlib import Path
BASE=Path(os.getenv('SBS_LAB','/Users/g4i/lab'))
ARC=BASE/'code-formalization/experiments/observation-certificates/ts-state-inventory'
PINS={'inventory.mjs':'67b609b8e510ea1a5a0329682a9bdb5f12e043e9e29bbbca87b3282a3359cbd7','inventory-results.json':'01f910de99080253c3f546672411426dd3f0f20c95136b791b3a22ae6510bc41','results.json':'6fcbfc43216e521d9cd3a650725f9fdc016f25363eafbfe9d27f94fba9d781db'}
def hash_(b):return hashlib.sha256(b).hexdigest()
def load():
 vals={}
 for file,h in PINS.items():
  v=(ARC/file).read_bytes()
  if hash_(v)!=h:raise ValueError('accepted evidence drift '+file)
  vals[file]=v
 return vals
def main():
 v=load();prior=v['inventory.mjs'].decode()
 cut="const inv=inventory(source,'MidiCapture');"
 if prior.count(cut)!=1:raise ValueError('prior source-only extractor boundary changed')
 prefix=prior.split(cut)[0];tail=Path(__file__).with_name('aggregate-tail.mjs').read_text()
 # No new app import, only the prior read-only TS AST/lexical checker and new bounded harness.
 with tempfile.TemporaryDirectory(prefix='sbs-aggregate-bil-') as d:
  p=Path(d);(p/'extract.mjs').write_text(prefix+tail)
  (p/'prior.json').write_bytes(v['inventory-results.json'])
  r=subprocess.run(['node','extract.mjs'],cwd=p,check=True,timeout=45,capture_output=True,text=True)
 result=json.loads(r.stdout)
 if v!=load():raise ValueError('prior evidence drift after run')
 result['basis']={'archive_pins':PINS,'generated_source_sha256':hash_( (prefix+tail).encode()),'tail_sha256':hash_(tail.encode())}
 print(json.dumps(result,sort_keys=True,indent=2))
if __name__=='__main__':main()
