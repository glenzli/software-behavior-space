"""Exact isolated Wave C++ append and Rust import source adapter, synthetic link."""
import hashlib,os,sys,json,itertools,subprocess,tempfile,copy
from pathlib import Path
from collections import Counter
LAB=Path(os.getenv('SBS_LAB','/Users/g4i/lab'));ARC=LAB/'code-formalization/experiments/observation-certificates'
B=ARC/'boundary-compose';C=ARC/'common-evaluability'
PINFILES={str(B/'native.py'):'55004b92e94053bef099ddd009cdb2b54d9586459b48a408816759c0938d0aa0',str(B/'bil.py'):'60f52d399cbfbb2dc58101da045fd77ec06583118767eb1d91a0b27aa4d90e54',
 str(B/'results.json'):'f99c9afd4ed21cccd588a03978f7ce6450184ab3af5f97d9e481675286d58060',
 str(C/'core.py'):'5bb230231968e915452bf322f4ddc52d9720f7018af140d70a6450e57ef869b4'}
for p,h in PINFILES.items():
 if hashlib.sha256(Path(p).read_bytes()).hexdigest()!=h:raise RuntimeError('accepted prior drift '+p)
sys.path.insert(0,str(B));sys.path.insert(0,str(C))
from core import digest,H,require,Refused,Issuer
from native import native,snapshots,block,PINS
import bil
from link import qualify,compose,fibers,Stage,verify,serial,admit_query
STD=tuple(range(22));MASTER=4
ALPH=(-1,0,1,3,4,22,255)
def good(q):return 1<=len(q)<=22 and q[-1]==4 and all(x in STD for x in q) and len(q)==len(set(q))
def canon(q):
 require(good(q),'active list invalid');return len(q),q+tuple(x for x in STD if x not in q)
def fixture():
 q=sorted({t for n in range(4) for t in itertools.product(ALPH,repeat=n)})
 v=[t for t in q if good(t)];d=sorted([(),*v]);require(len(q)==400 and len(v)==10 and len(d)==11,'fixture count')
 return d,q,v
def append(d,q,facet):
 if facet=='fresh_guard' and d:return False,d,()
 if not 1<=len(q)<=22 or q[-1]!=4:return False,d,()
 seen=set();events=[]
 for x in q:
  if x not in STD or x in seen:return False,d+tuple(z for _,z in events),tuple(events)
  seen.add(x);events.append(('local_append',x))
 return True,d+q,tuple(events)
def rust(z):
 if any(x not in STD for x in z):return bil.Outcome('RustEnum')
 if not good(z):return bil.Outcome('RustShape')
 return bil.Outcome('VALUE',canon(z))
DPORT={'schema':'SBS.BIL.SourcePair.1','fields':['retained owned local Vec<u8> empty or previously complete valid active list','new exact integer QVariant-like list'],'ownership':'ordinary local fresh/retained vector, no aliases/concurrency','scope':'fixture q length<=3 alphabet [-1,0,1,3,4,22,255], retained d from fixture valid complete lists or empty'}
WIRE={'schema':'SBS.BIL.WireBytes.1','value':'entire owned post-destination Vec<u8> sequence (not newly appended block)','element':'u8 exact 0..255','mapping':'explicit synthetic borrow of complete Vec as Rust &[u8], order and length identity; no CXX ABI or product caller proof','ownership':'source local vector observed through explicit synthetic feed, no external events'}
OUT={'schema':'SBS.BIL.EffectChainPhysical.1','value':'(active_count in 1..22, 22 known enum entries reconstructed in canonical order)','observation':'Rust returned owner + active prefix; no DSP effects'}
def cpp_native(p,dq,source,facet):
 body=block(source,'bool appendEffectChain(')
 if facet=='fresh_guard':
  at='rust::Vec<std::uint8_t>& destination) {'
  require(body.count(at)==1,'controlled source injection target')
  body=body.replace(at,at+'\n    if (!destination.empty()) { return false; }')
 else:require(facet=='actual','source facet')
 code='''#include <array>
 #include <cstdint>
 #include <vector>
 #include <iostream>
 #include <sstream>
 #include <string>
 #include <cstddef>
 using qsizetype=std::ptrdiff_t;
 struct QVariant{int v; int toInt()const{return v;}};
 struct QVariantList:std::vector<QVariant>{bool isEmpty()const{return empty();}};
 namespace rust{template<class T>using Vec=std::vector<T>;}
 namespace echo::audio{inline constexpr std::size_t kEffectNodeCount=22;}
 '''+body+'''
 int main(){std::string s;while(std::getline(std::cin,s)){std::istringstream in(s);int n,x;in>>n;rust::Vec<std::uint8_t> dest;while(n--){in>>x;dest.push_back(static_cast<std::uint8_t>(x));}
 QVariantList q;while(in>>x)q.push_back(QVariant{x});bool ok=appendEffectChain(q,dest);std::cout<<ok<<":";bool first=true;for(auto y:dest){if(!first)std::cout<<",";first=false;std::cout<<int(y);}std::cout<<"\\n";}}
 '''
 file=facet+'.cpp';exe=facet+'-cpp';(p/file).write_text(code)
 subprocess.run(['clang++','-std=c++20','-O0',file,'-o',exe],cwd=p,check=True,timeout=30,capture_output=True)
 inp=''.join(' '.join(map(str,(len(d),*d,*q)))+'\n' for d,q in dq)
 out=subprocess.run([str(p/exe)],cwd=p,input=inp,check=True,timeout=20,capture_output=True,text=True).stdout
 lines=out.splitlines();require(len(lines)==len(dq),'C++ native row count')
 for (d,q),line in zip(dq,lines):
  ok,post,j=append(d,q,facet)
  require(line==str(int(ok))+':'+','.join(map(str,post)),'C++ source/native disagreement')
 return {'method_sha256':H(body.encode()),'generated_source_sha256':H(code.encode()),'native_stream_sha256':H(out.encode()),'input_sha256':H(inp.encode()),'native_rows':len(dq)}
def produce(issuer):
 d,q,v=fixture();pairs=[(x,w) for x in d for w in q];extra=[((0,),(4,)),((4,),(4,))]
 src=snapshots();original=Path(B/'results.json');old=json.loads(original.read_text())
 require(old['evidence']['source_files']=={k:list(x) for k,x in PINS.items()},'prior source qualification')
 domain=sorted({append(x,w,'actual')[1] for x,w in pairs if append(x,w,'actual')[0]})
 require(len(domain)==110 and all(append(x,w,'fresh_guard')[1] in domain for x,w in pairs if append(x,w,'fresh_guard')[0]),'downstream image/subset')
 with tempfile.TemporaryDirectory(prefix='sbs-wave-composed-support-') as tmp:
  p=Path(tmp)
  # Existing registered source adapter constructs actual Rust decoder, constructor,
  # field/wire observation and full canonical reconstruction from pinned spans.
  inp=''.join('P '+' '.join(map(str,z))+'\n' for z in domain)
  (rs,unused_cpp),sealed=native(p,inp)
  actual=cpp_native(p,pairs+extra,src['back'],'actual')
  require(actual['method_sha256']==old['evidence']['spans']['cpp.wire-from-qml']['sha256'],'accepted C++ body span drift')
  mutant=cpp_native(p,pairs,src['back'],'fresh_guard')
  lines=rs.splitlines();require(len(lines)==len(domain),'Rust native row count')
  for z,line in zip(domain,lines):
   r=rust(z)
   if r.tag=='VALUE':
    k,a=r.value;expected=f'OK:{k}:'+','.join(map(str,a))+':'+','.join(map(str,a[:k]))
   else:expected='ERR:enum' if r.tag=='RustEnum' else 'ERR:shape'
   require(line==expected,'Rust exact source/native disagreement')
 require(src==snapshots(),'source drift mid-replay')
 # The source local journal is derived from actual sequential push loop, with
 # ordinary vector/no allocation failure admission, not a timestamp observation.
 first={};pairset=set(pairs)
 for facet,e in [('actual',actual),('fresh_guard',mutant)]:
  rows={}
  for x,w in pairs:
   ok,z,j=append(x,w,facet)
   rows[x,w]=bil.Outcome('VALUE',z,j) if ok else bil.Outcome('CppReject',(),j)
  R=bil.Relation('Wave C++ append '+facet,digest(DPORT),digest(WIRE),rows,lambda x:x in pairset,
    lambda z:isinstance(z,tuple) and all(type(y) is int and 0<=y<=255 for y in z),frozenset({'CppReject'}))
  # Normalize basis of each separately qualified C++ facet.
  basis={'facet':facet,'source_file_sha256':PINS['back'][1],'prior_certificate_sha256':PINFILES[str(B/'results.json')],
     'native':e,'proved_effect':'ordered local append loop; no external journal, no mutation of retained prefix; terminal may retain prefix journal',
     'scope':'integer-only QVariant and ordinary isolated owned vector; no Qt coercion, allocation failure, real caller lifetime or durable effects'}
  first[facet]=qualify(issuer,R,DPORT,WIRE,basis,pairs)
 rr={z:rust(z) for z in domain}
 R=bil.Relation('Wave Rust actual wire import',digest(WIRE),digest(OUT),rr,lambda z:isinstance(z,tuple) and all(type(x) is int and 0<=x<=255 for x in z),
   lambda y:isinstance(y,tuple) and len(y)==2 and y==canon(y[1][:y[0]]),frozenset({'RustEnum','RustShape'}))
 rb={'facet':'actual Rust source, unchanged for both links','source_pins':{k:PINS[k][1] for k in ('session','rs','ffi')},'prior_certificate_sha256':PINFILES[str(B/'results.json')],
   'native_stream_sha256':sealed['native_rows_sha256']['rust'],'generated_source_sha256':sealed['generated_source_sha256']['probe.rs'],'native_rows':len(domain),
   'typed_input':'complete owned post-vector bytes as borrowed slice; explicit native-list test, not ABI',
   'native_runs':1,'scope':'actual source constructor and canonical physical record + active prefix; no serde/DSP app'}
 second=qualify(issuer,R,WIRE,OUT,rb,domain)
 # Native extra broad-context pair is outside the initial valid-prior scope;
 # Rust image rows already admitted independently (0,4 and 4,4).
 require(not good(extra[0][0]) and good(extra[1][0]),'scope weakening')
 broad=[]
 for x,w in extra:
  ok,z,j=append(x,w,'actual');require(ok and z in rr,'extra actual stage')
  broad.append({'initial':x,'request':w,'local_accepted':ok,'journal':j,'post_destination':z,'rust':rr[z].tag})
 require(broad[0]['rust']=='VALUE' and broad[1]['rust']=='RustShape','extra bit outside scope false')
 # Caller source lexical evidence, not complete runtime proof.
 back=src['back'];require('echo::desktop::AssetAdjustmentWire adjustment;' in back and 'if (!appendEffectChain(effectChain, adjustment.effect_chain)) {' in back,'actual caller guard drift')
 return first,second,broad,{'prior_archive_pins':PINFILES,'source_pins':PINS,'prior_accepted_native_spans':sealed['spans'],
     'actual_caller_lexical_note':'new AssetAdjustmentWire local + guard on rejected append; actual default ownership/ABI/real producer-consumer scheduling not proved here; retained nonempty scope synthetic only'}
