"""Wave actual source adapter: uses pinned prior AST/source and native qualifiers."""
import sys,os,json,hashlib,re,tempfile,subprocess
from pathlib import Path
from collections import Counter
LAB=Path(os.getenv('SBS_LAB','/Users/g4i/lab'));ARC=LAB/'code-formalization/experiments/observation-certificates'
CALL=ARC/'caller-qualification'
if not CALL.exists():CALL=Path('/tmp/sbs-astra62-caller-qualification-0101')
PRE=ARC/'composed-support';B=ARC/'boundary-compose'
PINS={'caller.py':(CALL/'caller.py','a8101e4d6c849cf3133da0c17a8f57e05b304091028c4cfb88c28638ec57fcf1'),
 'caller_run.py':(CALL/'run.py','7023f84afb9b544051b24b814d0d1bd352f0a3905d05e9faf3718c90456e3734'),
 'caller_result':(CALL/'results.json','9f004650be48d6345225bdcac4debecc04cad27258ead2ea0e97ea90d6c96944'),
 'caller_pins':(CALL/'pins.json','88f8bf24d556612348686a61bfee6c6841f356eaa34b978f927605f0d2255d6f'),
 'wave_case.py':(PRE/'wave_case.py','151f36fa1fc8d9da824112575bed5fdc593524684a488284bb08229054cf936b'),
 'composed_link':(PRE/'link.py','1bf164aa2ffe3abc0d14952ea649a1be764604adfd4288e3bdbb9a93462cef03'),
 'composed_result':(PRE/'results.json','c4283a6e8fe78565de6ed9f222c2cb8bf87fbeef14c222d3d79d4967359b5dd4'),
 'native.py':(B/'native.py','55004b92e94053bef099ddd009cdb2b54d9586459b48a408816759c0938d0aa0')}
from evidence import *
for k,(path,h) in PINS.items():require(hashlib.sha256(path.read_bytes()).hexdigest()==h,'accepted input drift '+k)
sys.path.insert(0,str(CALL));import caller
sys.path.insert(0,str(PRE));import wave_case as wave
# Import prior caller_run by exact named module rather than run.py in this directory.
import importlib.util
spec=importlib.util.spec_from_file_location('accepted_caller_driver',CALL/'run.py');driver=importlib.util.module_from_spec(spec);spec.loader.exec_module(driver)
OLD=json.loads(PINS['composed_result'][0].read_text());CALL_OLD=json.loads(PINS['caller_result'][0].read_text())
UNKNOWN=['real app execution/Qt coercion/CXX ABI','other guard outcomes, assets, revision, DB/DSP effects','ordinary source ownership/no UB and matched dependency semantics required']
def load_sources():
 d,pins=caller.load()
 require(pins==CALL_OLD['source_admission']['pins'],'accepted exact source/dependency pins')
 return d,pins
def private_overlay(d,facet):
 original,_=caller.caller(d['cpp'])
 if facet=='actual':return d,{'before_full_cpp_sha256':caller.H(d['cpp'].encode()),'after_full_cpp_sha256':caller.H(d['cpp'].encode()),'noncaller_context_sha256':caller.H(d['cpp'].replace(original,'<CALLER>',1).encode()),'only_caller_slice_changed':False}
 # Produce the private alternate source, then analyze it as ordinary source.
 # No facet-specific decisions enter source extraction, query or reuse planner.
 if facet in ('unqualified_alias','unqualified_conditional_write'):
  site='if (!appendEffectChain(effectChain, adjustment.effect_chain)) {'
  require(original.count(site)==1,'controlled negative source site')
  extra='auto& unqualifiedAlias = adjustment.effect_chain;\n        ' if facet=='unqualified_alias' else 'if (expectedAdjustmentRevision == 15) adjustment.effect_chain.push_back(4);\n        '
  edited=original.replace(site,extra+site)
 else:
  _,edited,_=caller.generate(d,facet)
 require(d['cpp'].count(original)==1,'ambiguous caller overlay')
 dd=dict(d);dd['cpp']=d['cpp'].replace(original,edited,1)
 require(caller.caller(dd['cpp'])[0]==edited and d['cpp'].replace(original,'<CALLER>',1)==dd['cpp'].replace(edited,'<CALLER>',1),'overlay changed noncaller context')
 require(caller.block(d['cpp'],'bool appendEffectChain(')==caller.block(dd['cpp'],'bool appendEffectChain('),'changed actual append source')
 return dd,{'before_full_cpp_sha256':caller.H(d['cpp'].encode()),'after_full_cpp_sha256':caller.H(dd['cpp'].encode()),'noncaller_context_sha256':caller.H(dd['cpp'].replace(edited,'<CALLER>',1).encode()),'only_caller_slice_changed':True}
def source_extraction(p,d,facet):
 overlay,ov=private_overlay(d,facet)
 root,code,body,_=caller.ast(p,overlay,'actual');x=caller.inspect_ast(root,code)
 gs=x['guard_sites'];g=gs['appendEffectChain'];init=[]
 require(x['no_goto_loop'] and len(x['whole_owner_call_sites'])==3 and all(t[3] for t in x['whole_owner_call_sites']),'caller unsupported CFG/escape')
 require(all(v['negated_call'] and v['condition_member_is_direct_arg'] and not v['has_else'] for v in gs.values()),'unlowered guard')
 require(all(v['direct_false_return'] for k,v in gs.items() if k!='appendEffectChain'),'other guard changed')
 require(x['owner_decl_statement_index']<gs['appendEqualizerBands']['statement_index']<g['statement_index']<gs['appendEditSegments']['statement_index']<gs['appendEffectMasks']['statement_index'] and all(i>gs['appendEffectMasks']['statement_index'] for i,*_ in x['whole_owner_call_sites']),'control dominance')
 # Only a direct pre-guard effect_chain.push_back(literal u8) on this local
 # owner is newly supported. Reject arbitrary writes, aliases, calls or captures.
 body_ast=next(n for n,_ in caller.walk(root) if n.get('kind')=='CXXTryStmt')['inner'][0]['inner']
 for i,field,text in x['unsupported_owner_refs']:
  lit=re.fullmatch(r'adjustment\.effect_chain\.push_back\((\d+)\)',text)
  require(field=='effect_chain' and x['owner_decl_statement_index']<i<g['statement_index'] and lit is not None and int(lit[1])<256,'unqualified state/alias operation')
  z=body_ast[i];require(z['kind'] in ('CXXMemberCallExpr','ExprWithCleanups') and caller.membernames(z)==['push_back','effect_chain'] and caller.kinds(z).count('CXXMemberCallExpr')==1 and caller.kinds(z).count('IntegerLiteral')==1 and all(k in ('ExprWithCleanups','CXXMemberCallExpr','MemberExpr','DeclRefExpr','MaterializeTemporaryExpr','ImplicitCastExpr','IntegerLiteral') for k in caller.kinds(z)),'not admitted direct primitive append')
  init.append((i,int(lit[1])))
 init.sort()
 # Negative guard may terminate directly or only warn. Inspect exact branch
 # before deriving source-control action. No arbitrary unsupported continuation.
 stmt=body_ast[g['statement_index']];then=stmt['inner'][-1]['inner']
 if g['direct_false_return']:stop=True
 else:
  require(len(then)==1 and then[0]['kind']=='CallExpr' and 'qWarning' in caller.refnames(then[0]),'unqualified no-return guard')
  stop=False
 ref=[(field,kind) for _,field,kind in x['direct_member_references'] if field!='effect_chain']
 base_ref=[(field,kind) for _,field,kind in CALL_OLD['ast']['actual']['direct_member_references'] if field!='effect_chain']
 require(ref==base_ref,'disjoint source frame changed')
 # Normalize semantic evidence, not blindly transfer original AST source seal.
 sem={'initial_owner':tuple(v for _,v in init),'return_on_reject':stop,
  'non_chain_member_frame':ref,'readonly_publication_sites':sorted(t[1] for t in x['whole_owner_call_sites']),
  'remaining_conditions':UNKNOWN}
 ep={'source_function_sha256':caller.H(body.encode()),'generated_ast_harness_sha256':caller.H(code.encode()),'guard_source_span_sha256':g['source_sha256'],'admitted_prior_fresh_gate':x['admitted'],'new_lowered_source_IR':sem,
     'unsupported_original_owner_refs':x['unsupported_owner_refs'],'private_source_overlay':ov,'authority':'freshly extracted actual syntax/typed AST; initial state uses separately qualified default-empty, other paths conditional'}
 return sem,ep
def cached_stages(d,pins):
 # Reconstruct exact prior native-qualified row tables from the registered
 # original deterministic source adapter. Re-issue same prior receipts and
 # check they match the accepted source evidence, rather than guessing rows.
 ds,qs,valid=wave.fixture();pairs=[(x,q) for x in ds for q in qs];pr=set(pairs)
 issuer=wave.Issuer();rows={}
 for x,q in pairs:
  ok,w,j=wave.append(x,q,'actual')
  rows[x,q]=wave.bil.Outcome('VALUE',w,j) if ok else wave.bil.Outcome('CppReject',(),j)
 R=wave.bil.Relation('Wave C++ append actual',wave.digest(wave.DPORT),wave.digest(wave.WIRE),rows,lambda x:x in pr,
     lambda z:isinstance(z,tuple) and all(type(y)is int and 0<=y<=255 for y in z),frozenset({'CppReject'}))
 b=OLD['stage_certificates']['actual_cpp'];stage=wave.qualify(issuer,R,wave.DPORT,wave.WIRE,b['basis'],pairs)
 require(stage.receipt==b['receipt'],'old C++ registered receipt does not replay')
 domain=sorted({v.value for v in rows.values() if v.tag=='VALUE'});rr={z:wave.rust(z) for z in domain}
 R2=wave.bil.Relation('Wave Rust actual wire import',wave.digest(wave.WIRE),wave.digest(wave.OUT),rr,
   lambda z:isinstance(z,tuple) and all(type(x)is int and 0<=x<=255 for x in z),
   lambda y:isinstance(y,tuple) and len(y)==2 and y==wave.canon(y[1][:y[0]]),frozenset({'RustEnum','RustShape'}))
 rb=OLD['stage_certificates']['unchanged_rust'];rs=wave.qualify(issuer,R2,wave.WIRE,wave.OUT,rb['basis'],domain)
 require(rs.receipt==rb['receipt'],'old Rust registered receipt does not replay')
 cpp_boundary=boundary('cpp_append','accepted Wave exact method qualifier',{'source':pins['cpp'],'span':b['basis']['native']['method_sha256'],'cxx_header':pins['cxx_header'],'runtime':pins['rust_vec']},
    wave.DPORT,['normal accepted/partial journal','complete post local vector'],UNKNOWN)
 rust_boundary=boundary('rust_decode','accepted Wave exact wire qualifier',{'session':pins['session'],'domain':pins['domain'],'bridge':pins['bridge'],'generator':pins['codegen']},
    wave.WIRE,['exact shape terminal or canonical owner','no local append effect'],UNKNOWN)
 cc=RowCache(cpp_boundary['boundary_sha256'],wave.DPORT);rc=RowCache(rust_boundary['boundary_sha256'],wave.WIRE)
 for z in domain:rc.add(z,rr[z],rs.receipt)
 # prior source-qualified C++ row envelope has journal; exact post reconstructed
 # solely from explicitly retained prefix and actual ordered append evidence.
 for k,v in rows.items():
  x,q=k;ok=v.tag=='VALUE';z=x+tuple(t[1] for t in v.journal)
  require(not ok or z==v.value,'prior C++ value/effect')
  cc.add(k,(ok,z,v.journal),stage.receipt)
 return qs,cc,rc,{'cpp':cpp_boundary,'rust':rust_boundary},{'cpp':stage.receipt,'rust':rs.receipt}
def rust_native_only(p,inputs,d):
 # Reuse only the Rust source generation portion of the exact pinned previous
 # native adapter, avoiding rebuilding its separate unrelated C++ side.
 path=PINS['native.py'][0];src=path.read_text();cut=" ct=b('cpp.enum','type','enum class EffectNodeKind : std::uint8_t')"
 require(src.count(cut)==1,'old Rust fixture extraction boundary')
 code=src[:src.index(cut)]+'''
 (p/'only.rs').write_text(rust)
 run(['rustc','--edition=2021','-Awarnings','-C','debuginfo=0','only.rs','-o','rs-only'],p)
 result=run(['./rs-only'],p,input=inputs,capture_output=True,text=True).stdout
 ck(d==snapshots(),'source changed during replay')
 return result,{'generated_source_sha256':H(rust.encode()),'native_rows_sha256':H(result.encode()),'input_sha256':H(inputs.encode())}
 '''
 ns={};exec(compile(code,'<pinned Rust-only adapter>','exec'),ns)
 words=sorted(inputs);text=''.join('P '+' '.join(map(str,z))+'\n' for z in words)
 out,seal=ns['native'](p,text)
 require(seal['generated_source_sha256']==OLD['stage_certificates']['unchanged_rust']['basis']['generated_source_sha256'],'actual Rust-only generated body differed')
 lines=out.splitlines();require(len(lines)==len(words),'Rust row count')
 found={}
 for z,line in zip(words,lines):
  v=wave.rust(z)
  if v.tag=='VALUE':
   k,l=v.value;want=f'OK:{k}:'+','.join(map(str,l))+':'+','.join(map(str,l[:k]))
  else:want='ERR:enum' if v.tag=='RustEnum' else 'ERR:shape'
  require(line==want,'source/native Rust row disagreement');found[z]=v
 return found,seal
def plan_rows(qs,sem,cpp,rc,boundaries):
 d=sem['initial_owner'];require(all((d,q) in cpp.rows for q in qs),'new C++ initial state requires requalification')
 rows={};demand=set()
 for q in qs:
  ok,z,j=cpp.get((d,q));feed=ok or not sem['return_on_reject']
  rows[q]={'initial':d,'local_return':ok,'journal':j,'post':z,'feed':feed,'wire':z if feed else None}
  if feed:demand.add(z)
 return rows,rc.plan(demand,boundaries['rust']['boundary_sha256'],wave.WIRE)
def deps_and_values(rows,rust,key):
 deps={};values={}
 for q,r in rows.items():
  z=r['wire'];dr=rust.get(z) if z is not None and z in rust.rows else None
  tag='CppReject' if z is None else 'UNKNOWN_MISSING_RUST_ROW' if dr is None else dr.tag
  value=dr.value if dr is not None and dr.tag=='VALUE' else ()
  # Dependency slices based on qualified per-row output fields and typed port,
  # not full business object. For unchanged source values these are exact.
  deps[q]={'initial_owner':r['initial'],'local_return':r['local_return'],'local_journal':r['journal'],'local_post_owner':r['post'],
    'conditional_feed':r['feed'],'wire_at_decoder':r['wire'],
    'decoder_status':('cut',) if z is None else (key,z,dr.tag if dr else 'unknown'),
    'canonical_owner':('cut',) if z is None else (key,z,dr.tag if dr else 'unknown',value)}
  values[q]={'initial_owner':r['initial'],'local_return':r['local_return'],'local_journal':r['journal'],'local_post_owner':r['post'],
    'conditional_feed':r['feed'],'wire_at_decoder':r['wire'],'decoder_status':tag,'canonical_owner':value}
 return deps,values
