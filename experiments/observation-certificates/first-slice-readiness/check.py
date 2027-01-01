from pathlib import Path
from collections import Counter
import hashlib,json
H=lambda b:hashlib.sha256(b).hexdigest()
def verified_text_manifest(path,name,pin):
 p=path/name;assert H(p.read_bytes())==pin
 for line in p.read_text().splitlines():
  h,f=line.split();assert H((path/f).read_bytes())==h,f
def verified_json_manifest(path,pin):
 p=path/'MANIFEST.json';assert H(p.read_bytes())==pin;r=json.loads(p.read_text())
 for f,v in r['files'].items():assert H((path/f).read_bytes())==v['sha256'],f
 return len(r['files'])
p=Path('/tmp/sbs-sol-python-vertical-jan1.YWbKIhMe')
verified_text_manifest(p,'MANIFEST.sha256','a5ae41fe90f8efa5ebeb50de8c185bc2b8e076c1454fc373c5964cef81d55dc0')
r=json.loads((p/'envelope-summary.json').read_text());g=json.loads((p/'envelope.json').read_text());probes=json.loads((p/'probes.json').read_text());proofs=json.loads((p/'proofs.json').read_text())
N={x['id']:x for x in g['nodes']};assert len(N)==40 and len(g['scopes'])==6
def descendants(x):
 D={x}
 while True:
  z=D|{i for i,v in N.items() if set(v['requires'])&D}
  if z==D:return D
  D=z
for x in r['invalidation']:
 assert descendants(x['oldSource'])=={a['id'] for a in x['revoked']}
 assert x['oldProof'] in descendants(x['oldSource']) and x['newProof'] not in descendants(x['oldSource'])
assert len(r['horizonInvalidation'])==3
assert all(x['status']=='UNKNOWN' and x['nativeRows']==0 or x['status']=='OBSERVED_MATCH' and x['nativeRows']>0 for x in probes)
assert sum(x['nativeRows'] for x in probes)==10 and len(probes)==7
s2={'manifest':H((p/'MANIFEST.sha256').read_bytes()),'nodes':len(N),'scopes':len(g['scopes']),
 'verdicts':dict(Counter(x['proof'] for x in r['requests'])),'targeted_native_rows':10,'unknown_probe_no_execution':sum(x['status']=='UNKNOWN' for x in probes),
 'revoked_source_counts':[len(x['revoked']) for x in r['invalidation']],'changed_horizon_revoked':len(r['horizonInvalidation']),'negative':len(r['rejected']),
 'conditional_bad_and_unknown':[(x['requestId'],x['theory']['proof']['detail']) for x in proofs]}
s=Path('/tmp/sbs-effect-requirement-cli.ZQllFLCF')
files=verified_json_manifest(s,'2c1a6d080ca43bb174032862db6bba7d7c449e426ba2e8767bd19e2d0c49ed64')
r=json.loads((s/'validation-metrics.json').read_text())
s1={'manifest':H((s/'MANIFEST.json').read_bytes()),'files':files,'controls':r}
d=Path('/tmp/sbs-astra62-gateway-0101')
# Driver29 was not sealed as of this review; bind exact reported output bytes,
# not claim manifest validation. A later artifact changes authority separately.
assert H((d/'gateway.mjs').read_bytes())=='33e02bc0a58f00964c2639c287661e6abb95f6a76e516c64b7cfa21cccdecf9d'
assert H((d/'response.json').read_bytes())=='e6592d410a32b81f6f3bf8bad71509ba2829c22b91cf0bb517cf1bb1605f813f'
assert H((d/'exercise-1.json').read_bytes())=='e49be1927f9c0dca6d5512e4432b9671e64c48ffb75c21a4ded793db522cc4e0'
assert (d/'exercise-1.json').read_bytes()==(d/'exercise-2.json').read_bytes()
r=json.loads((d/'response.json').read_text());e=json.loads((d/'exercise-1.json').read_text())
answers={a['id']:a['conclusion']['selectedStart']['verdict'] for a in r['results'] if a.get('conclusion',{}).get('type')=='EXACT_MODELED_DUAL_DISTANCE_QUERY'}
d29={'authority':'reported current output pins only, manifest pending at review','gateway':H((d/'gateway.mjs').read_bytes()),'response':H((d/'response.json').read_bytes()),'exercise':H((d/'exercise-1.json').read_bytes()),'requests':len(r['results']),'admission_status':dict(Counter(x['status'] for x in r['results'])),'selected_model_verdicts':answers,'controls':len(e['controls']),'repeat_bytes_match':True}
print(json.dumps({'sol2':s2,'sol1':s1,'driver29':d29},indent=2,sort_keys=True))
