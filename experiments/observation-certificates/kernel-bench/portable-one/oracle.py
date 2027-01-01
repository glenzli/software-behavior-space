"""Independent exact verification. Power uses column-transpose composition
and MSB exponentiation (not source's cached LSB row union). Distances use
Bellman/strict decrease certificate, not the source's reverse BFS.
"""
import hashlib,struct,sys,json
from pathlib import Path
def need(b,m):
 if not b:raise ValueError(m)
class Reader:
 def __init__(self,b):self.b=b;self.i=0
 def take(self,n):
  z=self.i+n;need(z<=len(self.b),'truncated');v=self.b[self.i:z];self.i=z;return v
 def u32(self):return struct.unpack('<I',self.take(4))[0]
 def i32(self):return struct.unpack('<i',self.take(4))[0]
 def u64(self):return struct.unpack('<Q',self.take(8))[0]
 def end(self):need(self.i==len(self.b),'trailing bytes')
def parse_power(r):
 n,e=r.u32(),r.u32();need(1<=n<=2048 and e<=16,'admitted envelope')
 limbs=[r.u64() for _ in range(e)];need(not limbs or limbs[-1]!=0,'exponent canonical')
 length=sum(x<<(64*i) for i,x in enumerate(limbs));base=[]
 for _ in range(n):
  d=r.u32();adj=[r.u32() for _ in range(d)];need(all(j<n for j in adj),'edge')
  base.append(sum(1<<j for j in set(adj)))
 w=(n+63)//64;g=sum(r.u64()<<(64*i) for i in range(w));need(g>>n==0,'goal padding');r.end()
 return n,length,base,g
def col_comp(a,b,n):
 # Independent Boolean product: transpose right and test row/column
 # intersection for every target. No caching of source union algorithm.
 columns=[0]*n
 for i,row in enumerate(b):
  x=row
  while x:
   low=x&-x;j=low.bit_length()-1;columns[j]|=1<<i;x^=low
 return [sum(1<<j for j,c in enumerate(columns) if x&c) for x in a]
def expected_power(base,k,n):
 if not k:return [1<<i for i in range(n)]
 # Leading 1 means start at base. Scan the other bits MSB first, unlike source.
 r=list(base)
 for bit in bin(k)[3:]:
  r=col_comp(r,r,n)
  if bit=='1':r=col_comp(r,base,n)
 return r
def power_verify(p,out):
 n,k,base,g=parse_power(p);w=(n+63)//64;r=Reader(out)
 need(r.take(8)==b'SBSRES01','result magic');need(r.u32()==n and r.u32()==w,'result dimension')
 prod=r.u32();need(prod==max(k.bit_length()-1,0)+k.bit_count(),'product count');need(r.u32()==0,'reserved')
 actual=[sum(r.u64()<<(64*j) for j in range(w)) for _ in range(n)]
 need(all(x>>n==0 for x in actual),'matrix padding')
 labels=list(r.take(n));r.end()
 expected=expected_power(base,k,n)
 need(actual==expected,'matrix divergence')
 exp=[4 if not x else (int(bool(x&g))|int(not(x&~g))<<1) for x in expected]
 need(labels==exp,'predecessor labels divergence')
 return {'kind':'power','n':n,'length_decimal':str(k),'products':prod,'reachable_entries':sum(x.bit_count() for x in expected),'labels_counts':{str(i):labels.count(i) for i in (0,1,2,3,4)},'matrix_exact':True}
def parse_dist(r):
 n,a=r.u32(),r.u32();need(1<=n<=10000 and 1<=a<=128 and n*a<=400000,'budget')
 rows=[]
 for _ in range(n):
  es=[]
  for j in range(a):
   kind=r.take(1)[0];to=r.u32();need(kind in (0,1,2) and (to<n if kind==0 else to==0xffffffff),'edge');es.append((kind,to))
  rows.append(es)
 r.end();return n,a,rows
def dist_verify(p,out):
 n,a,rows=parse_dist(p);r=Reader(out);need(r.take(8)==b'SBSDRO01' and r.u32()==n,'distance output header')
 vals=[tuple(r.i32() for k in range(4)) for i in range(n)];r.end()
 for k,terminal in ((0,1),(2,2)):
  d=[x[k] for x in vals];f=[x[k+1] for x in vals]
  for i,edges in enumerate(rows):
   need(0<=d[i]<=n,'distance range')
   costs=[1 if kind==terminal else d[to]+1 if kind==0 and d[to]>0 else 0 for kind,to in edges]
   finite=[x for x in costs if x>0];best=min(finite,default=0)
   need(d[i]==best,'Bellman mismatch')
   first=next((j for j,e in enumerate(costs) if e==best and best>0),-1)
   need(f[i]==first,'first witness action')
 # Bellman+strict descent proves exact minimum path to terminal; zero
 # closure proves unreachable, independently of the implementation BFS.
 return {'kind':'distance','n':n,'actions':a,'reachable_bad':sum(x[0]>0 for x in vals),'reachable_unknown':sum(x[2]>0 for x in vals),'bellman_closed_exact':True}
def verify(i,o):
 p=Reader(i);magic=p.take(8)
 result=power_verify(p,o) if magic==b'SBSPOW01' else dist_verify(p,o) if magic==b'SBSDST01' else None
 need(result is not None,'input magic')
 return {**result,'input_sha256':hashlib.sha256(i).hexdigest(),'output_sha256':hashlib.sha256(o).hexdigest()}
if __name__=='__main__':print(json.dumps(verify(Path(sys.argv[1]).read_bytes(),Path(sys.argv[2]).read_bytes()),sort_keys=True))
