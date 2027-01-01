"""Deterministic fixture recipes. Default generates only bounded tiny inputs."""
import argparse,hashlib,json,random,struct
from pathlib import Path
R=Path(__file__).resolve().parent
def u32(x):return struct.pack('<I',x)
def u64(x):return struct.pack('<Q',x)
def sha(x):return hashlib.sha256(x).hexdigest()
def rows(n,shape,d,seed):
 r=random.Random(seed)
 if shape=='empty':return [[] for _ in range(n)]
 if shape=='ring':return [[(i+1)%n] for i in range(n)]
 if shape=='random':return [sorted(r.sample(range(n),min(d,n))) for _ in range(n)]
 if shape=='clique-block':return [list(range(i//d*d,min((i//d+1)*d,n))) for i in range(n)]
 if shape=='band':return [[(i+j)%n for j in range(1,min(d,n)+1)] for i in range(n)]
 if shape=='mixed':return [([] if i%5==0 else [i,(i+1)%n,(i+1)%n]) for i in range(n)]
 raise ValueError(shape)
def power_bytes(adj,k,goal):
 n=len(adj);assert n>0;limbs=[]
 while k:limbs.append(k&((1<<64)-1));k>>=64
 out=bytearray(b'SBSPOW01'+u32(n)+u32(len(limbs)))
 for x in limbs:out+=u64(x)
 for row in adj:
  out+=u32(len(row))
  for j in row:out+=u32(j)
 for i in range((n+63)//64):out+=u64(sum(1<<(j-i*64) for j in goal if i*64<=j<(i+1)*64))
 return bytes(out)
def region_graph(n,a,f,seed,missing=False):
 rng=random.Random(seed);ids=['s'+str(i) for i in range(n)];actions=['a'+str(i) for i in range(a)]
 states=[];normalized=[]
 for i in range(n):
  fields={f'f{j}':(i>>j)&1 for j in range(f)}
  es=[];nr=[]
  for j,ac in enumerate(actions):
   if missing and (i+j)%17==0:
    nr.append((2,0xffffffff));continue
   if (i==n-1 and j==0) or (i%31==7 and j==a-1):kind=1;to=0xffffffff
   elif (i==n//2 and j==0) or (i%47==13 and j==a-1):kind=2;to=0xffffffff
   else:
    kind=0;to=(i+1+j)%n if j<3 else rng.randrange(n)
   e={'action':ac,'kind':['pass','bad','unknown'][kind]}
   if kind==0:e['to']=ids[to]
   es.append(e);nr.append((kind,to))
  states.append({'id':ids[i],'fields':fields,'edges':es});normalized.append(nr)
 g={'identity':f'synthetic-{n}-{a}-{f}-{seed}','actions':actions,'states':states};q={'horizon':15,'observe':['f0'] if f else []}
 out=bytearray(b'SBSDST01'+u32(n)+u32(a))
 for rr in normalized:
  for kind,to in rr:out+=bytes([kind])+u32(to)
 return bytes(out),{'graph':g,'query':q}
SMALL_POWER=[
 ('empty-id',1,'empty',0,0,1),('empty-step',1,'empty',0,5,2),
 ('duplicates-missing',6,'mixed',0,3,3),('small-random',11,'random',4,17,7),
 ('word-boundary',65,'ring',1,5,9),('wide-mixed',70,'mixed',0,3,10),
 ('huge-exponent',9,'random',3,(1<<130)+17,11),
 ('small-block-cache',18,'clique-block',6,17,12)]
SMALL_DIST=[('distance-small',9,3,2,1,True),('distance-64',64,4,3,2,False)]
PERF_POWER=[]
for n in (64,256,1024):
 PERF_POWER += [(f'perf-ring-{n}',n,'ring',1,17,17),(f'perf-sparse-{n}',n,'random',4,17,19),
                (f'perf-dense-{n}',n,'random',max(1,n//4),17,23),
                (f'perf-block-{n}',n,'clique-block',max(1,n//8),17,29)]
PERF_POWER += [('perf-horizon-64',64,'random',4,(1<<40)+17,31),
               ('perf-horizon-256',256,'random',4,(1<<40)+17,31),
               ('perf-band-256',256,'band',96,17,33)]
PERF_DIST=[('perf-distance-512',512,16,4,7,False),('perf-distance-4096',4096,8,2,9,True)]
PERF_REGION=[('perf-region-256-f2',256,8,2,11,False),('perf-region-256-f6',256,8,6,11,False),('perf-region-256-f10',256,8,10,11,False),('perf-region-1024-f6',1024,8,6,13,False)]
def gen(where,pows,dists,profiles):
 where.mkdir(exist_ok=True);out=[]
 for name,n,shape,d,k,seed in pows:
  adj=rows(n,shape,d,seed);goal=[i for i in range(n) if i%5==1 or i==n-1];b=power_bytes(adj,k,goal)
  (where/(name+'.bin')).write_bytes(b);out.append({'name':name,'kind':'power','n':n,'shape':shape,'actual_edges':sum(map(len,adj)),'length_decimal':str(k),'products':max(k.bit_length()-1,0)+k.bit_count(),'input_sha256':sha(b),'input_bytes':len(b)})
 for name,n,a,f,seed,m in dists+profiles:
  b,g=region_graph(n,a,f,seed,m);(where/(name+'.bin')).write_bytes(b);j=json.dumps(g,sort_keys=True,separators=(',',':')).encode();(where/(name+'.json')).write_bytes(j)
  out.append({'name':name,'kind':'region' if (name,n,a,f,seed,m) in profiles else 'distance','n':n,'actions':a,'fields':f,'masks':2**f,'input_sha256':sha(b),'input_bytes':len(b),'graph_sha256':sha(j)})
 (where/'MANIFEST.json').write_text(json.dumps(out,sort_keys=True,indent=2)+'\n')
 return out
def main():
 p=argparse.ArgumentParser();p.add_argument('--perf',action='store_true',help='only after explicit window');p.add_argument('--describe',action='store_true');p.add_argument('--case',action='append',default=[]);x=p.parse_args()
 if x.describe:
  print(json.dumps({'small_power':SMALL_POWER,'small_distance':SMALL_DIST,'perf_power':PERF_POWER,'perf_distance':PERF_DIST,'perf_region':PERF_REGION},indent=2));return
 def selected(a):return [v for v in a if not x.case or any(k in v[0] for k in x.case)]
 print(json.dumps(gen(R/('fixtures-perf' if x.perf else 'fixtures-small'),selected(PERF_POWER if x.perf else SMALL_POWER),selected(PERF_DIST if x.perf else SMALL_DIST),selected(PERF_REGION if x.perf else [])),indent=2))
if __name__=='__main__':main()
