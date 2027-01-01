"""Source-specific adapter: qualified finite owned setter relation, no app build.
Macro environment is separately declared, not reverse-engineered UI behavior.
"""
import json, hashlib, os, re, subprocess, tempfile, sys
from pathlib import Path
LAB=Path(os.getenv('SBS_LAB','/Users/g4i/lab')); ARC=LAB/'code-formalization/experiments/observation-certificates'
COMMON=ARC/'common-evaluability'
# The prior envelope is part of the trusted checker, not untrusted evidence.
for path,h in [('core.py','5bb230231968e915452bf322f4ddc52d9720f7018af140d70a6450e57ef869b4'),('families.py','0e2b1e7a778bf480ab2bd12228e48358eee2bdfa0570b272c82e353f57b5f59d')]:
 if hashlib.sha256((COMMON/path).read_bytes()).hexdigest()!=h:raise RuntimeError('accepted checker drift '+path)
sys.path.insert(0,str(COMMON))
from core import H,digest,require,Refused,Issuer,validate
from families import rust_adapter
PINS={
 'source':(LAB/'shadow/crates/shadow-domain/src/recipe/raw_foundation_denoise.rs','f151dd4a960c2879a9abb07b1143e15372155014611c97a929c8a645a8017177'),
 'common':(COMMON/'results.json','b8c2a8e47ead40e57a2dd7e47074a36f0411a21e75a1e241141da862377feee9'),
 'common-core':(COMMON/'core.py','5bb230231968e915452bf322f4ddc52d9720f7018af140d70a6450e57ef869b4'),
 'common-families':(COMMON/'families.py','0e2b1e7a778bf480ab2bd12228e48358eee2bdfa0570b272c82e353f57b5f59d'),
 'ffi-proof':(ARC/'ffi-retraction/results.json','c07a8a1f0f482ddfa812f82c4db5d1b78a61fc446cab6b25d456317283f670b5'),
 'rust-proof':(ARC/'rust-frame-proof/results.json','253f00012342a9a200e81a7f10c7253d14e120f6a9be7be25bc6fb4e88391a3d'),
 'rust-fresh':(ARC/'rust-fresh/results.json','a8814cec619f3228d22ff07b61e0b891049f04ca0a15112196e30488539c5915')
}
FIELDS=['present','enabled','bypassed']
ACTIONS=['present0','present1','enabled0','enabled1','bypassed0','bypassed1','increment_one']
MODEL='RawNindPublicBayerRelease5_6_0'
def read_all():
 d={}
 for k,(p,h) in PINS.items():
  b=p.read_bytes();require(H(b)==h,'source or prior certificate changed '+k);d[k]=b.decode()
 return d
def block(s,start):
 require(s.count(start)==1,'ambiguous source block '+start);i=s.index(start);j=s.index('{',i);n=1;k=j+1
 while n and k<len(s):
  n+=(s[k]=='{')-(s[k]=='}');k+=1
 require(n==0,'source brace');return s[i:k]
def tok(s):
 return re.findall(r'[A-Za-z_]\w*|[0-9]+|[^\s]',s)
def parse_bool(s,field):
 # This is a bounded recognized grammar, not a general Rust parser.
 h='pub const fn with_'+field+'(mut self, '+field+': bool) -> Self'
 t=tok(s);prefix=tok(h+'{')
 require(t[:len(prefix)]==prefix,'unsupported signature');t=t[len(prefix):]
 i=0
 def take(x=None):
  nonlocal i
  require(i<len(t),'unexpected eof');v=t[i];i+=1
  if x is not None:require(v==x,'expected '+x+' got '+v)
  return v
 def actions(until,top=False):
  a=[]
  while i<len(t) and t[i]!=until:
   first=take()
   if first=='if':
    neg=t[i]=='!'
    if neg:take('!')
    take(field);take('{');child=actions('}');take('}')
    a.append(['if_arg',not neg,child])
   elif first=='self':
    if top and t[i]==until:a.append(['return_owner']);break
    take('.');f=take();take('=');v=take();take(';')
    require(f in FIELDS and v in [field,'true','false'],'unknown write or value')
    a.append(['set',f,['arg'] if v==field else ['literal',v=='true']])
   else:raise Refused('unsupported token '+first)
  return a
 ast=actions('}',True);take('}');require(i==len(t) and ast[-1]==['return_owner'],'unsupported tail')
 return ast
def execute(ast,s,arg):
 st={x:bool(s&k) for x,k in zip(FIELDS,(4,2,1))};journal=[]
 def ev(xs):
  for x in xs:
   if x[0]=='return_owner':continue
   if x[0]=='set':st[x[1]]=arg if x[2]==['arg'] else x[2][1];journal.append(x[1])
   elif x[0]=='if_arg':
    if arg==x[1]:ev(x[2])
   else:raise Refused('IR operation')
 ev(ast)
 return sum(k*st[f] for f,k in zip(FIELDS,(4,2,1))),journal
def fragments(src,facet):
 meth={x:block(src,'pub const fn with_'+x+'(') for x in FIELDS}
 if facet=='drop_enabled':
  target='            self.enabled = false;\n';require(meth['present'].count(target)==1)
  meth['present']=meth['present'].replace(target,'')
 elif facet!='actual':raise Refused('source facet')
 full=next(l for l in src.splitlines() if l.startswith('pub const RAW_FOUNDATION_DENOISE_FULL_AMOUNT_PERCENT:'))
 require(tok(full)==tok('pub const RAW_FOUNDATION_DENOISE_FULL_AMOUNT_PERCENT: u8 = 100;'),'amount bound drift')
 amt=block(src,'pub fn with_amount_percent(')
 require(tok(amt)==tok('''pub fn with_amount_percent(mut self, amount_percent: u8,) -> Result<Self, RecipeValidationError> {
 if amount_percent > RAW_FOUNDATION_DENOISE_FULL_AMOUNT_PERCENT { return Err(RecipeValidationError::InvalidRawFoundationDenoiseAmount(amount_percent,)); }
 self.amount_percent = amount_percent; Ok(self) }'''),'unsupported amount relation')
 absent=block(src,'pub const fn absent(')
 require(tok(absent)==tok('''pub const fn absent() -> Self { Self { present: false, bypassed: false, enabled: false, model: RawFoundationDenoiseModel::RawNindPublicBayerRelease5_6_0, amount_percent: RAW_FOUNDATION_DENOISE_FULL_AMOUNT_PERCENT, } }'''),'constructor drift')
 return {**meth,'amount':amt,'absent':absent,'full':full}
def relation(frags):
 ast={x:parse_bool(frags[x],x) for x in FIELDS}
 tab={}
 for s in range(8):
  for a in range(101):
   for act in ACTIONS:
    if act=='increment_one':
     # Pure macro defined by experiment: read exact physical byte, pass a+1.
     # a<=100 proves u8 arithmetic cannot overflow; no app code macro claimed.
     assert a+1<=255
     v={'tag':'VALUE','state':[s,a+1],'external_events':[]} if a<100 else {'tag':'TERMINAL','error':'InvalidRawFoundationDenoiseAmount','amount':101,'external_events':[]}
    else:
     s2,_=execute(ast[act[:-1]],s,act[-1]=='1');v={'tag':'VALUE','state':[s2,a],'external_events':[]}
    tab[f'{s}:{a}:{act}']=v
 return ast,tab
def native(frags,edges):
 # Exact method bodies extracted above. Narrow copied type shape is independently
 # bound to accepted compiler storage AST below. No serde/other modules/app build.
 src='''use std::io::{self,Write};
 #[derive(Clone,Copy)] enum RawFoundationDenoiseModel{RawNindPublicBayerRelease5_6_0}
 enum RecipeValidationError{InvalidRawFoundationDenoiseAmount(u8)}
 #[derive(Clone,Copy)] struct RawFoundationDenoise{present:bool,enabled:bool,bypassed:bool,model:RawFoundationDenoiseModel,amount_percent:u8}
 '''+frags['full']+'\nimpl RawFoundationDenoise{\n'+'\n'.join(frags[k] for k in [*FIELDS,'amount','absent'])+'\n}\n'+'''
 fn code(v:RawFoundationDenoise)->(u8,u8){let _model=match v.model{RawFoundationDenoiseModel::RawNindPublicBayerRelease5_6_0=>0u8}; ((v.present as u8)*4+(v.enabled as u8)*2+(v.bypassed as u8),v.amount_percent)}
 fn step(v:RawFoundationDenoise,k:u8)->Result<RawFoundationDenoise,RecipeValidationError>{match k{0|1=>Ok(v.with_present(k==1)),2|3=>Ok(v.with_enabled(k==3)),4|5=>Ok(v.with_bypassed(k==5)),6=>v.with_amount_percent(v.amount_percent+1),_=>unreachable!()}}
 fn emit(out:&mut Vec<u8>,r:Result<RawFoundationDenoise,RecipeValidationError>){match r{Ok(v)=>{let (s,a)=code(v);out.extend([0,s,a]);},Err(RecipeValidationError::InvalidRawFoundationDenoiseAmount(a))=>out.extend([1,0,a])}}
 fn main(){let mut o=Vec::new();let init=RawFoundationDenoise::absent().with_amount_percent(0);emit(&mut o,init);
 for s in 0..8u8{for a in 0..=100u8{let v=RawFoundationDenoise{present:s&4!=0,enabled:s&2!=0,bypassed:s&1!=0,model:RawFoundationDenoiseModel::RawNindPublicBayerRelease5_6_0,amount_percent:a};
 for k in 0..7u8{emit(&mut o,step(v,k));}}}
 // Independent native execution of two pivotal traces from actual constructor.
 let mut cur=init.ok().unwrap();for _ in 0..100{cur=step(cur,6).ok().unwrap();}emit(&mut o,Ok(cur));emit(&mut o,step(cur,6));
 let mut cur=init.ok().unwrap();cur=step(cur,3).ok().unwrap();emit(&mut o,Ok(cur));emit(&mut o,step(cur,0));
 io::stdout().write_all(&o).unwrap();}
 '''
 # Need Result value reusable for two traces; the source error enum is representably copyable in this harness.
 src=src.replace('enum RecipeValidationError','#[derive(Clone,Copy)] enum RecipeValidationError')
 with tempfile.TemporaryDirectory(prefix='sbs-bounded-native-') as tmp:
  p=Path(tmp);(p/'probe.rs').write_text(src)
  subprocess.run(['rustc','--edition=2024','-C','opt-level=1','probe.rs','-o','probe'],cwd=p,check=True,timeout=30,capture_output=True)
  data=subprocess.run([str(p/'probe')],cwd=p,check=True,timeout=15,capture_output=True).stdout
 require(data[:3]==bytes([0,0,0]),'constructor initial native mismatch')
 i=3
 for s in range(8):
  for a in range(101):
   for act in ACTIONS:
    v=edges[f'{s}:{a}:{act}']
    exp=bytes([0,*v['state']]) if v['tag']=='VALUE' else bytes([1,0,v['amount']])
    require(data[i:i+3]==exp,'native edge mismatch');i+=3
 tail=data[i:];require(len(tail)==12,'native trace length')
 expected_last=edges['6:0:present0']['state']
 require(tail==bytes([0,0,100,1,0,101,0,6,0,0,*expected_last]),'native trace mismatch')
 return {'compiler':subprocess.run(['rustc','--version'],check=True,timeout=10,capture_output=True,text=True).stdout.strip(),'native_stream_sha256':H(data),'generated_fragment_sha256':H(src.encode()),'checked_edge_rows':len(edges),'native_constructor':[0,0,0],
   'native_increment_trace_final_and_next':[list(tail[:3]),list(tail[3:6])],
   'native_two_action_trace':[list(tail[6:9]),list(tail[9:])],
   'scope':'independent isolated copied actual source methods with exact record field shape; no ABI, serde, app runtime, caller macro or build'}
def qualified(issuer,facet):
 d=read_all();src=d['source'];f=fragments(src,facet);ast,edges=relation(f)
 ar=json.loads(d['rust-fresh']);r=ar['variants']['fixed'];fields=r['source_identity']['storage_ast']['record']['fields']
 require({x['name']:x['type'] for x in fields}=={'present':'bool','enabled':'bool','bypassed':'bool','model':'RawFoundationDenoiseModel','amount_percent':'u8'},'record shape')
 require(r['ir']['enum']['RawFoundationDenoiseModel']==[MODEL],'singleton model')
 old=json.loads(d['ffi-proof'])['canonical_api_words'];require(old['total_edges']==132310 and old['closed_value_edges']==54035,'previous accepted comprehensive canonical data')
 # Attach accepted Round8 design/refinement receipt. Revalidate with trusted adapters,
 # not loading arbitrary serialized self-sealed prior tickets.
 r8=rust_adapter(issuer,'fixed' if facet=='actual' else 'drop_enabled')
 v8=validate(issuer,r8);archived=json.loads(d['common'])['verified_scope_summaries']['rust.fixed' if facet=='actual' else 'rust.drop']
 require(v8['manifest_sha256']==archived['verified_ledger'],'prior common manifest drift')
 # Prove overlap of the prior common one-action full returned fields and current
 # relation. The new source AST itself covers all three bool setter input types
 # and the amount body. Same pre-amount frame for all 0..100, not samples.
 for s in range(8):
  p,e,b=[bool(s&k) for k in (4,2,1)]
  for act in (0,1):
   rid='p'+str(int(p))+'b'+str(int(b))+'e'+str(int(e))+'a'+str(act)
   t=next(x for x in r8['refinement_receipts'] if x['region']==rid)
   ev=issuer.evidence[t['receipt']];value=edges[f'{s}:0:present{act}']['state'][0]
   obs=ev['observed'];require(obs['post_present']==bool(value&4) and obs['post_enabled']==bool(value&2) and obs['post_bypassed']==bool(value&1) and obs['amount_frame'] and obs['model_frame'] and obs['external_effects_empty'],'prior common relation disagreement')
   require(all(edges[f'{s}:{a}:present{act}']['state']==[value,a] for a in range(101)),'amount frame')
 n=native(f,edges)
 # Independently qualify the fine-to-coarse observation map. Coarse design may
 # change its allowed outcomes, but cannot invent a different admitted observer
 # without re-qualifying the map. Presence is a *physical* member, not legacy getter.
 qualified_projection={}
 for s in range(8):
  p,e,b=[bool(s&k) for k in (4,2,1)]
  for a in range(101):
   qualified_projection[f'{s}:{a}']=f'{int(p)}:{a}' if p or (not e and not b) else None
 q={'qualification':'COMPLETE_EXACT_SCOPED_SOURCE_RELATION',
    'qualified_projection_sha256':digest(qualified_projection),
    'qualified_projection_semantics':'canonical physical record → (physical present, exact amount) iff present || (!enabled && !bypassed); outside this design domain no input map',
    'facet':facet,'source_sha256':PINS['source'][1],'method_slices_sha256':{x:H(v.encode()) for x,v in f.items()},'symbolic_ast':ast,
    'prior_common_with_present_manifest':v8['manifest_sha256'],'prior_common_source_basis':v8['basis_id'],
    'prior_common_overlap':'same 16 Boolean support regions × all 101 admitted amount frames; model singleton',
    'native':n,'pins':{k:v[1] for k,v in PINS.items()},
    'source_extraction':'recognized grammar: Boolean argument guard or negation, physical scalar field assignment, owner return; exact amount-body schema, error operand and u8 macro range. No unknown calls/effects in this cut.',
    'scope_limit':'all structurally typed physical flags, amount 0..100, singleton model; one owned synchronous return or typed terminal'}
 return q,edges
