import copy,sys,itertools
from collections import Counter,defaultdict
from caller import *
def callee_proof(d):
 names=['appendEqualizerBands','appendEffectChain','appendEditSegments','appendEffectMasks'];out={}
 for name in names:
  t=block(d['cpp'],'bool '+name+'(')
  ck(len(re.findall(r'\bdestination\b',t))==2 and t.count('destination.push_back(')==1,'destination capability escape '+name)
  ck(not any(s in t for s in ['reinterpret_cast','const_cast','&destination','std::addressof(destination)','destination.data()']),'raw alias operation')
  out[name]={'source_sha256':H(t.encode()),'destination_references':2,'signature_and_only_local_push_back_use':True,
   'scope':'direct member borrowed; no explicit destination escape in actual helper; external projection routines take original QML inputs, not destination; ordinary source/no UB or interference'}
 return out
def rust_path(d):
 bridge=d['bridge'];pub=d['publication'];proj=d['project'];session=d['session']
 declarations={}
 for x in ('session_set_asset_adjustment','session_set_asset_adjustment_if_current','session_save_project_clip_adjustment'):
  hit=re.findall(r'fn '+x+r'\([^{};]+?\) -> Result<[^;]+>;',bridge,re.S)
  ck(len(hit)==1 and 'adjustment: &AssetAdjustmentWire' in hit[0],'bridge read-only declaration '+x)
  # Find real wrapper definition separately from declaration.
  start=bridge.index('fn '+x+'(',bridge.index(hit[0])+len(hit[0]));end=balanced(bridge,bridge.index('{',start));wrapper=bridge[start:end]
  expect={'session_set_asset_adjustment':'self.set_asset_adjustment(asset_id, adjustment)','session_set_asset_adjustment_if_current':'self.set_asset_adjustment_if_current(asset_id, expected_revision, adjustment)','session_save_project_clip_adjustment':'self.save_project_clip_adjustment(document_json, clip_id, asset_id, adjustment)'}[x]
  ck('adjustment: &ffi::AssetAdjustmentWire' in wrapper and expect in wrapper,'wrapper port mismatch')
  declarations[x]={'signature_sha256':H(hit[0].encode()),'actual_wrapper_sha256':H(wrapper.encode()),'readonly_borrow_forward':True}
 normal=block(pub,'pub fn set_asset_adjustment(');conditional=block(pub,'pub(crate) fn set_asset_adjustment_if_current(');auth=block(pub,'fn authored_adjustment(')
 for s in (normal,conditional):
  ck('let (asset_id, graph) = self.authored_adjustment(asset_id, adjustment)?;' in s and s.index('self.authored_adjustment(')<s.index('self.publish_adjustment('),'publish guard order')
 ck('adjustment: &crate::ffi::AssetAdjustmentWire' in auth and auth.count('adjustment_graph_from_wire(duration, adjustment)?')==1,'actual authored graph path')
 # Project path nested closures, lexical direct graph? before record.
 pro=block(proj,'pub(crate) fn save_project_clip_adjustment(')
 ck('adjustment: &crate::ffi::AssetAdjustmentWire' in pro and 'let graph = super::adjustment_graph_from_wire(duration, adjustment)?;' in pro and pro.index('adjustment_graph_from_wire(duration, adjustment)?')<pro.index('record_project_adjustment_graph('),'project graph before record')
 graph=block(session,'fn adjustment_graph_from_wire(')
 ck('adjustment: &crate::ffi::AssetAdjustmentWire' in graph and graph.count('adjustment.effect_chain')==1 and '.with_effect_chain(effect_chain_from_wire(&adjustment.effect_chain)?)' in graph and 'unsafe' not in graph,'decoder actual graph edge')
 setter=block(d['domain'],'pub const fn with_effect_chain(')
 ck('self.effect_chain = effect_chain;' in setter,'actual graph builder field')
 return {'bridge_wrappers':declarations,'rust_source_edges':{'normal':H(normal.encode()),'conditional':H(conditional.encode()),'authored':H(auth.encode()),
 'project':H(pro.encode()),'adjustment_graph':H(graph.encode()),'effect_chain_setter':H(setter.encode())},
  'admitted_source_facts':['all three actual CXX declared methods accept const/shared record borrow','normal/current methods call authored graph ? before publish','project method calls graph ? before record_project_adjustment_graph lexical edge','graph passes exact adjustment.effect_chain borrowed to decoder ? then with_effect_chain sets member'],
  'unknown':['earlier asset id/duration/catalog reads, JSON/revision and other graph validators may reject before decode','source graph success is not transaction success or durable write; project revision conflicts and later invalid graph unknown','no full CXX generated ABI/loaded binary/runtime invocation proof']}
def vec_native(d):
 # Exact Rust-side cxx-owned implementation source; not Rust/CXX ABI linked.
 code='extern crate alloc;\nmod pinned {\n'+d['rust_vec']+'\n}\nfn main(){let mut a=pinned::RustVec::<u8>::new();let b=pinned::RustVec::<u8>::new();assert_eq!(a.len(),0);assert_eq!(b.len(),0);a.as_mut_vec().push(4);assert_eq!(a.len(),1);assert_eq!(b.len(),0);println!("0,0;1,0");}'
 with tempfile.TemporaryDirectory(prefix='sbs-vec-default-') as tmp:
  p=Path(tmp);(p/'vec.rs').write_text(code)
  subprocess.run(['rustc','--edition=2024','--cfg','feature="alloc"','vec.rs','-o','vec'],cwd=p,check=True,capture_output=True,timeout=30)
  z=subprocess.run([str(p/'vec')],cwd=p,check=True,capture_output=True,text=True,timeout=10).stdout
 ck(z=='0,0;1,0\n','real RustVec native')
 return {'rust_side_new_source_sha256':H(d['rust_vec'].encode()),'generated_source_sha256':H(code.encode()),'native_stdout':z.strip(),'scope':'actual isolated RustVec<T> dependency implementation; no CXX generated ABI linked'}
def verify_caller_admission(issuer,receipt,proof,ast):
 from core import verified_ticket,digest,require
 e=verified_ticket(issuer,receipt)
 require(e['kind']=='SOURCE_CALLER_ADMISSION' and e['proof_sha256']==digest(proof),'stale source caller receipt')
 require(ast['admitted'] and proof['actual_caller_ast_sha256']==H(json.dumps(ast,sort_keys=True).encode()),'caller source AST changed; prior fresh/control admission UNKNOWN')
def relation_reuse(d,issuer,receipt,proof,ast):
 verify_caller_admission(issuer,receipt,proof,ast)
 # Earlier accepted native source adapter is re-used, not rebuilt. Its dependency
 # pins are checked in own module, along with fixed current source hashes above.
 sys.path.insert(0,str(OLD));from wave_case import fixture,append,rust,good
 prior=json.loads(d['prior_composed']);ds,qs,valid=fixture()
 allwire={append(x,q,'actual')[1] for x in ds for q in qs if append(x,q,'actual')[0]}
 ck(len(allwire)==110 and prior['source_domain']['independent_module_wire_domain']==110,'old exact domain')
 fresh=Counter();preseed=Counter();ignored=Counter();fresh_j=0;new_image=set();old_known=set();witness=None;qualified_rows=[]
 for q in qs:
  for initial,ct in [((),fresh),((4,),preseed)]:
   ok,z,j=append(initial,q,'actual')
   if not ok:ct['CppRejectBeforeAnySessionCall']+=1
   else:
    ck(z in allwire,'prior link evidence missing')
    ct['ConditionalRustDecoderAccept' if rust(z).tag=='VALUE' else 'ConditionalRustDecoderShapeReject']+=1
   if initial==():
    # This is a callsite conditional query, not whole app return/DB success.
    tag='ConditionalRustDecoderAccept' if ok else 'CppRejectBeforeAnySessionCall'
    val=rust(z).value if ok else ()
    qualified_rows.append((q,(ok,False,j,()),(tag,val,j,z)))
   if initial==() and not ok:
    fresh_j+=bool(j)
    # If guard return deleted, all other guards admitted conditionally, the
    # previous unsuccessful destination can now reach downstream. Keep known
    # and missing evidence separate under exactly old 110-row certificate.
    if z not in allwire:
     new_image.add(z);ignored['UnknownNewIntermediateRow']+=1
    else:
     old_known.add(z);ignored['KnownRustDecoderAccept' if rust(z).tag=='VALUE' else 'KnownRustDecoderReject']+=1
     if q==(3,4,4):witness={'request':q,'C++accepted':False,'post':z,'journal':j,'old_caller':'guard returns false, no session publication call','drop_return':'if later guards/caller conditions pass, known Rust decoder accepts truncated list in prior qualified port','actual_Rust_outcome':rust(z).tag}
 ck(fresh=={'CppRejectBeforeAnySessionCall':390,'ConditionalRustDecoderAccept':10} and preseed=={'CppRejectBeforeAnySessionCall':390,'ConditionalRustDecoderShapeReject':10},'projected source facts')
 ck(fresh_j==23 and witness and witness['actual_Rust_outcome']=='VALUE','partial-prefix probe')
 # Reuse precise old stage rows, not claim unknown new row is a source terminal.
 # Exact candidate-fiber test after source-proved fresh restriction.
 names=['append_accepted','prior_nonempty','append_journal','prior_contents'];support={}
 for which in ('status','value_journal','full_local_owner_trace'):
  rows=[]
  for k in range(5):
   for subset in itertools.combinations(range(4),k):
    groups=defaultdict(set)
    for q,o,out in qualified_rows:
     label=out[0] if which=='status' else out[:3] if which=='value_journal' else out
     groups[tuple(o[i] for i in subset)].add(label)
    rows.append({'fields':[names[i] for i in subset],'mixed':sum(len(z)>1 for z in groups.values()),'sufficient':all(len(z)==1 for z in groups.values())})
  goods=[set(x['fields']) for x in rows if x['sufficient']]
  minima=[sorted(t) for t in goods if not any(s<t for s in goods)]
  ck(minima==([['append_accepted']] if which=='status' else [['append_accepted','append_journal']]),'source-proved initial support')
  support[which]={'minimum_candidate_fields':minima,'checks':rows}
 return {'source_caller_admission_receipt':receipt,'fresh_support':support,'fixture_requests':len(qs),'previous_synthetic_pairs':4400,'actual_caller_fresh_projection':dict(fresh),'private_preseed_projection':dict(preseed),
  'actual_false_return_local_prefix_nonempty':fresh_j,'conditional_guard_return_removed_for_390_rejects':dict(ignored),
  'new_intermediate_rows_not_in_prior_composed_certificate':[list(z) for z in sorted(new_image)],'known_previous_intermediate_rows':[list(z) for z in sorted(old_known)],
  'guard_removal_witness':witness,'previous_downstream_rows':len(allwire),
  'support_under_actual_caller':'initial d provably empty in source scope; terminal/conditional decoder acceptance requires local accepted only; exact returned owner/append journal still needs J; actual overall app success unqualified',
  'symbolic_source_claim':'under matching generated source semantics, if reaches this caller guard and typed append accepts then wire vector equals q; if later actual session decoder reached under matched port semantics, it accepts q. If append false, local prefix may exist but these session calls not reached.',
  'conditional_domain_limit':'other guard results, runtime Qt coercion, allocation/UB, generated deployed ABI and app/DB/DSP outcomes unknown. Private caller mutations are synthetic alternative source, not real product.'}
def main():
 d,pins=load();base=source_proof(d);cal=callee_proof(d);rs=rust_path(d);nv=vec_native(d);ast_results={}
 with tempfile.TemporaryDirectory(prefix='sbs-caller-ast-') as tmp:
  p=Path(tmp)
  for f in ('actual','preseed','drop_guard_return'):
   a,code,body,forward=ast(p,d,f);o=inspect_ast(a,code)
   ck(o['admitted']==(f=='actual'),'AST caller eligibility')
   o['source_function_sha256']=H(body.encode());o['forwarding_overload_sha256']=H(forward.encode());o['generated_ast_harness_sha256']=H(code.encode())
   # Serialize AST semantic certificate, not unstable compiler random pointer IDs.
   ast_results[f]=o
 proof={'kind':'SBS.SourceCallerAdmission.1','scope':'actual source call path, conditional at guarded call and matching pinned dependencies, not real binary','pins':pins,
   'actual_caller_ast_sha256':H(json.dumps(ast_results['actual'],sort_keys=True).encode()),'default_empty_source':base,
   'callee_local_member_effects':cal,'rust_path':rs,'initial_fact':'fresh owned destination empty at append; no pre-write/whole-owner escape',
   'control_fact':'not append success -> direct return false before three publication call sites. Later success branches take const reference; decoder calls conditional'}
 # Receipt requires exact actual source/caller semantic certificate and pins.
 # Reuse existing generic trusted in-process issuer. No unverified digest
 # alone authorizes changed caller state or source.
 sys.path.insert(0,str(OLD));from wave_case import Issuer,Refused,digest
 issuer=Issuer();receipt=issuer.issue({'kind':'SOURCE_CALLER_ADMISSION','proof_sha256':digest(proof)})
 reuse=relation_reuse(d,issuer,receipt,proof,ast_results['actual'])
 refusals={}
 for f in ('preseed','drop_guard_return'):
  try:verify_caller_admission(issuer,receipt,proof,ast_results[f])
  except Refused as e:refusals[f]=str(e)
  else:raise ValueError('stale admission accepted')
 proof_hash=H(json.dumps(proof,sort_keys=True).encode())
 controls={'preseed_reject_old_admission':not ast_results['preseed']['admitted'],'guard_return_removed_reject_old_admission':not ast_results['drop_guard_return']['admitted'],
  'actual_qualified':ast_results['actual']['admitted'],'old_fresh_stage_reuse_transferable_to_changed_caller':False,'old_receipt_rejected_for':refusals}
 ck(load()[1]==pins,'source drift after replay')
 return {'schema':'SBS.ActualCallerQualificationExperiment.1','source_admission':proof,'proof_sha256':proof_hash,'trusted_admission_receipt':receipt,'ast':ast_results,'native_rust_vec':nv,'prior_relation_restriction_and_invalidation':reuse,'controls':controls,
  'clang_version':subprocess.run(['clang++','--version'],check=True,capture_output=True,text=True).stdout.splitlines()[0],
  'source_qualification_not_claim':'actual source structure and locked dependency semantics, not loaded artifact/ABI, UI event or whole-program success'}
if __name__=='__main__':print(json.dumps(main(),sort_keys=True,indent=2))
