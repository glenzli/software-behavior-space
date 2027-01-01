from pathlib import Path
import hashlib,json
HOME=Path.home()/'lab';B=HOME/'code-formalization/experiments/observation-certificates'
DR='2f7498d18ebd16085847bb7fd6563b9afc627981f0e8ee4c2cf01637778ec2d8'
TH='6afa7934b6605b31c57475669bf39153e47744c1aa57ebc684dee7bfaa6df0a5'
def sha(b):return hashlib.sha256(b).hexdigest()
def need(c,m):
 if not c:raise ValueError(m)
def bundle(man,h,fallback):
 hits=[p.parent for p in B.glob('*/'+man) if sha(p.read_bytes())==h]
 p=hits[0] if len(hits)==1 else Path(fallback)
 need(sha((p/man).read_bytes())==h,'bundle identity')
 for l in (p/man).read_text().splitlines():
  expected,file=l.split();need(sha((p/file).read_bytes())==expected,'bundle dependency '+file)
 return p
def driver():return bundle('MANIFEST.sha256',DR,'/tmp/sbs-astra62-certificate-interface-0101')
def theory():return bundle('SHA256SUMS',TH,'/tmp/sbs-theorem-registry.gbvG4seX')
