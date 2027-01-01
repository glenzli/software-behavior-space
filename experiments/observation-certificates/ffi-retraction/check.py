#!/usr/bin/env python3
"""One read-only reconstruction of two language fragments and mathematical transfer audit."""
import argparse,copy,hashlib,json,os,tempfile
from collections import Counter
from itertools import product
from pathlib import Path
from evidence import Bad,build,ck,H,PINS,run
from laws import Invalid,retraction,transport,invariance
def digest(d):return H(json.dumps(d,separators=(',',':'),sort_keys=True).encode())
def ub(s,i):return bool(s&(4,2,1)[i])
def norm(s):
 return (4 if s else 0)|(s&3)
def exposed(s):
 return (4 if s&6 else 0)|(s&3)
def expected_gate(s):
 return not ub(s,0) or not ub(s,1) or ub(s,2)
def native_effective(s,a):return ub(s,1) and not ub(s,2) and a>0
def expected(s,a):
 return (s,exposed(s),0,a,int(native_effective(s,a)))
def action(s,a,k):
 if k<2: return ('OK',(0 if k==0 else s|4,a))
 if k<4: return ('OK',(s&~2 if k==2 else s|6,a))
 if k<6: return ('OK',(s&~1 if k==4 else s|5,a))
 return ('OK',(s,k-6)) if k-6<=100 else ('ERR','amount')
class Reader:
 def __init__(self,data):self.data=data;self.pos=0
 def get(self):
  i=self.pos;tag=self.data[i];self.pos+=1
  if tag==0:
   self.pos+=5;return tuple(self.data[i+1:self.pos])
  ck(tag in (1,2),'unexpected tag');return 'model' if tag==1 else 'amount'
 def end(self):ck(self.pos==len(self.data),'trailing bytes')
def records(data,mutant=False):
 r=Reader(data); n={}; errors=Counter(); transfer={}; difference_tally=Counter()
 for s in range(8):
  for m in range(256):
   for a in range(256):
    got=r.get()
    if m!=0:
     ck(got=='model','model or priority mismatch');errors['unsupported_model']+=1
    elif a>100:
     ck(got=='amount','amount mismatch');errors['invalid_amount_valid_model']+=1
    else:
     physical=(s if ub(s,0) else 0) if mutant else norm(s)
     ck(got==expected(physical,a),'native D or E disagreement')
     n[(s,a)]=(got[1],got[3]);transfer[(s,a)]=bool(got[4])
 receipts={}
 for s in range(8):
  for a in range(256):
   got=r.get();ck(got==expected(s,a),'direct physical encoder/getters mismatch')
   receipts[(s,a)]=got
 edges=[]
 for s in [0,4,5,6,7]:
  for a in range(101):
   for k in range(262):
    got=r.get();tag,v=action(s,a,k)
    if tag=='OK':
     ck(got==expected(*v),'native edit comparison')
     edges.append(((s,a),k,('OK',(got[1],got[3]))))
    else:
     ck(got==v,'native error comparison');edges.append(((s,a),k,('ERR',got)))
 r.end()
 return n,dict(errors),transfer,receipts,edges
def audit():
 with tempfile.TemporaryDirectory(prefix='sbs-ffi-native-') as tmp:
  p=Path(tmp);d,spans,c=build(p);buf=(p/'probe.bin').read_bytes();buf2=(p/'reordered.bin').read_bytes()
  cfg={f:H((p/f).read_bytes()) for f in ('probe.rs','reordered.rs','probe.cpp')}
  nd={'pinned_original':H(buf),'counterfactual_set_present_last':H(buf2)}
  rustv=run(['rustc','--version'],p,capture_output=True,text=True).stdout.strip()
  ccv=run(['clang++','--version'],p,capture_output=True,text=True).stdout.splitlines()[0]
 n,errors,eff,receipts,edges=records(buf); m,muterr,_,_,_=records(buf2,True)
 cc={i:bool(int(c[0][i])) for i in range(8)}
 ck(all(cc[i]==expected_gate(i) for i in range(8)) and int(c[1])==524288,'C++ projection or policy')
 archive_gate=json.loads(d['c13'])['variants']['fresh_live']['result']['relation']
 for row in archive_gate:
  q=row['input'];key=(4*q['raw_ai_denoise_present']+2*q['raw_ai_denoise_enabled']+q['raw_ai_denoise_bypassed'])
  ck(cc[key]==row['actual'],'archived independent Clang witness')
 ri=json.loads(d['r15'])['variants']['live']['ir']
 def ir_with_present(s,w):
  st=dict(zip(('present','enabled','bypassed'),[ub(s,i) for i in range(3)]));lab=ri['entry']
  for _ in range(5):
   bl=ri['blocks'][lab]
   for instr in bl['steps']:
    if instr==['return-owned-copy']:continue
    op,f,e=instr;ck(op=='set-owned-field' and f in st,'MIR op')
    val=w if e==['action','present'] else e[1] if len(e)==2 and e[0]=='lit' and type(e[1]) is bool else None
    ck(type(val) is bool,'MIR leaves frame');st[f]=val
   term=bl['term']
   if term==['return']:return sum(k*int(st[f]) for k,f in [(4,'present'),(2,'enabled'),(1,'bypassed')])
   if term[0]=='jump':lab=term[1]
   else:
    ck(term[:2]==['branch',['action','present']],'MIR branch');lab=term[2] if w else term[3]
  raise Bad('MIR cycle')
 ck(all(ir_with_present(s,bool(x))==action(s,27,x)[1][0] for s in range(8) for x in (0,1)),'archived MIR mismatch')
 C={(s,a) for s in (0,4,5,6,7) for a in range(101)}
 fs=retraction(n,C);gm=retraction(m,C); amount=lambda v:v[1]
 specs={'g_cpp_warmup':lambda v:cc[v[0]],'p_input':lambda v:ub(v[0],0),'e_input':lambda v:ub(v[0],1),'b_input':lambda v:ub(v[0],2),'positive_amount':lambda v:amount(v)>0,'effectivity_formula_on_wire':lambda v:native_effective(*v)}
 xfers={k:transport(fs,pred) for k,pred in specs.items()}
 ck(xfers['g_cpp_warmup']['mixed']==101 and xfers['g_cpp_warmup']['changed_inputs']==101 and xfers['p_input']['changed_inputs']==303,'transport calibration')
 # The checker validates actual truth tables on every input, not just expected aggregate counts.
 for x,z in n.items():
  s,a=x;ck(z==(norm(s),a),'normalizer');ck((cc[s]==cc[z[0]])==(ub(s,0) or not ub(s,1) or ub(s,2)),'exact residual');ck(cc[z[0]]==(not ub(s,1) or ub(s,2)),'canonical pullback')
 witness=[x for x in sorted(C) if (not cc[x[0]])!=eff[x]]
 ck(witness==[(6,0)],'effective amount witness')
 counts=Counter(len(v) for v in fs.values()); uniform=sorted(x for x,z in n.items() if z!=m[x])
 ck(len(uniform)==303 and muterr==errors,'changed order control')
 def guardchanges(n2):return sum(cc[z[0]]!=cc[m[x][0]] for x,z in n2.items())
 # Verify forged transfer and finite edge certificate rejections on actual data.
 controls={}
 def rejects(key,f):
  try:f()
  except (Bad,Invalid):controls[key]='rejected'
  else:raise Bad('false acceptance: '+key)
 bad=dict(n);bad[(4,0)]=(0,0);bad[(0,0)]=(4,0)
 rejects('non_idempotent_roundtrip',lambda:retraction(bad))
 rejects('omit_canonical_state',lambda:retraction(n,C-{(0,0)}))
 rejects('erase_one_real_api_edge',lambda:invariance(fs,edges[:-1],frozenset(range(262))))
 bee=edges.copy();bee[0]=((0,0),0,('OK',(2,0)))
 rejects('claim_noncanonical_action_output_closed',lambda:invariance(fs,bee,frozenset(range(262))))
 rejects('promote_warmup_to_exact_all_wire',lambda:ck(xfers['g_cpp_warmup']['exactly_factors'],'mixed fiber'))
 rejects('reordered_passes_strong_channel_preservation',lambda:ck(m==n,'wrong ordered transport'))
 edge=next((pre,act,res) for pre,act,res in edges if pre==(6,100) and act==6)
 ck(edge==((6,100),6,('OK',(6,0))),'constructible zero witness')
 api=invariance(fs,edges,frozenset(range(262)))
 # On physical input E maps p to p OR e, not solely p. Fresh tests on D(w)'s image
 # would not catch changing E to a raw field read. Direct structurally legal records do.
 cblind=sum(exposed(s)!=s for s in range(8) for a in range(256));ck(cblind==512 and all(exposed(s)==s for s,a in C))
 return {
 'summary':{'wire_typed_points':524288,'defined_wire_points':len(n),'terminal_rejections':errors,'fixed_image':len(fs),'changed_valid_wire_inputs':sum(x!=v for x,v in n.items()),'source_api_edges':api['total_edges'],'may_must_for_warmup':xfers['g_cpp_warmup'],'canonical_warmup_vs_effective_disagreements':len(witness)},
 'typed_scope':{'wire_schema':{'present':'bool','enabled':'bool','bypassed':'bool','model':'u8','amount_percent':'u8'},'record_schema':'reported from accepted syn + exact getter fragments','wire_valid':'model == 0 and amount <= 100','errors':'terminal unsupported-model first or invalid-amount; reason text not observed','bool_key':'4*present + 2*enabled + bypassed','successful_state_key':'[bool_key, amount]; unique model 0 implicit','source_facet':'live bytes at listed pins; no production event-loop or FFI ABI proof'},
 'normalization':{'fixed_image_formula':'present || (!enabled && !bypassed)','formula':'(present || enabled || bypassed, enabled, bypassed, model, amount)','fiber_histogram':dict(sorted(counts.items())),'exact_wire_transfer':xfers,'cpp_gate_after_normalization':'!enabled || bypassed','exact_guard_for_equality_before_vs_after':'present || !enabled || bypassed','original_predicate':'!present || !enabled || bypassed'},
 'canonical_api_words':api,'distinct_policies':{'negated_warmup_vs_effective_on_canonical':{'points':len(C),'agreements':len(C)-len(witness),'disagreements':witness,'wire_preimage_points':len(fs[(6,0)]),'real_api_witness':list(edge),'separately_compiled_constructor':'added(single_supported_model).with_enabled(true).with_amount_percent(0)'},'canonical_eligibility_formula_on_valid_model':'!(enabled && !bypassed)','native_effectivity_formula_on_valid_model':'enabled && !bypassed && amount_percent > 0'},
 'controls':{'generic_rejections':controls,'real_private_ingress_reorder':{'mutated_order':['with_enabled','with_bypassed','with_present','with_amount_percent'],'also_idempotent':True,'also_same_fixed_image':len(gm)==len(fs),'changed_outputs':len(uniform),'first_changed':{'wire':uniform[0],'original':n[uniform[0]],'counterfactual':m[uniform[0]]},'changed_cpp_observations_on_encoded_results':guardchanges(n)},'hidden_getter_mutation':{'would_be_undetected_on_decoded_canonical_points':len(C),'would_disagree_on_physical_records_of_2048':cblind},'false_product_bug_claim':'never made'},
 'evidence':{'source_files':PINS,'spans':spans,'tool_versions':[rustv,ccv],'native_sources_sha256':cfg,'native_row_streams_sha256':nd,'cpp_native_gate_rows':c[0],'cpp_independent_both_directions_all_wire_points':int(c[1]),'cpp_diagonal_identity':'C++ send projection checked per field, then recv equality, not just end-to-end diagonal','prior_sealed_comparisons':['C++ Clang AST table 8/8','Rust MIR with_present 16/16 Boolean support environments (old separate frame evidence)'],'unproved':['in-process ABI/layout, FFI transport corruption, protocol ordering, whole app reachability, full Foundation or serde, other controller guards and state sources, liveness/performance; projection assumes other fields do not change the isolated return']}}
if __name__=='__main__':
 x=audit();p=argparse.ArgumentParser();p.add_argument('--summary',action='store_true');a=p.parse_args();print(json.dumps(x['summary'] if a.summary else x,indent=2,sort_keys=True))
