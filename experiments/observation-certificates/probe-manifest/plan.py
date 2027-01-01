"""Probe scheduling from exact finite/structural boundary guards, no native/oracle results as input."""
import itertools,json
from collections import defaultdict
from provenance import *
STD=tuple(range(22))
def pair_score(a,b):
 require(len(a)==len(b),'same typed size')
 return (len(a),sum(x!=y for x,y in zip(a,b)),sum(abs(x-y) for x,y in zip(a,b)),a,b)
def select(rows,key,truth,guard=lambda x:True,threshold=lambda a,b:True):
 groups=defaultdict(list)
 for row in rows:
  if guard(row):groups[key(row)].append(row)
 winner=None
 for v in groups.values():
  for a in v:
   if not truth(a):continue
   for b in v:
    if not truth(b) and threshold(a,b):
     k=pair_score(a,b)
     if winner is None or k<winner:winner=k
 require(winner is not None,'no witness under stated guard')
 return [list(winner[-2]),list(winner[-1])],list(winner[:3]),len(groups)
def case(id,port,guard,obs,q,rows,key,truth,limits,anchors,threshold=lambda a,b:True):
 pair,score,groups=select(rows,key,truth,threshold=threshold)
 return dict(id=id,port=port,guard=guard,observation=obs,require_distinguished=q,
  expected_answer=[True,False],minimal_pair=pair,rank=score,checked_groups=groups,search_rows=len(rows),
  minimality_scope=limits,source_and_ir_dependencies=anchors)
def gate(r):p,e,b,m,a=r;return not p or not e or bool(b)
def norm(r):p,e,b,m,a=r;return (int(p or e or b),e,b,m,a)
def effective(r):p,e,b,m,a=r;return bool(e and not b and a>0)
def valerr(r):
 p,e,b,m,a=r
 return 'model' if m else 'amount' if a>100 else 'ok'
def canonical(p):return p+tuple(v for v in STD if v not in p)
def append(w):
 if not w or len(w)>22 or w[-1]!=4:return False,()
 out=[]
 for x in w:
  if x not in STD or x in out:return False,tuple(out)
  out.append(x)
 return True,tuple(out)
def plan():
 files=all_pins();proofS=json.loads(files['shadow/accepted-proof']);proofW=json.loads(files['wave/accepted-proof'])
 demand=proofS['normalization'];require(demand['exact_wire_transfer']['g_cpp_warmup']['mixed']==101,'prior qualification')
 require(proofW['composition']['fiber_rust_validity_after_engine_normalization']['mixed']==121,'prior qualification')
 source_setter=block(files['shadow/source-setter'],'void EditController::setFoundationAiDenoiseAmount(')
 qml=block(files['shadow/ui-slider'],'ShadowSlider {')
 require(all(s in qml for s in ('from: 0','to: 100','stepSize: 1','foundationAiDenoiseEnabled','!denoise.editor.foundationAiDenoiseBusy','foundationAiDenoiseAmount = Math.round(value)')),'slider')
 require('setFoundationAiDenoiseAmount NOTIFY foundationAiDenoiseChanged' in files['shadow/property'])
 hook=block(files['shadow/edited-hook'],'void EditController::rawDenoiseEdited(')
 wsrc=files['wave/caller'];early=block(wsrc,'if (!appendEffectChain(effectChain, adjustment.effect_chain))')
 k=wsrc.index(early);loc=wsrc.rfind('echo::desktop::AssetAdjustmentWire adjustment;',0,k)
 require(loc>=0 and 0<k-loc<12000,'not same caller')
 for name in ('session_->session_save_project_clip_adjustment(', 'session_->session_set_asset_adjustment_if_current(', 'session_->session_set_asset_adjustment('):
  require(wsrc.index(name,k)>k+len(early),'not downstream')
 sA=['shadow/accepted-proof','shadow/native-adapter'];wA=['wave/accepted-proof','wave/native-adapter']
 cases=[]
 wire=[(p,e,b,0,a) for p,e,b in itertools.product(range(2),repeat=3) for a in range(1,101)]
 cases.append(case('shadow-raw-vs-return','Shadow.Wire5.B3.U8.U8','model=0; 1<=amount<=100; isolate positive-strength branch','encoded full record after actual FFI D/E','raw C++ warmup predicate',wire,norm,gate,'exhaustive 800 positive valid wires; one bool edit already meets absolute minimum; amount tie-break picks1',sA))
 amt=[(6,100,a,1,0) for a in range(101)] # bool bits, initial amount, new amount, active, locked
 cases.append(case('shadow-zero-controller','Shadow.ControllerAmount.PreHook','present=true; enabled=true; bypassed=false; active=true; unlocked; old amount=100; new amount 0..100','warmup gate on immediate post state and unchanged p/e/b flags','Rust is_effective on projected immediate state',amt,lambda x:(x[0],False),lambda x:x[2]>0,'exhaustive 101 legal slider integers; delta>=1 by different q; select0/1; old=100 ensures setter actually called for both',sA+['shadow/source-setter','shadow/ui-slider','shadow/property','shadow/edited-hook'],threshold=lambda a,b:a[2]!=100 and b[2]!=100))
 # model-error vs amount-error where both are rejected; overlap a=101 tests priority rather than separate invalid values.
 err=[(0,0,0,m,101) for m in range(256)]
 cases.append(case('shadow-reject-priority','Shadow.Wire5.B3.U8.U8','all flags false, amount=101 fixed (invalid) and model any u8','coarse reject Boolean','model-error first',err,lambda x:'reject',lambda x:valerr(x)=='model','exhaustive all 256 model bytes at just-invalid amount; min one byte delta1',sA))
 # Full storage witness family: one fixed active Master; one canonical tail baseline plus
 # all one-entry enum replacements + all transpositions. This is a complete distance<=1
 # domain for validity; distance<=2 for other permutations (other nonpermutation rows are irrelevant).
 base=(1,)+canonical((4,)); rows={base};v=base[1:]
 for i in range(1,22):
  for x in STD:
   if x!=v[i]:rows.add((1,)+v[:i]+(x,)+v[i+1:])
 for i,j in itertools.combinations(range(1,22),2):
  t=list(v);t[i],t[j]=t[j],t[i];rows.add((1,)+tuple(t))
 def strict(r):return len(set(r[1:]))==22
 def same_prefix(r):return (r[0],r[1])
 cases.append(case('wave-original-validity','Wave.Array22.Enum.Count','count=1; active=[Master]; fixed canonical baseline, change only omitted stable enum tail','engine canonical output','original Rust full storage validity',sorted(rows),same_prefix,strict,'all single-coordinate tail edits from canonical baseline plus transpositions; Pareto exact Hamming lower bound1 and integer delta1',wA,threshold=lambda a,b:a==base and not strict(b)))
 valid=[x for x in rows if strict(x)]
 cases.append(case('wave-whole-tail-canonicality','Wave.Array22.Enum.Count','same active count and Master; both valid Rust complete permutations; canonical baseline','projected active wire and reconstructed record','original physical tail equals canonical tail',sorted(valid),same_prefix,lambda x:x==base,'all transpositions of 21 omitted stable values plus baseline; permutations cannot differ at exactly one index; delta>=2 attained by adjacent swap',wA))
 # For the append local side effect, constrain last-Master and valid enum tokens,
 # focus duplicate rejection. This removes confounders for range/length checks.
 seqs=[s+(4,) for n in range(1,4) for s in itertools.product(STD,repeat=n-1)]
 rejected=[s for s in seqs if not append(s)[0]]
 cases.append(case('wave-reject-local-prefix','Wave.QmlIntegralList.FreshDestination','all entries known enums; last Master; duplicate rejection; same length; first entry equal; compare nonempty prefix lengths','coarse reject + length and first token','append wrote at least two tokens before rejection',rejected,lambda x:(len(x),x[0],False),lambda x:len(append(x)[1])>=2,'all last-Master enum words length<=3, length1 none reject and length2 only [4,4] rejects; thus length3 minimal. Single-coordinate delta1 attained',wA+['wave/caller']))

 ports={
  'Shadow.Wire5.B3.U8.U8':{'layout':'tuple','fields':[['present','bool01'],['enabled','bool01'],['bypassed','bool01'],['model','u8'],['amount','u8']]},
  'Shadow.ControllerAmount.PreHook':{'layout':'tuple','fields':[['state_bits_p_e_b','u3'],['old_amount','u8'],['requested','i32'],['active','bool01'],['locked','bool01']]},
  'Wave.Array22.Enum.Count':{'layout':'count_then_array','count':'u8','element':'stable_enum_0_21','length':22},
  'Wave.QmlIntegralList.FreshDestination':{'layout':'list','element':'stable_enum_0_21','max_len':22,'destination':'fresh_empty_owned_local'}
 }
 transitions={
 'shadow-raw-vs-return':('PROVED_LOCAL_MIXED_FIBER','source reachable raw input before canonicalization UNKNOWN','keep original presence bit or verify input is canonical; source witness isolates loss'),
 'shadow-zero-controller':('PROVED_RUST_API_LOCAL_DISTINCTION','actual setter admission and hook-entry initially UNKNOWN','replay exact actual setter and callback boundary on adjacent slider values; downstream behavior remains UNKNOWN'),
 'shadow-reject-priority':('PROVED_LOCAL_TERMINAL_DIFFERENCE','policy concern only, product impact UNKNOWN','native model/amount simultaneous-invalid control; preserve provenance in terminal'),
 'wave-original-validity':('PROVED_LOCAL_MIXED_FIBER','production malformed-tail reachability UNKNOWN','single-coordinate omitted-tail violation isolates original validation question'),
 'wave-whole-tail-canonicality':('PROVED_LOCAL_MIXED_FIBER','full storage observer availability UNKNOWN','two-coordinate permutation distinguishes full record from active wire'),
 'wave-reject-local-prefix':('PROVED_LOCAL_EFFECT_DIFFERENCE','caller prefix escape/continuation effect initially UNKNOWN','replay exact caller early guard with modeled suffix sentinel; caller warning same while local write differs, other effects remain UNKNOWN')
 }
 for c in cases:
  prior,unknown,next_action=transitions[c['id']]
  c.update(prior_proof_status=prior,open_obligation=unknown,why_this_probe=next_action,
           contract_scope='finite source-projected equality/difference; no complete-product reachability or universal proof from replay')
 # Validate source-level execution contract before scheduling. The observation/query tags
 # and guard semantics are sealed independently in this script, not generated from native answers.
 return {'schema':'SBS.ProbeManifest.1','source_pins':PINS,'planning_code_sha256':sha(Path(__file__).read_bytes()),
 'prior_seals':{'shadow':PINS['shadow/accepted-proof'][1],'wave':PINS['wave/accepted-proof'][1]},
 'new_source_spans':{'shadow.setter':span(files['shadow/source-setter'],source_setter),'shadow.slider':span(files['shadow/ui-slider'],qml),'shadow.hook':span(files['shadow/edited-hook'],hook),'wave.caller.early':span(wsrc,early)},
 'typed_ports':ports,'cases':cases,
 'controller_controls':[[6,100,-1,1,0],[6,100,101,1,0],[6,100,100,1,0],[6,100,0,0,0],[6,100,0,1,1],[2,100,0,1,0]],
 'not_proof_obligations':['real runtime reachability when active/locked state unknown','execution after actual Qt callback including signals/preview scheduler','whether amount0 policy is intended','whole FFI ABI and serde','all caller branches / prior local or durable effects','arbitrary source lowering, external concurrency or invariant closure'],
 'manifest_status':'candidate scoped probe; native replay required before accepting; do not equate empirical witness with universal proof of production safety'}
if __name__=='__main__':print(json.dumps(plan(),indent=2,sort_keys=True))
