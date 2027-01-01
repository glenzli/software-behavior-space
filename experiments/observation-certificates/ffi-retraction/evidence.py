"""Construct non-app native probes from pinned local source spans. No network/deps."""
import hashlib,json,os,pathlib,re,subprocess
from pathlib import Path
H=lambda b:hashlib.sha256(b).hexdigest()
ROOT=Path(os.getenv('SHADOW_ROOT','/Users/g4i/lab/shadow'))
ARC=Path(os.getenv('SBS_CERT_ROOT','/Users/g4i/lab/code-formalization/experiments/observation-certificates'))
PINS={
 'rs':('crates/shadow-domain/src/recipe/raw_foundation_denoise.rs','f151dd4a960c2879a9abb07b1143e15372155014611c97a929c8a645a8017177'),
 'ffi':('crates/shadow-desktop-bridge/src/recipe_v1/ffi_adapter.rs','c40146780ab667a3fa799b2243761eee2ba9d48a2a1d8cb1752e60deb4c996a9'),
 'ft':('crates/shadow-desktop-bridge/src/lib.rs','a022f7e0cc7c655b9f8954487d4436b1b9fbd437100205eec6be68c5af8d2ce7'),
 'cc':('apps/desktop/src/backend/edit_settings_projection.cpp','8478d572d14096f36ff3fe3aa27e486402d50f5d1b5fe0a537c6a28c00bce597'),
 'ct':('apps/desktop/src/backend/edit_types.hpp','d2803663d703ebc1119e52e4251dcf0d3afc9b96c568a6dde7581ed17b6ef56e'),
 'gate':('apps/desktop/src/edit_preview_contract.hpp','6838e1cf54a05c396ec044a948f6ead1ec4604b9a5c537905e8f2848867e4b7b'),
 'caller':('apps/desktop/src/edit_detail_render_controller.cpp','5a1b270c7dd64ddadd0fa160e18a9fea16b08fd23dd2456ec67a7e0c9d838ffe'),
 'r15':('rust-fresh/results.json','a8814cec619f3228d22ff07b61e0b891049f04ca0a15112196e30488539c5915'),
 'c13':('cpp-fresh/results.json','2b40593392a510d303c1142ac54a1f6e0d1c8a03d49d1fdc0b85187fc9c058d5')
}
class Bad(Exception):pass
def ck(cond,msg='check failed'):
 if not cond: raise Bad(msg)
def one(s,pat):
 matches=list(re.finditer(pat,s,re.M|re.S))
 ck(len(matches)==1,'not unique: '+pat)
 return matches[0].group()
def block(s,start):
 ck(s.count(start)==1,'not unique: '+start)
 i=s.index(start); j=s.index('{',i); n=1;k=j+1
 while n and k<len(s):
  n+=(s[k]=='{')-(s[k]=='}'); k+=1
 ck(n==0,'brace');return s[i:k]
def run(c,wd,**kw):
 return subprocess.run(c,cwd=wd,check=True,timeout=45,**kw)
F=['present','enabled','bypassed','model','amount_percent']
def snapshots():
 d={}
 for k,(f,h) in PINS.items():
  b=((ARC if k in ('r15','c13') else ROOT)/f).read_bytes()
  ck(H(b)==h,'source pin drift '+f)
  d[k]=b.decode()
 return d
def build(out):
 d=snapshots(); spans={}
 def save(k,src,sub):
  s=d[src];ck(s.count(sub)==1,'ambiguous '+k);i=s.index(sub)
  spans[k]=dict(file=PINS[src][0],lines=[s[:i].count('\n')+1,s[:i+len(sub)].count('\n')+1],sha256=H(sub.encode()))
  return sub
 def b(k,key,start):return save(k,key,block(d[key],start))
 def r(k,key,pat):return save(k,key,one(d[key],pat))
 # Prior rustc/MIR and Clang evidence at same source bytes; these independently
 # justify one setter and the Boolean gate, not the entire FFI.
 ar=json.loads(d['r15'])['variants']['live']; ac=json.loads(d['c13'])['variants']['fresh_live']
 ck(ar['source_identity']['source_sha256']==PINS['rs'][1] and ac['source_identity']['file_sha256']==PINS['gate'][1])
 fields=ar['source_identity']['storage_ast']['record']['fields']
 ck({x['name']:x['type'] for x in fields}==dict(present='bool',enabled='bool',bypassed='bool',model='RawFoundationDenoiseModel',amount_percent='u8'))
 ck(ar['source_identity']['storage_ast']['model']['variants'][0]['name']=='RawNindPublicBayerRelease5_6_0')
 struct='#[derive(Clone,Copy)] struct RawFoundationDenoise{'+','.join(x['name']+':'+x['type'] for x in fields)+'}'
 typ=b('ffi-field-schema','ft','struct FfiPhotoFoundationSettings {')
 ft={k:one(typ,r'(?m)^\s*raw_ai_denoise_'+k+r': (bool|u8),').strip() for k in F}
 ck([ft[k].split(': ')[1].rstrip(',') for k in F]==['bool','bool','bool','u8','u8'])
 pubft='mod ffi { #[derive(Clone,Copy)] pub struct FfiPhotoFoundationSettings { '+''.join('pub '+ft[k] for k in F)+' } }'
 rr=d['rs']; methods=[]
 for name in ('added','with_enabled','with_bypassed','with_present','is_present','is_enabled','is_bypassed','model','amount_percent','is_effective','with_amount_percent'):
  kw='pub fn ' if name=='with_amount_percent' else 'pub const fn '
  methods.append(b('rs.'+name,'rs',kw+name+'('))
 v='RawFoundationDenoiseModel::RawNindPublicBayerRelease5_6_0'
 perc=r('full-amount','rs',r'pub const RAW_FOUNDATION_DENOISE_FULL_AMOUNT_PERCENT: u8 = \d+;')
 modelval=r('wire-model', 'ffi',r'const RAW_AI_DENOISE_MODEL_RAWNIND_PUBLIC_BAYER_RELEASE_5_6_0: u8 = \d+;')
 dec=b('wire->rust order','ffi','fn raw_ai_denoise_from_ffi('); encode=b('rust->ffi outer context','ffi','pub(crate) fn ffi_photo_foundation_settings(')
 model=save('rust->wire model','ffi',one(encode,r'let raw_ai_denoise_model = match raw_ai_denoise.model\(\) \{.*?^    \};'))
 ef=save('rust->wire fields','ffi',one(encode,r'raw_ai_denoise_present: raw_ai_denoise.is_present\(\),.*?raw_ai_denoise_amount_percent: raw_ai_denoise.amount_percent\(\),'))
 enc='fn encode(raw_ai_denoise: RawFoundationDenoise)->ffi::FfiPhotoFoundationSettings{'+model+' ffi::FfiPhotoFoundationSettings{'+ef+'}}'
 head="""use std::io::{self,Write}; #[derive(Clone,Copy,Debug)] enum RawFoundationDenoiseModel { RawNindPublicBayerRelease5_6_0 }
 enum RecipeValidationError { InvalidRawFoundationDenoiseAmount(u8) }
 enum E{Model,Amount} type AnyResult<T>=Result<T,E>; trait Context<T>{fn context(self,s:&str)->AnyResult<T>;}
 impl<T> Context<T> for Result<T,RecipeValidationError>{fn context(self,_:&str)->AnyResult<T>{self.map_err(|x|match x {RecipeValidationError::InvalidRawFoundationDenoiseAmount(_value)=>E::Amount})}}
 macro_rules! bail{($msg:literal)=>{return Err(E::Model)}}
 """
 # Neutral field/terminal tags: invalid-model=1, invalid-amount=2. The display text,
 # anyhow chains, unrelated foundation fields and panic behavior are not observed.
 foot="""
 fn wire(s:u8,m:u8,a:u8)->ffi::FfiPhotoFoundationSettings{ ffi::FfiPhotoFoundationSettings{
 raw_ai_denoise_present:s&4!=0,raw_ai_denoise_enabled:s&2!=0,raw_ai_denoise_bypassed:s&1!=0,raw_ai_denoise_model:m,raw_ai_denoise_amount_percent:a}}
 fn state(s:u8,a:u8)->RawFoundationDenoise{RawFoundationDenoise{present:s&4!=0,enabled:s&2!=0,bypassed:s&1!=0,model:RawFoundationDenoiseModel::RawNindPublicBayerRelease5_6_0,amount_percent:a}}
 fn code(p:bool,e:bool,b:bool)->u8{(p as u8)*4+(e as u8)*2+(b as u8)}
 fn emit(buf:&mut Vec<u8>,n:RawFoundationDenoise){
 let w=encode(n);
 buf.extend_from_slice(&[0,code(n.present,n.enabled,n.bypassed),code(w.raw_ai_denoise_present,w.raw_ai_denoise_enabled,w.raw_ai_denoise_bypassed),w.raw_ai_denoise_model,w.raw_ai_denoise_amount_percent,n.is_effective() as u8]);
 }
 fn main(){let mut out=Vec::new();
 // Legal API construction, independent of arbitrary-physical-record harness seeds.
 let z=RawFoundationDenoise::added(RawFoundationDenoiseModel::RawNindPublicBayerRelease5_6_0)
     .with_enabled(true).with_amount_percent(0).ok().expect("valid amount");
 assert!(z.is_present() && z.is_enabled() && !z.is_bypassed() && z.amount_percent()==0 && !z.is_effective());

 // D, E, getter and policy observation on every byte-typed wire input.
 for s in 0..8 {for m in 0..=255 {for a in 0..=255 {
 match raw_ai_denoise_from_ffi(&wire(s,m,a)){ Ok(n)=>emit(&mut out,n),Err(E::Model)=>out.push(1),Err(E::Amount)=>out.push(2)}
 }}}
 // Inspect direct E even on physical records that no successful D produces.
 for s in 0..8{for a in 0..=255{emit(&mut out,state(s,a))}}
 // Every canonical source state, every API action including every u8 amount.
 for s in 0..8{if s!=0 && s<4{continue}
 for a in 0..=100{let n=state(s,a);
 for k in 0u16..262{
 let next=match k {0|1=>Ok(n.with_present(k==1)),2|3=>Ok(n.with_enabled(k==3)),4|5=>Ok(n.with_bypassed(k==5)),_=>n.with_amount_percent((k-6) as u8)};
 match next{Ok(v)=>emit(&mut out,v),Err(_)=>out.push(2)}
 }}}
 io::stdout().write_all(&out).unwrap();}
 """
 rs=head+pubft+struct+'\n'+perc+'\n'+modelval+'\nimpl RawFoundationDenoise{\n'+'\n'.join(methods)+'\n}\n'+dec+'\n'+enc+foot
 turn=['.with_present(foundation.raw_ai_denoise_present)','.with_enabled(foundation.raw_ai_denoise_enabled)','.with_bypassed(foundation.raw_ai_denoise_bypassed)']
 order='\n        '.join(turn);ck(rs.count(order)==1)
 rs2=rs.replace(order,'\n        '.join(turn[1:]+turn[:1]))
 # Important: copied field wiring is only the five named fields; not ABI or arbitrary caller behavior.
 ct=b('cpp-record','ct','struct RawAiDenoise final {')
 gate=b('cpp-gate','gate','[[nodiscard]] constexpr bool edit_detail_admits_idle_warmup(')
 ui='!edit_detail_admits_idle_warmup(\n            raw_ai_denoise.present,\n            raw_ai_denoise.enabled,\n            raw_ai_denoise.bypassed\n        )'
 for k in ('scheduleDetailWarmup','startDetailWarmup'):
  text=b('caller.'+k,'caller','void EditController::'+k+'()')
  ck(text.count(ui)==1 and 'const auto& raw_ai_denoise = grade_stack_.raw_ai_denoise;' in text)
 to=save('cpp->wire','cc',one(d['cc'],r'settings.raw_ai_denoise_present = source.raw_ai_denoise.present;.*?settings.raw_ai_denoise_amount_percent = source.raw_ai_denoise.amount_percent;'))
 back=save('wire->cpp','cc',one(d['cc'],r'result.raw_ai_denoise = \{\s*\.present = source.foundation.raw_ai_denoise_present,.*?^    \};'))
 cpp='#include <cstdint>\n#include <cstdio>\n'+gate+'\nstruct BackendGradeStack final {'+ct+' raw_ai_denoise;};\nstruct F {'+''.join(('bool' if i<3 else 'std::uint8_t')+' raw_ai_denoise_'+k+';' for i,k in enumerate(F))+'}; struct S{F foundation;};\nF send(const BackendGradeStack& source){F settings{};'+to+' return settings;} BackendGradeStack recv(const S& source){BackendGradeStack result{};'+back+'return result;}\n'
 cpp+="""
 int main(){unsigned total=0;for(unsigned s=0;s<8;++s){for(unsigned m=0;m<256;++m){for(unsigned a=0;a<256;++a){
 BackendGradeStack orig{};orig.raw_ai_denoise={bool(s&4),bool(s&2),bool(s&1),static_cast<std::uint8_t>(m),static_cast<std::uint8_t>(a)};
 auto f=send(orig);auto v=orig.raw_ai_denoise;
 if(f.raw_ai_denoise_present!=v.present||f.raw_ai_denoise_enabled!=v.enabled||f.raw_ai_denoise_bypassed!=v.bypassed||f.raw_ai_denoise_model!=m||f.raw_ai_denoise_amount_percent!=a)return 2;
 auto dst=recv(S{f}).raw_ai_denoise;if(!(dst==v))return 3;++total;
 }}std::printf("%d",int(edit_detail_admits_idle_warmup(bool(s&4),bool(s&2),bool(s&1))));}std::printf(" %u\\n",total);}
 """
 for f,t in [('probe.rs',rs),('reordered.rs',rs2),('probe.cpp',cpp)]: (out/f).write_text(t)
 for f in ('probe','reordered'):
  run(['rustc','--edition=2021','-Awarnings','-C','debuginfo=0',f+'.rs','-o',f+'-rs'],out)
  with (out/(f+'.bin')).open('wb') as dst:run(['./'+f+'-rs'],out,stdout=dst)
 run(['clang++','-std=c++20','-O0','probe.cpp','-o','cc-probe'],out)
 cppout=run(['./cc-probe'],out,capture_output=True,text=True).stdout.strip().split()
 ck(len(cppout)==2 and cppout[1]=='524288')
 ck(d==snapshots(),'pinned source changed during evidence collection')
 return d,spans,cppout
