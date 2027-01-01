import json,os,sys,shutil,subprocess,tempfile
from pathlib import Path
from lifecycle import *
LAB=Path(os.getenv('SBS_LAB','/Users/g4i/lab'))
ARC=LAB/'code-formalization/experiments/observation-certificates'
THIS=Path(__file__).resolve().parent
CAP_ARCHIVES={
 'probe-manifest/manifest.json':'a8d4d6506be64c0bbdb1e66b8e174940ab5ad0b1e8576dfac5feec3534f5199a',
 'probe-manifest/results.json':'6041779aa2fb7624f8dcf59af222867fa817dd03237aa12bc3570c40f44ab921',
 'probe-manifest/plan.py':'ca60ceb275d4d348ed3f4a938551cccc4b0b5011d80a416056f80cf5c8db148e',
 'probe-manifest/provenance.py':'d8c5742160e52c8a34ce1e22a53c50d7fc3006ea2033be00412177d93fa24245',
 'probe-manifest/replay.py':'e9f71f23396d32bf631dc6923820ddadcc3720d7d414df8bc15dfd5a17943f6e',
 'generic-query/manifest.json':'0e7b8fe2aa65f7a8924cadec16289f153f83070999495d1fc891f7fa20015223',
 'generic-query/results.json':'1bc200a66985c2f92d67713d057a258116575e564a8a0554446fce4725aaaff9',
 'paint-support/source-results.json':'a90ae7a74796219101137b1a71536f149afb056b6b449b6659a76a7d1e4842d4',
 'paint-support/domain.json':'8965322841fe7a5406a9aa56af8138d4841e4e47b5f6e6df64213611ee824029',
 'paint-support/results.json':'156627e0dca4faab69277c4c86dcc2e66b6c8d15977995c06ee8964912c18b98',
 'paint-support/source.mjs':'fa6eeed6f43e4cbd3d63aaacb2d5a85d6c28400247620e90c94708d6004c5bf6'
}
def pin(key,p,h,role):
 require(len(h)==64,'bad sha')
 return Pin(key,Path(p),h,role)
def arch_pin(path):return pin('@'+path,ARC/path,CAP_ARCHIVES[path],'archived-source/proof/adapter')
def read(p):
 b=p.path.read_bytes();require(hash_bytes(b)==p.expected,'pinned input changed '+p.key);return b
def run(c,p,**kw):return subprocess.run(c,cwd=p,check=True,timeout=45,**kw)
def load_arch(f):return json.loads(read(arch_pin(f)))
def at_path(path):return ARC/path[1:] if path.startswith('@') else LAB/path
def existing_tool(name,full=None):
 f=Path(full or shutil.which(name)).resolve();return pin('tool:'+name,f,hash_bytes(f.read_bytes()),'installed trusted tool binary lease')
def local_pins():
 return [pin('driver:'+f,THIS/f,hash_bytes((THIS/f).read_bytes()),'local checker identity') for f in ('adapters.py','lifecycle.py')]
def block(s,marker):
 require(s.count(marker)==1,'ambiguous source marker');i=s.index(marker);j=s.index('{',i)+1;n=1
 while n and j<len(s):n+=(s[j]=='{')-(s[j]=='}');j+=1
 require(n==0,'braces');return s[i:j]
@dataclass
class Context:
 prior:dict
 expected:dict
 cases:dict
 prior_module:object
 shadow_pins:tuple
 wave_pins:tuple
 shadow_files:dict
 wave_files:dict
 def fixtures(self,lane,selected):
  # New per-lane evidence, independently rerun from exact candidate inputs. The
  # archived two-lane probe file is input provenance only, not a transferred new receipt.
  cases={k:self.cases[k]['minimal_pair'] for k in selected}
  # Source files are checked lazily per lane, not eagerly during global registration.
  pins=self.shadow_pins if lane=='shadow' else self.wave_pins
  files=dict(self.shadow_files if lane=='shadow' else self.wave_files)
  for p in pins:
   if p.key.startswith(lane+'/') and p.key not in files:files[p.key]=read(p).decode()
  with tempfile.TemporaryDirectory(prefix='sbs-lifecycle-slice-') as d:
   p=Path(d)
   if lane=='shadow':
    wire=[];ctrl=[];offset={}
    for k,rows in cases.items():
     if k=='shadow-zero-controller':
      offset[k]=(len(wire),len(ctrl))
      ctrl+=rows+self.prior['controller_controls'];wire += [[1,1,0,0,r[2]] for r in rows]
     else:offset[k]=len(wire);wire+=rows
    sr,sc,sctrl,seal=self.prior_module.shadow(p,wire,ctrl,files)
    got={}
    for k,o in offset.items():
     if k=='shadow-raw-vs-return':
      got[k]={'native_wire_outputs':sr[o:o+2],'native_raw_gates':sc[o:o+2],'verified_same_normalized_record':sr[o]==sr[o+1]}
     elif k=='shadow-reject-priority':
      got[k]={'native_terminals':sr[o:o+2],'both_reject':set(sr[o:o+2])=={'model','amount'}}
     elif k=='shadow-zero-controller':
      r,c=o;got[k]={'rust_native_results':sr[r:r+2],'controller_immediate_native_results':sctrl[c:c+2],'controller_guard_controls':sctrl[c+2:c+8],'prehook_and_not_full_runtime':True}
     else:raise Invalid('unknown case')
   else:
    inp=[];offset={};pc=0
    for k,rows in cases.items():
     tag='P' if k=='wave-reject-local-prefix' else 'F'
     offset[k]=(len(inp),pc);inp += [(tag,r) for r in rows];pc+=len(rows) if tag=='P' else 0
    wr,wc,wcaller,seal=self.prior_module.wave(p,inp,files);got={}
    for k,(o,pc) in offset.items():
     r,c=wr[o:o+2],wc[o:o+2]
     if k=='wave-original-validity':got[k]={'native_rust':r,'native_cpp':c,'same_image_different_terminal':c[0]==c[1] and r[0]!=r[1]}
     elif k=='wave-whole-tail-canonicality':got[k]={'native_rust':r,'native_cpp':c,'raw_distinct':cases[k][0]!=cases[k][1]}
     elif k=='wave-reject-local-prefix':got[k]={'native_rust':r,'native_cpp':c,'native_caller_guard':wcaller[pc:pc+2],'same_caller_status_warning_no_suffix':wcaller[pc:pc+2]==['0,1,0']*2}
     else:raise Invalid('unknown case')
  return {'observations':got,'native_source_seal':seal}
 def verify(self,selected,data):
  # Independent author of chosen expectations is the previous admitted probe manifest,
  # whose witnessed rows were checked against source-side formulae and native experiments.
  require(data['observations']=={k:self.expected[k] for k in selected},'native evidence mismatch')
  require(type(data['native_source_seal']) is dict and bool(data['native_source_seal']),'missing native evidence')
def load_context():
 common=[arch_pin(k) for k in CAP_ARCHIVES if k.startswith('probe-manifest/')]
 for p in common:read(p)
 prior=load_arch('probe-manifest/manifest.json');native=load_arch('probe-manifest/results.json')
 require(hash_bytes(json_bytes(prior))==native['manifest_sha256'],'archive manifest result mismatch')
 expected=native['replay_results'];cases={x['id']:x for x in prior['cases']}
 # Import our own, reviewed, pinned private code from earlier publication. No new
 # code downloaded nor app import. Disable cache files in shared checkout.
 sys.dont_write_bytecode=True; sys.path.insert(0,str(ARC/'probe-manifest'))
 try:import replay as mod
 finally:sys.path.remove(str(ARC/'probe-manifest'))
 module_paths={'replay.py':mod.__file__}
 require(Path(mod.__file__).resolve()==(ARC/'probe-manifest/replay.py').resolve(),'wrong module identity')
 per={};files={}
 for lane in ('shadow','wave'):
  pins=[];f={}
  for k,(path,h) in prior['source_pins'].items():
   if k.startswith(lane+'/') and '/test-' not in k:
    p=pin(k,at_path(path),h,'prior source candidate input' if path.startswith('@') else 'source facet')
    pins.append(p)
    if path.startswith('@'):f[k]=read(p).decode()
  proof=json.loads(f[lane+'/accepted-proof'])
  for k,(path,h) in proof['evidence']['source_files'].items():
   p=pin(lane+':'+k,(ARC if path.endswith('results.json') and lane=='shadow' else LAB/lane)/path,h,'transitive prior source/IR pin')
   pins.append(p)
  per[lane]=tuple(common+local_pins()+pins);files[lane]=f
 # Explicitly include the actual tool executables, while TCB is trusted local toolchain, not
 # authenticated loader/sysroot/environment closure; compiler qualification at execution below.
 sysroot=run(['rustc','--print','sysroot'],THIS,capture_output=True,text=True).stdout.strip()
 rust=existing_tool('rustc-real',Path(sysroot)/'bin/rustc')
 clang_path=run(['xcrun','--find','clang++'],THIS,capture_output=True,text=True).stdout.strip()
 clang=existing_tool('clang-real',clang_path)
 for l in per:per[l]=per[l]+(rust,clang)
 return Context(prior,expected,cases,mod,per['shadow'],per['wave'],files['shadow'],files['wave'])
# Distinct TS qualified adapter. No generic TS execution: exact preceding AST checker is
# reused, only final fixture loop replaced by chosen typed source records.
PAINT_POINTS=[['ABSENT',1,1],['UNDEF',1,1]]
def paint_adapter():
 pins=[arch_pin(f) for f in CAP_ARCHIVES if f.startswith('paint-support/')]
 geo=pin('paint:geometry',LAB/'paint/src/editor/geometry.ts','52f0cb30a751dcbff05d702f8651060833f93302cd877d83f6c93c8eb43e4769','source facet')
 ts=pin('tool:ts',LAB/'storybook-co-editor/app/node_modules/typescript/lib/typescript.js','569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39','compiler bytes')
 pins+=local_pins()+[geo,ts,existing_tool('node')]
 proof=load_arch('paint-support/source-results.json');result=load_arch('paint-support/results.json')
 require(result['source_certificate_sha256']==CAP_ARCHIVES['paint-support/source-results.json'],'Paint proof identity')
 src=read(arch_pin('paint-support/source.mjs')).decode()
 head=src.split("const hash=crypto.createHash('sha256');let points=0;",1)
 require(len(head)==2,'archived harness shape')
 code=head[0]+'''
const cases=JSON.parse(fs.readFileSync(new URL('points.json',import.meta.url),'utf8'));
const rows=[];
for(const [marker,sx,sy] of cases){
 const state=Object.fromEntries(Object.entries(domain.state).map(([k,vs])=>[k,vs[0]]));
 state.scale=marker;assert(domain.state.scale.includes(marker));assert(domain.action.sx.includes(sx)&&domain.action.sy.includes(sy));
 const input=prepare(state),pre=encode(input),before=[F.placementScale(input),F.placementScaleY(input)],own=Object.hasOwn(input,'scale');
 const out=F.withLayerScales(input,sx,sy);assert.notEqual(out,input);assert.deepEqual(encode(input),pre);
 rows.push({own_before:own,eff_before:before,post:encode(out),eff_after:[F.placementScale(out),F.placementScaleY(out)]});
}
console.log(JSON.stringify({rows,source_sha256:sha(bytes),ir,compiler:ts.version,isolated_sha256:sha(transSource)}));
'''
 def execute(selected):
  require(selected==['paint-own-marker'],'unsupported Paint cases')
  with tempfile.TemporaryDirectory(prefix='sbs-paint-cut-') as d:
   p=Path(d);(p/'cut.mjs').write_text(code);(p/'points.json').write_bytes(json_bytes(PAINT_POINTS));(p/'domain.json').write_bytes(read(arch_pin('paint-support/domain.json')))
   r=json.loads(run(['node','cut.mjs'],p,capture_output=True,text=True).stdout)
  return {'observations':{'paint-own-marker':r['rows']},'native_source_seal':{'ir_sha256':digest(r['ir']),'source_sha256':r['source_sha256'],'compiler':r['compiler'],'isolated_sha256':r['isolated_sha256'],'harness_sha256':hash_bytes(code.encode())}}
 def verify(s,d):
  expected=[{'own_before':own,'eff_before':[1,1],'eff_after':[1,1],'post':[0,0,0,False,False,'ABSENT','UNDEF','UNDEF','ABSENT','ABSENT','ABSENT']} for own in (False,True)]
  require(d['observations']=={'paint-own-marker':expected},'actual Paint relation mismatch')
  require(d['native_source_seal']['ir_sha256']==digest(proof['ir']) and d['native_source_seal']['source_sha256']==proof['source_sha256'] and d['native_source_seal']['isolated_sha256']==proof['isolated_source_sha256'],'Paint qualifier mismatch')
 return Adapter('paint.geometry.native.v1','isolated-ts-plain-owner-return','declared plain own enumerable data record fixture only; no UI or Proxy/geometry runtime',
 {'paint-own-marker':{'points':PAINT_POINTS,'observed':'same effective pre/post and returned owner','required_difference':'own scale field presence at prestate'}},
 {'prior_source_certificate':CAP_ARCHIVES['paint-support/source-results.json'],'prior_ir':digest(proof['ir']),'prior_admitted_domain':CAP_ARCHIVES['paint-support/domain.json']},tuple(pins),execute,verify)
# A real generic-query -> concrete native replay adapter for an existing Rust no-action witness.
def rust_generic():
 m=load_arch('generic-query/manifest.json');r=load_arch('generic-query/results.json')
 q=next(z['query'] for z in m['queries'] if z['id']=='rust-changed-contract');v=r['results']['rust-changed-contract']
 witness=v['certificate']['witness'];inp=witness['input'];bad=witness['bad']['validate']['bad_outcome']
 require(v['status']=='NO_ACTION_IN_DECLARED_ROW' and v['cut']=='owned-record-return','generic result cut')
 require(q['requirement'][-1]==['eq',['get','o.enabled'],['get','enabled']],'changed contract')
 archive=pin('rust:accepted-ir',ARC/'rust-fresh/results.json',v['source_provenance']['archive'],'qualified scoped source and MIR')
 old=json.loads(read(archive))['variants']['fixed']
 require(old['ir_sha256']==v['source_provenance']['ir_sha256'],'generic archive IR identity')
 source=pin('rust:source',LAB/'shadow/crates/shadow-domain/src/recipe/raw_foundation_denoise.rs',old['source_identity']['source_sha256'],'fixed source byte equivalent; no live serde')
 # Accepted method hash is generated from its normalized source excerpt with original indentation
 # and attribute handling, not blindly recompute wrong serialization. Full source and accepted IR pinned.
 require(old['source_identity']['method_sha256']==v['source_provenance']['method_sha256'],'method qualification')
 sysroot=run(['rustc','--print','sysroot'],THIS,capture_output=True,text=True).stdout.strip()
 pconst=[arch_pin('generic-query/manifest.json'),arch_pin('generic-query/results.json'),archive,source]+local_pins()+[existing_tool('rustc-real',Path(sysroot)/'bin/rustc')]
 fields=old['source_identity']['storage_ast']['record']['fields'];st='struct RawFoundationDenoise{'+','.join(x['name']+':'+x['type'] for x in fields)+'}'
 bc=lambda b:'true' if b else 'false'
 init=','.join(k+':'+(bc(inp[k]) if k in ('present','enabled','bypassed') else str(inp[k]) if k=='amount_percent' else 'RawFoundationDenoiseModel::'+inp[k]) for k in ('present','enabled','bypassed','model','amount_percent'))
 def execute(s):
  method=block(read(source).decode(),'pub const fn with_present(')
  require('self.present = present;' in method and 'self.enabled = false;' in method,'method excerpt')
  code='enum RawFoundationDenoiseModel{RawNindPublicBayerRelease5_6_0}\n'+st+'\nimpl RawFoundationDenoise{'+method+'}\nfn main(){let n=RawFoundationDenoise{'+init+'}.with_present('+bc(inp['requestedPresent'])+');println!("{},{},{},{}",n.present,n.enabled,n.bypassed,n.amount_percent); match n.model {RawFoundationDenoiseModel::RawNindPublicBayerRelease5_6_0=>{}}}'
  with tempfile.TemporaryDirectory(prefix='sbs-generic-rust-') as d:
   p=Path(d);(p/'cut.rs').write_text(code);run(['rustc','--edition=2021','-Awarnings','cut.rs','-o','cut'],p);obs=run(['./cut'],p,capture_output=True,text=True).stdout.strip()
  return {'observations':{'rust-2660':obs},'native_source_seal':{'method_excerpt':hash_bytes(method.encode()),'harness_sha256':hash_bytes(code.encode()),'generic_query':v['query_digest'],'relation':v['relation_digest']}}
 def verify(s,d):
  target=f"{bc(bad['present'])},{bc(bad['enabled'])},{bc(bad['bypassed'])},{bad['amount_percent']}"
  require(d['observations']=={'rust-2660':target} and bad['enabled']!=inp['enabled'],'native generic row discrepancy')
  require(d['native_source_seal']['generic_query']==v['query_digest'] and d['native_source_seal']['relation']==v['relation_digest'],'generic query provenance')
 return Adapter('generic.rust.changed-contract.native.v1','owned-record-return','isolated owned scalar fragment, changed independent contract witness; no production or serde validity',
 {'rust-2660':{'input':inp,'model_counterexample':bad,'requirement':q['requirement']}},
 {'generic_query_digest':v['query_digest'],'generic_relation_digest':v['relation_digest'],'prior_status':v['status'],'archive_result':CAP_ARCHIVES['generic-query/results.json'],'prior_ir':old['ir_sha256']},tuple(pconst),execute,verify)
def adapters():
 c=load_context();d={}
 for lane,pins in [('shadow',c.shadow_pins),('wave',c.wave_pins)]:
  prefix=lane+'-';a=Adapter(lane+'.boundary.native.v1','qualified-per-case-actual-source-cuts','isolated pinned source fragments; candidate-specific typed cuts only; no product execution',
    {k:v for k,v in c.cases.items() if k.startswith(prefix)}, {'candidate_manifest':CAP_ARCHIVES['probe-manifest/manifest.json'],'prior_evidence':CAP_ARCHIVES['probe-manifest/results.json'],'typed_ports':{k:v for k,v in c.prior['typed_ports'].items() if k.lower().startswith(lane)}},
    pins,lambda keys,l=lane:c.fixtures(l,keys),c.verify)
  d[a.capability]=a
 for a in (paint_adapter(),rust_generic()):d[a.capability]=a
 return d
