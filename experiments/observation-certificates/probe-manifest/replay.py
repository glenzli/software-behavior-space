"""Source-side adapter independently replays only the manifest cases."""
import copy,hashlib,json,os,subprocess,tempfile
from pathlib import Path
from provenance import *
from plan import plan
def run(cmd,p,**kw):return subprocess.run(cmd,cwd=p,timeout=45,check=True,**kw)
def canonical_json(x):return json.dumps(x,sort_keys=True,separators=(',',':')).encode()
def build_adapter_source(verified,old,new):
 require(verified.count(old)==1,'sealed extraction hook changed');return verified.replace(old,new)
def execute_adapter(src,name):
 # Only our previous reviewed/archive-pinned extraction scripts, never content supplied
 # by untrusted code or raw model response. Byte-checked before controlled harness replacement.
 ns={'__name__':name}
 exec(compile(src,name,'exec'),ns)
 return ns
def shadow(p,wire,controller,files):
 src=files['shadow/native-adapter']
 # Reuse exact checked extraction and omit its old enumeration/compile block. Replace only
 # native harness, not product code or sealed source pin validation.
 old=""" for f in ('probe','reordered'):
  run(['rustc','--edition=2021','-Awarnings','-C','debuginfo=0',f+'.rs','-o',f+'-rs'],out)"""
 new=""" ck(d==snapshots(),'pinned source changed')
 return d,spans
 for f in ('probe','reordered'):
  run(['rustc','--edition=2021','-Awarnings','-C','debuginfo=0',f+'.rs','-o',f+'-rs'],out)"""
 ns=execute_adapter(build_adapter_source(src,old,new),'shadow_extraction')
 # Make local root relocation possible without changing the accepted source pins.
 ns['ROOT']=LAB/'shadow';ns['ARC']=ARC
 d,sp=ns['build'](p)
 r=(p/'probe.rs').read_text().split('fn main(){',1)[0]+r"""
 fn main(){use std::io::BufRead;for row in io::stdin().lock().lines(){
  let v=row.unwrap().split_whitespace().map(|x|x.parse::<u8>().unwrap()).collect::<Vec<_>>();
  assert_eq!(v.len(),5);
  let s=4*v[0]+2*v[1]+v[2];
  match raw_ai_denoise_from_ffi(&wire(s,v[3],v[4])){
   Ok(n)=>{let mut out=Vec::new();emit(&mut out,n);println!("{}",out.iter().map(|x|x.to_string()).collect::<Vec<_>>().join(","));},
   Err(E::Model)=>println!("model"),Err(E::Amount)=>println!("amount")
  }
 }}
 """
 # Actual setter plus exact prior independent C++ gate and projection fragments.
 setter=block(files['shadow/source-setter'],'void EditController::setFoundationAiDenoiseAmount(')
 c=(p/'probe.cpp').read_text().split('int main(){',1)[0]
 c+='#include <iostream>\n#define QStringLiteral(x) x\n'
 c+=r"""
 class EditController{
 public:
 bool active_=false,locked_=false;
 BackendGradeStack grade_stack_{},saved_before_{},entered_{};
 int hook_calls=0;
 bool interactionLocked()const{return locked_;}
 void rawDenoiseEdited(const char* key,const BackendGradeStack& before){
   if(std::string(key)!="amount") std::exit(2);
   ++hook_calls;saved_before_=before;entered_=grade_stack_;
 }
 void setFoundationAiDenoiseAmount(const int);
 };
 """
 c+=setter+r"""
 int bits(const BackendGradeStack &x){const auto&v=x.raw_ai_denoise;return 4*int(v.present)+2*int(v.enabled)+int(v.bypassed);}
 int main(){char tag;
 while(std::cin>>tag){
  if(tag=='W'){int p,e,b,m,a;std::cin>>p>>e>>b>>m>>a;
   // cpp source gate observes the raw caller projection without canonicalizing.
   BackendGradeStack x{};x.raw_ai_denoise={bool(p),bool(e),bool(b),static_cast<std::uint8_t>(m),static_cast<std::uint8_t>(a)};
   auto f=send(x);auto y=recv(S{f});
   if(!(x.raw_ai_denoise==y.raw_ai_denoise))return 3;
   std::cout<<int(edit_detail_admits_idle_warmup(p,e,b))<<"\n";
  }else{
   int s,old,amount,active,locked;std::cin>>s>>old>>amount>>active>>locked;EditController c;
   c.active_=bool(active);c.locked_=bool(locked);
   c.grade_stack_.raw_ai_denoise={bool(s&4),bool(s&2),bool(s&1),0,static_cast<std::uint8_t>(old)};
   c.setFoundationAiDenoiseAmount(amount);
   const auto &v=c.grade_stack_.raw_ai_denoise;
   if(c.hook_calls && !(c.entered_.raw_ai_denoise==v))return 4;
   std::cout<<bits(c.grade_stack_)<<","<<int(v.amount_percent)<<","<<c.hook_calls<<",";
   if(c.hook_calls){std::cout<<bits(c.saved_before_)<<","<<int(c.saved_before_.raw_ai_denoise.amount_percent);}else std::cout<<"-1,-1";
   std::cout<<","<<int(edit_detail_admits_idle_warmup(v.present,v.enabled,v.bypassed))<<"\n";
  }
 }}
 """
 (p/'target.rs').write_text(r);(p/'target.cpp').write_text(c)
 run(['rustc','--edition=2021','-Awarnings','-C','debuginfo=0','target.rs','-o','target-rs'],p)
 run(['clang++','-std=c++20','-w','-O0','target.cpp','-o','target-cc'],p)
 def line(v):return ' '.join(map(str,v))
 ri=''.join(line(v)+'\n' for v in wire)
 ci=''.join('W '+line(v)+'\n' for v in wire)+''.join('C '+line(v)+'\n' for v in controller)
 rr=run(['./target-rs'],p,input=ri,text=True,capture_output=True).stdout.splitlines()
 cc=run(['./target-cc'],p,input=ci,text=True,capture_output=True).stdout.splitlines()
 require(d==ns['snapshots'](),'Shadow source changed')
 return rr,cc[:len(wire)],cc[len(wire):],{'generated':{'rs':sha(r.encode()),'cpp':sha(c.encode())},'fragments':sp,'native_streams':{'rs':sha( ('\n'.join(rr)+'\n').encode()),'cpp':sha(('\n'.join(cc)+'\n').encode())}}
def wave(p,rows,files):
 src=files['wave/native-adapter'];ns=execute_adapter(src,'wave_extraction');ns['ROOT']=LAB/'wave'
 def line(tag,r):return tag+' '+' '.join(map(str,r))+'\n'
 inp=''.join(line(tag,row) for tag,row in rows)
 (r,c),e=ns['native'](p,inp)
 # Independently exercise actual caller early-return guard on these selected list probes.
 # Destination local and warning observable; suffix sentinel intentionally marks only entry
 # into a modeled *later continuation*, not actual session save nor whole-app execution.
 base=(p/'probe.cpp').read_text().split('int main(){',1)[0]
 guard=block(files['wave/caller'],'if (!appendEffectChain(effectChain, adjustment.effect_chain))')
 code=base+r"""
 namespace echo::desktop {struct AssetAdjustmentWire{ rust::Vec<std::uint8_t> effect_chain;};}
 int warnings=0,continued=0;
 void qWarning(const char* text){if(std::string(text)!="effect chain is outside the supported contract")std::exit(5);++warnings;}
 bool probe_caller(const QVariantList& effectChain){
 echo::desktop::AssetAdjustmentWire adjustment;
 """+guard+r"""
 ++continued;return true;
 }
 int main(){std::string row;while(std::getline(std::cin,row)){
 std::istringstream s(row);int v;QVariantList q;while(s>>v)q.append(v);
 warnings=continued=0;bool b=probe_caller(q);
 std::cout<<int(b)<<","<<warnings<<","<<continued<<"\n";
 }}
 """
 # The exact warning text is pinned below directly by source block.
 require('qWarning("effect chain is outside the supported contract")' in guard,'new caller message')
 (p/'caller.cpp').write_text(code)
 run(['clang++','-std=c++20','-w','-O0','caller.cpp','-o','caller'],p)
 pr=[row for tag,row in rows if tag=='P']
 got=run(['./caller'],p,input=''.join(' '.join(map(str,v))+'\n' for v in pr),capture_output=True,text=True).stdout.splitlines()
 return r.splitlines(),c.splitlines(),got,{**e,'caller_generated':sha(code.encode()),'caller_stream':sha(('\n'.join(got)+'\n').encode())}
def accept_manifest(m):
 # Independent admission: exactly regenerate the typed, pinned probe plan before native execution;
 # validator refuses stale dependency, changed guard/query, unsupported tuple, nonminimal pair.
 # The actual native replay and observation checks below do not call the minimizer.
 require(canonical_json(m)==canonical_json(plan()),'manifest schema/guard/pin/candidate/minimality drift')
 # Independent executable tuple layout checks before native lowering.
 limits={'bool01':(0,1),'u3':(0,7),'u8':(0,255),'i32':(-2**31,2**31-1),'stable_enum_0_21':(0,21)}
 def typed(v,t):
  lo,hi=limits[t];return type(v) is int and lo<=v<=hi
 for c in m['cases']:
  schema=m['typed_ports'][c['port']]
  for row in c['minimal_pair']:
   layout=schema['layout']
   if layout=='tuple':require(len(row)==len(schema['fields']) and all(typed(v,t) for v,(_,t) in zip(row,schema['fields'])),'wrong typed tuple')
   elif layout=='count_then_array':require(len(row)==1+schema['length'] and typed(row[0],schema['count']) and all(typed(x,schema['element']) for x in row[1:]),'wrong typed array')
   elif layout=='list':require(len(row)<=schema['max_len'] and all(typed(x,schema['element']) for x in row),'wrong typed list')
   else:raise ValueError('unknown layout')
def replay(m):
 accept_manifest(m);files=all_pins();by={c['id']:c for c in m['cases']}
 get=lambda q:by[q]['minimal_pair']
 w1=get('shadow-raw-vs-return');w3=get('shadow-reject-priority');ctrl=get('shadow-zero-controller');controls=m['controller_controls']
 f1=get('wave-original-validity');f2=get('wave-whole-tail-canonicality');p1=get('wave-reject-local-prefix')
 # Add independent model probe for actual immediate controller output of both slider extrema.
 rwire=w1+w3+[[1,1,0,0,x[2]] for x in ctrl]
 wcoords=[('F',x) for x in f1+f2]+[('P',x) for x in p1]
 with tempfile.TemporaryDirectory(prefix='sbs-pair-replay-') as tmp:
  s=Path(tmp)/'shadow';s.mkdir();w=Path(tmp)/'wave';w.mkdir()
  sr,sc,sctrl,sseal=shadow(s,rwire,ctrl+controls,files)
  wr,wc,wcaller,wseal=wave(w,wcoords,files)
 require(all_pins()==files,'extra source changed during probes')
 result={}
 def decode(s):
  v=tuple(map(int,s.split(',')));require(len(v)==6 and v[0]==0,'wrong native row')
  return v[1:]
 require(len(sr)==len(sc)==6 and len(sctrl)==8,'Shadow probe cardinality')
 a,b=map(decode,sr[:2]);require(a==b and a==(6,6,0,1,1) and sc[:2]==['1','0'],'raw witness')
 result['shadow-raw-vs-return']={'native_wire_outputs':sr[:2],'native_raw_gates':sc[:2],'verified_same_normalized_record':True}
 require(sr[2:4]==['model','amount'],'model-before-amount two-reject distinction')
 result['shadow-reject-priority']={'native_terminals':sr[2:4],'both_reject':True}
 z=[decode(x) for x in sr[4:6]];require(z==[(6,6,0,1,1),(6,6,0,0,0)],'amount runtime scope')
 require(sctrl[:2]==['6,1,1,6,100,0','6,0,1,6,100,0'],'actual source setter/hook-entry pair')
 require(sctrl[2:]==['6,100,0,-1,-1,0','6,100,0,-1,-1,0','6,100,0,-1,-1,0','6,100,0,-1,-1,0','6,100,0,-1,-1,0','2,100,0,-1,-1,1'],'guard controls')
 result['shadow-zero-controller']={'rust_native_results':sr[4:6],'controller_immediate_native_results':sctrl[:2],'controller_guard_controls':sctrl[2:],'prehook_and_not_full_runtime':True}
 require(len(wr)==len(wc)==6 and len(wcaller)==2,'Wave probe cardinality')
 require(wc[0]==wc[1]==wc[2]==wc[3] and wc[0].startswith('OK:1:4,0,1,'),'same C++ canonical image')
 require(wr[0].startswith('OK:') and wr[1]=='ERR:storage','native strict differs')
 require(wr[2]==wr[3]==wr[0] and f2[0]!=f2[1],'native physical tail erased')
 result['wave-original-validity']={'native_rust':wr[:2],'native_cpp':wc[:2],'same_image_different_terminal':True}
 result['wave-whole-tail-canonicality']={'native_rust':wr[2:4],'native_cpp':wc[2:4],'raw_distinct':True}
 require(wr[4:]==['ERR:shape']*2 and wc[4:]==['ERR:shape|0:3,4|0:22,3,4','ERR:shape|0:3|0:22,3'],'native rejection effect')
 require(wcaller==['0,1,0']*2,'caller early rejection warning/no continuation')
 result['wave-reject-local-prefix']={'native_rust':wr[4:],'native_cpp':wc[4:],'native_caller_guard':wcaller,'same_caller_status_warning_no_suffix':True}
 neg={}
 for name,modify in [('stale_pin',lambda t:t['prior_seals'].update(shadow='bad')),('changed_guard',lambda t:t['cases'][0].update(guard='all universally')),('not-a-distinguishing_pair',lambda t:t['cases'][4].update(minimal_pair=[t['cases'][4]['minimal_pair'][0]]*2)),('scope_upgrade',lambda t:t.update(not_proof_obligations=[]))]:
  v=copy.deepcopy(m);modify(v)
  try:accept_manifest(v)
  except ValueError:neg[name]='refused before native compilation'
  else:raise ValueError('bad accepted '+name)
 return {'manifest_sha256':sha(canonical_json(m)),'selected_pairs':len(by),'primary_points':12,'native_source_setter_guard_controls':len(controls),'strengthened_scope':['Shadow zero amount is admitted by actual QML integer range and isolated C++ source setter under active/unlocked/present; flags preserved and actual edited-hook called with prior amount at immediate entry; same gate and distinct actual Rust effective result','Wave actual caller guard emits same warning and exits before modeled later continuation on both duplicate-prefix witnesses; confirms specified early-return boundary, not complete save transaction'],'remains_unknown':m['not_proof_obligations'],'replay_results':result,'evidence':{'shadow':sseal,'wave':wseal},'negative_controls':neg}
if __name__=='__main__':
 m=json.load(open(Path(__file__).with_name('manifest.json')));print(json.dumps(replay(m),indent=2,sort_keys=True))
