"""Pinned source-fragment evidence (Wave). No Qt/app/Cargo/network."""
import hashlib,os,re,subprocess
from pathlib import Path
ROOT=Path(os.getenv('WAVE_ROOT','/Users/g4i/lab/wave'))
PINS={
 'rs':('crates/echo-domain/src/adjustment.rs','dff1e23cfd84003daa0311263b3739bba980aca5e6670b54ad7650604f66219f'),
 'session':('crates/echo-desktop-bridge/src/session.rs','ba4ddffbe887f46a6c2e62263bea5b764626a05b99341a6c6cc5105b2d0f4fb3'),
 'ffi':('crates/echo-desktop-bridge/src/lib.rs','5d9fc3e9b46d933607d6a1a4916ae706b7c33f22d16f3a99aa0b886f913196bd'),
 'back':('apps/desktop/src/desktop_backend.cpp','66cde16ada8f44550d5ae2dfdeba250fcd4203354df21ecf8a4c77cace6ec860'),
 'qml':('apps/desktop/src/playback_adjustment_projection.cpp','8f639649d76d9e3075308a52c11f3230951578343c3296470688eb070c37b232'),
 'engine':('cpp/echo-audio/src/adjustment.cpp','e1ca536083e5b26eb4c5209b6d5725d93caee1c5834c8d50441ca2997c4b9889'),
 'type':('cpp/echo-audio/include/echo/audio/adjustment.hpp','4862f26a327e4c9cb7629835eb12cb7bfa00fc58c63acc072751725fe8061b16'),
 'processing':('cpp/echo-audio/src/effect_processing_chain.cpp','963f26885f6cefa7fd8bf6941abeb3838c1dfd21bb6c5ff7905cfb6c615fd334')
}
H=lambda b:hashlib.sha256(b).hexdigest()
def ck(x,m='invariant'):
 if not x:raise ValueError(m)
def snapshots():
 d={}
 for key,(f,h) in PINS.items():
  data=(ROOT/f).read_bytes();ck(H(data)==h,'drift: '+f);d[key]=data.decode()
 return d
def block(s,start):
 ck(s.count(start)==1,'missing/ambiguous '+start)
 i=s.index(start);j=s.index('{',i)+1;n=1;k=j
 while n and k<len(s):
  n+=(s[k]=='{')-(s[k]=='}');k+=1
 ck(n==0,'braces')
 return s[i:k]
def run(c,p,**kw):return subprocess.run(c,cwd=p,check=True,timeout=50,**kw)
def native(p,inputs):
 d=snapshots();sp={}
 def save(k,s,t):
  text=d[s];ck(text.count(t)==1,'not unique '+k);i=text.index(t)
  sp[k]={'file':PINS[s][0],'lines':[text[:i].count('\n')+1,text[:i+len(t)].count('\n')+1],'sha256':H(t.encode())}
  return t
 def b(k,s,start):return save(k,s,block(d[s],start))
 def inner(k,outer,start):return save(k,'rs',block(outer,start))
 def r(k,s,pat):
  hits=re.findall(pat,d[s],re.M);ck(len(hits)==1,'pattern '+pat)
  return save(k,s,hits[0])
 # Source definitions exactly, removing only non-semantic derive/serde attrs; no unsafe enum cast.
 en=b('rust.enum','rs','pub enum EffectNodeKind {')
 struct=b('rust.chain','rs','pub struct EffectChain {')
 rsconst=r('rust.n','rs',r'pub const EFFECT_NODE_COUNT: usize = \d+;')
 stdcount=r('rust.standard-n','rs',r'const STANDARD_EFFECT_NODE_COUNT: u8 = \d+;')
 impl=b('rust.enum-impl','rs','impl EffectNodeKind {');wire=inner('rust.wire-value',impl,'pub const fn wire_value(self) -> u8')
 decode=inner('rust.from-wire-value',impl,'pub const fn from_wire_value(value: u8)')
 impl=b('rust.chain-impl','rs','impl EffectChain {');chain=[inner('rust.'+n,impl,s) for n,s in [('standard','pub const fn standard() -> Self'),('from-active','pub fn from_active_nodes('),('prefix','pub fn nodes(&self)'),('valid','pub const fn is_valid(self) -> bool')]]
 validate=b('rust.validation','rs','const fn valid_effect_chain(')
 serr1=b('rust.enum-error-display','rs','impl std::fmt::Display for EffectNodeKindValueError')
 serr2=b('rust.chain-error-display','rs','impl std::fmt::Display for EffectChainError')
 projection=b('rust.to-wire','session','fn effect_chain_wire(')
 restore=b('rust.from-wire','session','fn effect_chain_from_wire(')
 old=b('rust.serde-postparse','rs',"impl<'de> Deserialize<'de> for EffectChain")
 ffi=b('ffi.schema','ffi','struct AssetAdjustmentWire {')
 ck('effect_chain: Vec<u8>,' in ffi)
 # Stored raw struct deserialization source is pinned, only the full typed validity rule
 # is executed. Legacy prefixes, serde parsing and JSON are outside the source probe.
 rust='''use std::io::{self, BufRead};
 struct SessionError {message:String}
 mod echo_domain { use std::fmt;\n'''+rsconst+'\n'+stdcount+'\n#[repr(u8)] #[derive(Debug,Clone,Copy,PartialEq,Eq)] '+en+'\n'+'''#[derive(Debug,Clone,Copy)] pub struct EffectNodeKindValueError;
 #[derive(Debug,Clone,Copy)] pub struct EffectChainError;\n'''+serr1+'\n'+serr2+'\nimpl EffectNodeKind{'+wire+decode+'}\n#[derive(Debug,Clone,Copy,PartialEq,Eq)] '+struct+'\nimpl EffectChain{'+''.join(chain)+'''pub fn fixture(nodes:[EffectNodeKind;EFFECT_NODE_COUNT],active_count:u8)->Self{Self{nodes,active_count}}
 pub fn all_fields(&self)->([EffectNodeKind;EFFECT_NODE_COUNT],u8){(self.nodes,self.active_count)}
 }\n'''+validate+'}\n'+projection+'\n'+restore+r"""
 fn out(chain:echo_domain::EffectChain)->String{
   let (ns,n)=chain.all_fields();
   let all=ns.iter().map(|x|x.wire_value().to_string()).collect::<Vec<_>>().join(",");
   let pr=effect_chain_wire(chain).iter().map(|x|x.to_string()).collect::<Vec<_>>().join(",");
   format!("OK:{}:{}:{}",n,all,pr)
 }
 fn restore(v:&[u8])->String{match effect_chain_from_wire(v){
 Ok(c)=>out(c),
 Err(e)=>format!("ERR:{}",if e.message.starts_with("effect node kind"){"enum"}else if e.message.starts_with("effect chain must"){"shape"}else{"unexpected"})}}
 fn main(){for row in io::stdin().lock().lines(){let row=row.unwrap();let mut s=row.split_whitespace();let tag=s.next().unwrap();
 let vals=s.map(|x|x.parse::<i32>().unwrap()).collect::<Vec<_>>();
 if tag=="P"{if vals.iter().any(|&x|!(0..=255).contains(&x)){println!("NA");continue}
 println!("{}",restore(&vals.iter().map(|&v|v as u8).collect::<Vec<_>>()));}
 else{assert_eq!(vals.len(),23);let count=vals[0] as u8;
 let parsed=vals[1..].iter().map(|&v|echo_domain::EffectNodeKind::from_wire_value(v as u8)).collect::<Result<Vec<_>,_>>();
 match parsed{Err(_)=>println!("NA"),Ok(ns)=>{
 let c=echo_domain::EffectChain::fixture(ns.try_into().unwrap(),count);
 if !c.is_valid(){println!("ERR:storage");continue}
 // Actual Rust wire projection and reconstruction, not invoking nodes() on invalid storage.
 let pr=effect_chain_wire(c); println!("{}|RAW:{}",restore(&pr),pr.iter().map(|x|x.to_string()).collect::<Vec<_>>().join(","));
 }}}
 }}
 """
 ct=b('cpp.enum','type','enum class EffectNodeKind : std::uint8_t')
 cnum=r('cpp.n','type',r'inline constexpr std::size_t kEffectNodeCount = \d+;')
 cs=b('cpp.projection-type','qml','struct EffectChainProjection {')+';'
 cproj=b('cpp.import-qml','qml','std::optional<EffectChainProjection> effectChainFromQml(')
 cv=b('cpp.engine-validator','engine','bool valid_effect_chain(')
 to=b('cpp.wire-from-qml','back','bool appendEffectChain(')
 frm=b('cpp.qml-from-wire','back','QVariantList effectChainForQml(')
 # Source evidence engine checks prefix and copies entire physical array. Do not claim all DSP
 # behavior invariant from this excerpt; only independently verified local prefix predicates.
 ck('if (!valid_effect_chain(authored.effect_chain, authored.effect_chain_count))' in d['engine'])
 ck('effect_chain_count_ = authored.effect_chain_count;' in d['engine'])
 ck('for (std::size_t node_index = 0; node_index + 1 < node_count_; ++node_index)' in d['processing'])
 ck('if (!appendEffectChain(effectChain, adjustment.effect_chain)) {' in d['back'])
 ck('echo::desktop::AssetAdjustmentWire adjustment;' in d['back'])
 cpp='''#include <array>
 #include <cstdint>
 #include <vector>
 #include <optional>
 #include <iostream>
 #include <sstream>
 #include <string>
 #include <cassert>
 #include <cstddef>
 using qsizetype=std::ptrdiff_t;
 struct QVariant{ int value; QVariant(int v):value(v){} int toInt()const{return value;} };
 struct QVariantList:std::vector<QVariant>{ bool isEmpty()const{return empty();} void append(QVariant v){push_back(v);} };
 namespace rust{template<class T> using Vec=std::vector<T>;}
 namespace echo::audio{\n'''+cnum+'\n'+ct+';\n'+cv+'}\n'+cs+to+frm+cproj+r"""
 template<class T> void list(const T &v){bool first=true;for(auto x:v){if(!first)std::cout<<",";first=false;std::cout<<static_cast<int>(x);}}
 void projection(const QVariantList &q){
 auto t=effectChainFromQml(q);if(!t){std::cout<<"ERR:shape";return;}
 std::cout<<"OK:"<<int(t->active_count)<<":";list(t->nodes);std::cout<<":";
 for(unsigned i=0;i<t->active_count;++i){if(i)std::cout<<",";std::cout<<static_cast<int>(t->nodes[i]);}
 }
 int main(){std::string row;while(std::getline(std::cin,row)){std::istringstream s(row);char tag;s>>tag;std::vector<int> v;int x;while(s>>x)v.push_back(x);
 if(tag=='P'){QVariantList q;for(int i:v)q.append(i);projection(q);
 // Actual append method can return false after writing a prefix. This is an ordered local write.
 for(int init: {0,1}){rust::Vec<std::uint8_t> dest;if(init)dest.push_back(22);
 bool ok=appendEffectChain(q,dest);std::cout<<"|"<<ok<<":";list(dest);
 if(ok&&!init){auto back=effectChainForQml(dest);assert(back.size()==q.size());for(size_t j=0;j<q.size();++j)assert(back[j].toInt()==q[j].toInt());}
 }
 std::cout<<"\n";
 }else{assert(v.size()==23);using namespace echo::audio;std::array<EffectNodeKind,kEffectNodeCount> raw{};
 for(size_t i=0;i<raw.size();++i)raw[i]=static_cast<EffectNodeKind>(v[i+1]);size_t k=static_cast<unsigned>(v[0]);
 if(!valid_effect_chain(raw,k)){std::cout<<"ERR:engine\n";continue;}
 QVariantList q;for(size_t j=0;j<k;++j)q.append(static_cast<int>(raw[j]));projection(q);std::cout<<"\n";
 }}
 }
 """
 # Native code has no actual Qt or CXX; typed integer QVariants and owned Vec substitute precisely
 # the admitted operations. Return status and local destination prefix are explicitly observed.
 p='.' if p is None else p
 for name,s in [('probe.rs',rust),('probe.cpp',cpp)]:(p/name).write_text(s)
 run(['rustc','--edition=2021','-Awarnings','-C','debuginfo=0','probe.rs','-o','rs-probe'],p)
 run(['clang++','-std=c++20','-w','-O0','probe.cpp','-o','cc-probe'],p)
 runs=[run(['./'+x],p,input=inputs,capture_output=True,text=True).stdout for x in ['rs-probe','cc-probe']]
 ck(d==snapshots(),'source changed during replay')
 return runs,{'source_files':PINS,'spans':sp,'generated_source_sha256':{f:H((p/f).read_bytes()) for f in ['probe.rs','probe.cpp']},'native_rows_sha256':{x:H(s.encode()) for x,s in zip(('rust','cpp'),runs)},'input_sha256':H(inputs.encode()),'tools':[run(['rustc','--version'],p,capture_output=True,text=True).stdout.strip(),run(['clang++','--version'],p,capture_output=True,text=True).stdout.splitlines()[0]]}
