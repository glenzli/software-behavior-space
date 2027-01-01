"""Independent UTF-16 oracle, source evidence DAG and minimal requalification."""
import sys,json,hashlib,itertools,re
from pathlib import Path
from planner import Claim,Rule,Graph,dig
from rust_chain import qualify
R=Path(__file__).resolve().parent;pins=json.loads((R/'pins.json').read_text())
D=Path.home()/'lab/vox';A=D/'apps/desktop-web/src-tauri/src/assistant'
def read(p,k):
 s=p.read_text();assert hashlib.sha256(s.encode()).hexdigest()==pins[k];return s
rs=qualify(read(A/'draft.rs','draft'),read(A/'mod.rs','assistant'),read(D/'crates/vox-core/src/project/store.rs','store'))
native=json.loads((R/'native-results.json').read_text())
def units(s):
 a=s.encode('utf-16-le','surrogatepass');return [a[i]+256*a[i+1] for i in range(0,len(a),2)]
def fromu(a):return b''.join(x.to_bytes(2,'little') for x in a).decode('utf-16-le','surrogatepass')
def atom(s):
 a=units(s);v=[];bounds=[0];i=0
 while i<len(a):
  if a[i]==13:
   i+=2 if i+1<len(a) and a[i+1]==10 else 1;v.append(10)
  else:v.append(a[i]);i+=1
  bounds.append(i)
 return v,bounds
def normal(s):return fromu(atom(s)[0])
def offset(s,k,variant):
 # For valid domain use independent token-prefix map. For invalid-domain
 # output after merge, replicate literal out-of-domain loop as a diagnostic
 # only; no mathematical exactness theorem applies there.
 v,b=atom(s)
 if variant=='offset_drop':return k
 if k<len(b):return b[k]
 a=units(s);extra=0;i=0
 while i<k+extra:
  if i+1<len(a) and a[i:i+2]==[13,10]:extra+=1;i+=1
  i+=1
 return k+extra
def edit(p,v):
 old=p['raw'];editor=units(normal(old));cursor=0;expected=[];parts=[]
 for a,b,x in p['changes']:
  expected+=editor[cursor:a]+units(x);cursor=b
 expected+=editor[cursor:];editor=fromu(expected)
 old_u=units(old);cursor=0;ending=re.search(r'\r\n|\r|\n',old);ending=ending.group() if ending else '\n'
 for a,b,x in p['changes']:
  i,j=offset(old,a,v),offset(old,b,v);parts.extend([old_u[cursor:i],units(x.replace('\n',ending))]);cursor=j
 parts.append(old_u[cursor:]);candidate=fromu(sum(parts,[]));after=candidate if p['changes'] else old
 if v=='edit_fallback' and normal(after)!=editor:after=editor
 a,b=p['sel'];sel=None if a==b else {'from':offset(after,a,v),'to':offset(after,b,v)}
 nonempty=[q for q in parts if q];merges=sum(a[-1]==13 and b[0]==10 for a,b in zip(nonempty,nonempty[1:]))
 return {'changes':[after] if p['changes'] else [],'selections':[sel],'rawAfter':after,'editorLogical':editor,'normalizedAfter':normal(after)},merges,candidate
def send(p,v):
 selection=p['selection'] if p['scope']=='selection' else None
 if selection and p['saved']!=p['raw'] and v!='send_no_guard':return {'requests':[],'errors':['selection_changed']}
 q={'path':'/synthetic','projectId':'p','version':7,'requestId':'synthetic-id','provider':'synthetic-provider','executable':None,'model':'synthetic-model','effort':'none','message':'synthetic','scope':'selection' if selection else 'script','selection':selection,'selectedAudio':None}
 return {'requests':[{'cmd':'assistant_chat','args':{'request':q}}],'errors':[]}
def byte_offset(s,k):
 count=0;pos=0
 for c in s:
  if count==k:return pos
  count+=len(units(c));pos+=len(c.encode('utf-8'))
  if count>k:return None
 return pos if count==k else None
def slice_utf8(s,i,j):
 a,b=byte_offset(s,i),byte_offset(s,j)
 if a is None or b is None or a>=b:return None
 return s.encode()[a:b].decode()
def verify_native():
 counts={};merge_witness=[];rust_pairs=0
 for v,rows in native['rows'].items():
  for r in rows['maps']:
   n=normal(r['raw']);assert n==r['logical'];assert [offset(r['raw'],i,v) for i in range(len(units(n))+1)]==r['offsets']
   if v=='actual':
    # Independent scalar-boundary conversion; Rust source only qualified
    # statically. Check all finite local selection pairs under valid UTF8.
    for i,j in itertools.combinations(range(len(units(n))+1),2):
     a,b=r['offsets'][i],r['offsets'][j];x=slice_utf8(r['raw'],a,b)
     if x is not None:assert units(normal(x))==units(n)[i:j]
     rust_pairs+=1
  for r in rows['edits']:
   o,c,candidate=edit(r['input'],v);assert o==r['output'],(v,r,o)
   if v=='actual':
    assert len(units(o['editorLogical']))-len(units(o['normalizedAfter']))==c,(r,c)
    if c:merge_witness.append({'id':r['input']['id'],'boundary_merges':c,'raw':o['rawAfter'],'editor':o['editorLogical'],'selection':o['selections'][0]})
  for r in rows['sends']:assert send(r['input'],v)==r['output']
  for r in rows['ui']:
   p=r['input'];ok=p['pid']==p['sid'] and (p['pv']==p['sv'] or v=='ui_no_version') and p['before']==p['local']==p['saved'];assert ok==r['output']
  counts[v]={k:len(x) for k,x in rows.items()}
 return counts,merge_witness,rust_pairs
def graph_for(v):
 sk={k:x['semantic_key'] for k,x in native['sourceFragments'][v].items()}
 sk.update({'rust_'+k:x['semantic_key'] for k,x in rs.items()})
 rr=native['rows'][v]
 ma=next(x for x in rr['maps'] if x['raw']=='A\r\nB')
 ca=next(x['output'] for x in rr['edits'] if x['input']['id']=='select-only')
 pair=ma['offsets'][2:4]
 assert ca['selections']==[{'from':pair[0],'to':pair[1]}]
 sk.update({'diag_map_value':dig(pair),'diag_capture_value':dig(ca),
  'diag_edit_value':dig(next(x['output'] for x in rr['edits'] if x['input']['id']=='merge-untouched-CRLF')),
  'diag_send_value':dig(next(x['output'] for x in rr['sends'] if x['input']['id']=='changed-selection')),
  'diag_ui_value':dig(next(x['output'] for x in rr['ui'] if x['input']['id']=='version'))})
 # Contracts are typed fact identities. Conditional local theorem and
 # finite-source diagnostic are separate, non-substitutable proof types.
 C={}
 def c(n,contract):C[n]=Claim(n,contract);return C[n]
 for n in ['normalize','map','ending','splice','all_sync','capture_syntax','pin','wire','remote','utf','replacement','proposal','resolve','lock','ui']:
  c(n,'conditional-source-theorem:'+n+':ordinary typed input and stated source frame')
 for n in ['raw_frame','sync_no_merge','capture_exact','selected_no_merge','selected_all','stale_commit','apply_no_merge','apply_all']:
  c(n,'derived-conditional:'+n+':explicit premise scopes')
 for n in ['diag_map','diag_capture','diag_edit','diag_send','diag_ui']:
  c(n,'finite-diagnostic:'+n+':named synthetic input current source')
 for n in ['external_editor','external_transport','external_manifest','external_lock','external_durability']:
  c(n,'unqualified-production-effect:'+n)
 c('production','unconditional-production-apply')
 rules=[];costs={}
 def rule(n,out,deps=(),supports=(),group=None,enabled=True):
  if group:costs[group]=1 # one actual qualification/probe unit, not walltime
  rules.append(Rule(n,C[out],tuple(C[d] for d in deps),tuple(supports),group,enabled))
 for n,sup,on in [
  ('normalize',('normalize',),True),('map',('offset',),v!='offset_drop'),('ending',('ending',),True),
  ('splice',('edit_branch',),v!='edit_fallback'),('all_sync',('edit_branch',),v=='edit_fallback'),
  ('capture_syntax',('capture_branch',),True),
  ('pin',('send_capture','send_text','send_flush','send_pin','send_body'),v!='send_no_guard'),
  ('wire',('send_forward','api_chat'),True),
  ('remote',('rust_project_id','rust_chat_version'),True),
  ('utf',('rust_byte_offset','rust_draft_new'),True),
  ('replacement',('rust_replace_prefix','rust_replace_commit'),True),
  ('proposal',('rust_proposal_base',),True),
  ('resolve',('rust_resolve',),True),
  ('lock',('rust_save','rust_lock','rust_update','rust_write'),True),
  ('ui',('ui_current','same_document'),v!='ui_no_version')]:
  rule('source_'+n,n,supports=sup,group='qualify_'+n,enabled=on)
 rule('raw_splice_frame','raw_frame',('splice','map','ending'))
 rule('sync_splice','sync_no_merge',('raw_frame','normalize'))
 rule('sync_from_all','sync_no_merge',('all_sync',))
 rule('capture_map','capture_exact',('capture_syntax','map','normalize'))
 common=('capture_exact','pin','wire','remote','utf','replacement')
 rule('selection_conditional','selected_no_merge',('sync_no_merge',)+common)
 rule('selection_all','selected_all',('all_sync',)+common)
 rule('accept_lock_guard','stale_commit',('proposal','resolve','lock'))
 rule('apply_conditional','apply_no_merge',('selected_no_merge','stale_commit'))
 rule('apply_all_edits','apply_all',('selected_all','stale_commit'))
 rule('production_application','production',('apply_all',)+tuple(n for n in C if n.startswith('external_')))
 # Direct vs integrated exact finite diagnostic. Source capture of select-only
 # returns both sourceOffset endpoint values on known A-CRLF-B, so it can
 # discharge the exact same named mapping diagnostic as direct endpoint call.
 rule('diag_map_direct','diag_map',supports=('offset','normalize','diag_map_value'),group='probe_offset')
 rule('diag_map_by_capture','diag_map',supports=('offset','normalize','capture_branch','diag_map_value'),group='probe_select_only')
 rule('diag_capture_callback','diag_capture',supports=('offset','normalize','capture_branch','diag_capture_value'),group='probe_select_only')
 rule('diag_edit_callback','diag_edit',supports=('offset','normalize','ending','edit_branch','capture_branch','diag_edit_value'),group='probe_merge')
 rule('diag_send_saved','diag_send',supports=('send_body','api_chat','diag_send_value'),group='probe_changed_saved')
 rule('diag_ui_version','diag_ui',supports=('ui_current','same_document','diag_ui_value'),group='probe_ui_version')
 return Graph(list(C.values()),rules,sk,costs)
def plan_results():
 base=graph_for('actual')
 # Previous completed registration: explicitly all source qualifications and
 # named fixture diagnostics applicable to the actual source. Derived recipes
 # are conditional logic from report, never stand-alone production evidence.
 active,registered=base.closure({},set(base.costs))
 targets={'mapping_and_capture':['map','diag_map','diag_capture'],'selected_conditional':['apply_no_merge'],'selected_all':['apply_all'],
  'raw_frame_and_selected':['raw_frame','apply_no_merge'],'stale_guard':['stale_commit'],'ui_advisory':['ui'],'full_production':['production'],
  'finite_mapping_capture_pair':['diag_map','diag_capture'],'diagnostics':['diag_map','diag_capture','diag_edit','diag_send','diag_ui']}
 out={}
 for v in native['rows']:
  g=graph_for(v);reuse,old=g.validate_old(registered)
  current,rebound=g.closure(reuse,set(),old)
  result={}
  for n,goals in targets.items():
   p=g.plan(goals,current);assert p['cost']==g.independent(goals,current);result[n]=p
  out[v]={'retained_registered_receipts':len(old),'retired_registered_receipts':len(registered)-len(old),'retired_claims':sorted(set(active)-set(reuse)),
    'automatic_rebound_receipts':len(rebound)-len(old),'current_claims':sorted(current),
    'changed_source_fragments':sorted(k for k in g.source if g.source[k]!=base.source[k] and not k.startswith('diag_')),'changed_diagnostic_values':sorted(k for k in g.source if g.source[k]!=base.source[k] and k.startswith('diag_')),'plans':result}
 # A finite receipt relabeled to a universal contract cannot be accepted.
 z=next(x for x in registered.values() if x['claim']=='diag_map')
 forged={**z,'claim':'map','contract':base.claims['map'].contract}
 forged['sha256']=dig({k:v for k,v in forged.items() if k!='sha256'})
 a,b=base.validate_old({forged['sha256']:forged});assert not a and not b
 # Primary exact closure search agrees with independent AND/OR derivation-set
 # oracle for all goal sets above, including impossible roots.
 assert out['offset_refactor']['plans']['mapping_and_capture']['cost']==2
 assert out['offset_refactor']['plans']['finite_mapping_capture_pair']['cost']==1
 assert out['offset_drop']['plans']['selected_conditional']['cost'] is None
 assert out['send_no_guard']['plans']['stale_guard']['cost']==0
 assert out['ui_no_version']['plans']['selected_conditional']['cost']==0
 assert out['edit_fallback']['plans']['selected_all']['cost']==1
 assert out['edit_fallback']['plans']['raw_frame_and_selected']['cost'] is None
 return {'registered_baseline_receipts':len(registered),'typed_claim_count':len(base.claims),'rule_count':len(base.rules),'targets':targets,'scenarios':out,'scope_forgery_rejected':True,
 'cost_unit':'one source-qualification group or one named fixture probe invocation; not empirical runtime; finite diagnostics cannot fulfill universal claim',
 'planning_outputs_not_earned_receipts':True}
def probe_min():
 # Exact set cover for detecting four known private behavioral changes.
 orig=native['rows']['actual'];mut=[k for k in native['rows'] if k not in ('actual','offset_refactor')]
 cand=[];masks={}
 for section in orig:
  for i,r in enumerate(orig[section]):
   diff=tuple(k for k in mut if native['rows'][k][section][i]!=r)
   if diff:
    name=section+':'+(r.get('input',{}).get('id') or r.get('raw',''))
    cand.append((name,diff));masks.setdefault(diff,[]).append(name)
 # Distinct coverage masks suffice for optimal cardinality. Native case
 # identities retained to show concretely executable representative.
 ms=sorted(masks);target=set(mut);best=None;sets=[]
 for n in range(len(ms)+1):
  for cc in itertools.combinations(ms,n):
   if set().union(*map(set,cc))==target:sets.append(cc)
  if sets:best=n;break
 assert best is not None
 return {'known_behavior_changing_variants':mut,'candidate_detecting_cases':len(cand),'distinct_masks':len(ms),'minimum_probe_invocations':best,'minimum_mask_sets':sets,
   'representative_probes':[{'case':masks[m][0],'detects':m} for m in sets[0]],'equivalent_refactor_same_all_native_rows':native['rows']['actual']==native['rows']['offset_refactor']}
def main():
 counts,merges,rustpairs=verify_native()
 # Independent concrete wrong selected-frame witness:
 old='A\r\nB';m0=offset(old,2,'actual');m1=offset(old,3,'actual')
 b0=offset(old,2,'offset_drop');b1=offset(old,3,'offset_drop')
 assert slice_utf8(old,m0,m1)=='B' and slice_utf8(old,b0,b1)=='\n'
 assert slice_utf8('A\r\nC',m0,m1)=='C'
 result={'pins':pins,'rust_source':rs,'source_fragments':native['sourceFragments'],'native_counts':counts,'native_table_sha256':dig(native['rows']),'independent_utf16_utf8_range_model_pairs':rustpairs,
 'merge_witnesses':merges,'wrong_range_witness':{'raw':old,'logical_range':[2,3],'correct_raw_offsets':[m0,m1],'mutant_raw_offsets':[b0,b1],'correct_substring':'B','offset_mutant_substring':'\n','dropped_saved_guard_substring':'C'},
 'planner':plan_results(),'diagnostic_cover':probe_min(),
 'unknown':['actual CodeMirror callback range/normalized input provenance and UI scheduling','actual native Rust execution, IPC representation, manifest lifetime and external lock discipline','actual persist durability/history transaction','external model output validation and application runtime','cross-topology or arbitrary language proof']}
 print(json.dumps(result,ensure_ascii=True,sort_keys=True,indent=2))
if __name__=='__main__':main()
