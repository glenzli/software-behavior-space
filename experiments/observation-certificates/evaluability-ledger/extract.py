"""Compose previously accepted source-only extractors and a private variant harness."""
import os,json,hashlib,subprocess,tempfile
from pathlib import Path
LAB=Path(os.getenv('SBS_LAB','/Users/g4i/lab'))
ARC=LAB/'code-formalization/experiments/observation-certificates'
INVENTORY=ARC/'ts-state-inventory'
AGG=ARC/'aggregate-bil'
if not AGG.is_dir():AGG=Path('/tmp/sbs-astra62-aggregate-bil-0101')
PINS={
 'inventory.mjs':(INVENTORY/'inventory.mjs','67b609b8e510ea1a5a0329682a9bdb5f12e043e9e29bbbca87b3282a3359cbd7'),
 'inventory.json':(INVENTORY/'inventory-results.json','01f910de99080253c3f546672411426dd3f0f20c95136b791b3a22ae6510bc41'),
 'inventory-proof.json':(INVENTORY/'results.json','6fcbfc43216e521d9cd3a650725f9fdc016f25363eafbfe9d27f94fba9d781db'),
 'aggregate-tail.mjs':(AGG/'aggregate-tail.mjs','193745c9ba0a5a4214ccd37035329a65d11f3ca93b7e01cb760727de3645b32b'),
 'aggregate-source.json':(AGG/'source-results.json','b661ba7d31ca1d8c693640df7c9849c6b8497da2970041b7925ccf8bf8a8dcc9'),
 'aggregate-proof.json':(AGG/'results.json','bf2182877ce9cce7eaeb75da37fde9cec4f0789af59e469854770b890b4e6fe9')
}
def h(b):return hashlib.sha256(b).hexdigest()
def load():
 d={}
 for k,(p,v) in PINS.items():
  d[k]=p.read_bytes()
  if h(d[k])!=v:raise ValueError('accepted basis drift: '+k)
 return d
def main():
 d=load();a=d['inventory.mjs'].decode();b=d['aggregate-tail.mjs'].decode()
 cut1="const inv=inventory(source,'MidiCapture');";cut2="const ir=lowerAggregate(inv,'sustain',{position:scalar});"
 if a.count(cut1)!=1 or b.count(cut2)!=1:raise ValueError('source-only adapter boundary')
 tail=Path(__file__).with_name('variant-tail.mjs').read_text()
 body=a.split(cut1)[0]+b.split(cut2)[0]+tail
 with tempfile.TemporaryDirectory(prefix='sbs-eval-ledger-') as td:
  p=Path(td)
  (p/'cut.mjs').write_text(body)
  (p/'prior.json').write_bytes(d['inventory.json']);(p/'aggregate.json').write_bytes(d['aggregate-source.json'])
  result=json.loads(subprocess.run(['node','cut.mjs'],cwd=p,capture_output=True,text=True,check=True,timeout=45).stdout)
 if load()!=d:raise ValueError('basis changed during fresh native probe')
 result.update(basis_pins={k:v[1] for k,v in PINS.items()},generated_probe_sha256=h(body.encode()),tail_sha256=h(tail.encode()))
 print(json.dumps(result,indent=2,sort_keys=True))
if __name__=='__main__':main()
