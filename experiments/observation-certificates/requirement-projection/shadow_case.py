"""Source-specific operational adapter and same-endpoint hidden-history probe."""
import hashlib,importlib.util,json,os,sys,tempfile,subprocess
from pathlib import Path
from collections import deque
LAB=Path(os.getenv('SBS_LAB','/Users/g4i/lab'));PRE=LAB/'code-formalization/experiments/observation-certificates/bounded-evaluability'
PINS={'source.py':'5726a735eb92d0b37c2ce7bde31f51a6a4c26d9e39d5d02ba334b70efdcfcbe7','bounded.py':'3a06a994e62d61f12b8d204ad4fe243c7c937fe5fab5fd4dc60b07ffb18c905b','run.py':'3581a4d434e5b83c0129cd5ac7d512e70ef991b5aabb928d41c5cea4486be429','results.json':'fff0a7cf69e84484c06b56bb7a494be7b698cd0795c9a7cc1e61d205b653c7c7'}
for k,h in PINS.items():
 if hashlib.sha256((PRE/k).read_bytes()).hexdigest()!=h:raise RuntimeError('accepted bounded certificate/checker drift '+k)
sys.path.insert(0,str(PRE))
spec=importlib.util.spec_from_file_location('accepted_bounded_driver',PRE/'run.py');old=importlib.util.module_from_spec(spec);spec.loader.exec_module(old)
from core import Issuer,require,digest,H,Refused
from bounded import validate_manifest,check_cert
from source import fragments,read_all,FIELDS,ACTIONS
def prior(issuer):
 accepted=json.loads((PRE/'results.json').read_text());m={}
 for facet,key in [('actual','actual'),('drop_enabled','private_drop_enabled')]:
  x=old.make(issuer,facet);v=validate_manifest(issuer,x)
  require(x==accepted['manifests'][key],'prior bounded manifest/source replay drift')
  r=accepted['results'][key];require(v['source_relation_sha256']==r['source_relation_sha256'] and v['bridge_sha256']==r['bridge_sha256'],'prior source-bound relation drift')
  m[key]=(x,v)
 return m,accepted
def observe(x,f):
 s,a=map(int,x.split(':'))
 if f=='p':return bool(s&4)
 if f=='e':return bool(s&2)
 if f=='b':return bool(s&1)
 if f=='a':return a
 raise Refused('observer not qualified')
def canonical_state(x):return observe(x,'p') or not( observe(x,'e') or observe(x,'b'))
def mathematical_projection(query,facet,h,x):
 if h==0:return ()
 if query=='SAFE_WORD_L':
  # Terminal is reached after exactly 101-a consecutive increment requests.
  # Only distances <= remaining horizon matter; collapse all greater distances.
  t=min(101-observe(x,'a'),h+1)
  return (t,observe(x,'e')) if facet=='private_drop_enabled' else (t,)
 elif query=='DESIGN_TRACE':
  return (observe(x,'p'),observe(x,'a'),observe(x,'e')) if facet=='private_drop_enabled' else (observe(x,'p'),observe(x,'a'))
 else:raise Refused('independent formula query')
def native_masked_trace(facet,path):
 frags=fragments(read_all()['source'],facet)
 # Same pinned exact source bodies used previously; no app or new compiler lowering.
 source='''#[derive(Clone,Copy)] enum RawFoundationDenoiseModel{RawNindPublicBayerRelease5_6_0}
 #[derive(Clone,Copy)] enum RecipeValidationError{InvalidRawFoundationDenoiseAmount(u8)}
 #[derive(Clone,Copy)] struct RawFoundationDenoise{present:bool,enabled:bool,bypassed:bool,model:RawFoundationDenoiseModel,amount_percent:u8}
 '''+frags['full']+'\nimpl RawFoundationDenoise{\n'+'\n'.join(frags[k] for k in [*FIELDS,'amount','absent'])+'\n}\n'+'''
 fn observe(x:RawFoundationDenoise){let _=match x.model{RawFoundationDenoiseModel::RawNindPublicBayerRelease5_6_0=>0}; 
 println!("{} {} {}",(x.present as u8)*4+(x.enabled as u8)*2+(x.bypassed as u8),x.amount_percent,(x.present||(!x.enabled&&!x.bypassed)) as u8);}
 fn main(){let mut x=RawFoundationDenoise::absent().with_amount_percent(0).ok().unwrap();observe(x);'''
 for a in path:
  if a=='increment_one':source+='x=x.with_amount_percent(x.amount_percent+1).ok().unwrap();observe(x);'
  else:
   require(a in ACTIONS,'probe opcode')
   source+='x=x.with_'+a[:-1]+'('+('true' if a[-1]=='1' else 'false')+');observe(x);'
 source+='}'
 with tempfile.TemporaryDirectory(prefix='sbs-endpoint-mask-') as tmp:
  p=Path(tmp);(p/'trace.rs').write_text(source)
  subprocess.run(['rustc','--edition=2024','-C','opt-level=1','trace.rs','-o','trace'],cwd=p,check=True,timeout=30,capture_output=True)
  data=subprocess.run([str(p/'trace')],cwd=p,check=True,timeout=15,capture_output=True).stdout
 rows=[tuple(map(int,l.split())) for l in data.decode().splitlines()]
 require(len(rows)==len(path)+1,'native probe length')
 return {'generated_source_sha256':H(source.encode()),'native_observation_stream_sha256':H(data),'states':[f'{f}:{a}' for f,a,c in rows],'canonical_validity':[bool(c) for f,a,c in rows]}
def hidden_history_probe(issuer,left,right):
 ma,va=left;mb,vb=right;check_cert(issuer,ma,va);check_cert(issuer,mb,vb)
 require(ma['scope']==mb['scope'] and ma['actions']==mb['actions'] and ma['initial']==mb['initial'] and len(ma['initial'])==1 and ma['coarse_design']==mb['coarse_design'],'source-qualified comparison scope')
 start=ma['initial'][0];actions=ma['actions'];ea=ma['edges'];eb=mb['edges'];ba=va['bridge'];bb=vb['bridge']
 # We search FULL RAW owner returns after the failed design boundary solely to
 # find a masked-history diagnostic. For actual safety proof the failed prefix
 # has already terminated the property monitor. Do not claim refinement later.
 # Product state includes a bit indicating that an original-refines vs mutant-
 # violation edge already happened, so merging pair states does not lose this history.
 frontier={(start,start,False):[]};seen=set(frontier);sizes=[len(frontier)];found=None
 for depth in range(1,8):
  new={}
  for (x,y,seenbad),path in sorted(frontier.items()):
   for a in actions:
    l=ea[x+'|'+a];r=eb[y+'|'+a]
    if l['tag']!='VALUE' or r['tag']!='VALUE':continue
    diverged=seenbad or (ba[x+'|'+a]['kind']=='REFINES' and bb[y+'|'+a]['kind']=='VIOLATES')
    st=(l['state'],r['state'],diverged)
    if st not in seen:new.setdefault(st,path+[a])
  seen.update(new);frontier=new;sizes.append(len(frontier))
  matches=[(st,path) for st,path in new.items() if st[0]==st[1] and st[2]]
  if matches:
   found=min(matches,key=lambda item:item[1]);break
 require(found is not None,'no masked-history witness in bounded BFS')
 st,path=found
 trace=[];x=y=start
 trace.append({'step':0,'left':x,'right':y,'left_canonical':canonical_state(x),'right_canonical':canonical_state(y)})
 for i,a in enumerate(path,1):
  l=ea[x+'|'+a];r=eb[y+'|'+a];lv=ba[x+'|'+a]['kind'];rv=bb[y+'|'+a]['kind'];x=l['state'];y=r['state']
  trace.append({'step':i,'action':a,'left':x,'right':y,'left_canonical':canonical_state(x),'right_canonical':canonical_state(y),'left_design_bridge':lv,'right_design_bridge':rv})
 require(trace[-1]['left']==trace[-1]['right'] and any(t.get('right_design_bridge')=='VIOLATES' and t.get('left_design_bridge')=='REFINES' for t in trace),'masked trace not diagnostic')
 require(len(path)==3 and path==['enabled1','present0','enabled0'],'calibration shortest hidden history')
 require(all(observe(t['left'],'p')==observe(t['right'],'p') and observe(t['left'],'a')==observe(t['right'],'a') for t in trace),'coarse pair itself should hide violation')
 discrimination=[t['step'] for t in trace if t['left_canonical']!=t['right_canonical']]
 require(discrimination==[2],'minimal canonical checkpoint')
 na=native_masked_trace('actual',path);nb=native_masked_trace('drop_enabled',path)
 require(na['states']==[t['left'] for t in trace] and nb['states']==[t['right'] for t in trace] and na['canonical_validity']==[t['left_canonical'] for t in trace] and nb['canonical_validity']==[t['right_canonical'] for t in trace],'native masked history mismatch')
 q={'kind':'MINIMAL_SAME_ENDPOINT_HISTORY_PROBE','left_manifest':va['manifest_sha256'],'right_manifest':vb['manifest_sha256'],
    'left_bridge':va['bridge_receipt'],'right_bridge':vb['bridge_receipt'],'same_scope':va['scope_sha256'],'independent_design':va['coarse_design_sha256'],
    'initial':start,'legal_actions':actions,'length':len(path),'actions':path,'steps':trace,
    'search_new_product_state_counts':sizes,'minimality':'breadth-first on exact full structurally typed normal-return source pair transition relation with seen violation bit; all product states exhausted at prior depths; no same-final-state/violation word shorter',
    'minimal_observation_plan':{'checkpoints':[2],'observer':'physical canonical validity C=p∨(!e&&!b), or raw enabled bit for this exact trace; one Boolean result, no smaller nonempty observation can distinguish',
      'full_exact_final_state_discrimination':False,'raw_presence_amount_at_every_checkpoint_discrimination':False},
    'source_native':{'actual':na,'private_drop_enabled':nb},
    'important_cut':'after first mutant violation, design monitor has already failed. Third raw owner call is synthetic diagnostic in full qualified structural source relation, NOT continued safe-admitted trace or product runtime claim. All native returns normal.'}
 return {**q,'probe_receipt':issuer.issue({'kind':'QUALIFIED_MASKED_HISTORY_PROBE','binding':digest(q)})}
