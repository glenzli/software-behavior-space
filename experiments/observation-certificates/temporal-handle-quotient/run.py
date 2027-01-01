from pathlib import Path
from itertools import product,combinations
from random import Random
from pins import verify,need
from model import *
import re,json,sys,subprocess

def source_js(d):
 p='shadow/apps/desktop/src/edit_preview_contract.hpp'
 T=lambda key:d[p]['snippets'][key]['text']
 a=T('accept')
 # Isolated source pure predicate body, replace C++ interface with equivalent
 # exact JS BigInt input values and strings for enum names. No C++ compilation.
 for a0,b in [
 ('[[nodiscard]] constexpr bool accepts_edit_preview(','function accepts_edit_preview('),
 ('[[nodiscard]] constexpr bool can_present_edit_preview(','function can_present_edit_preview('),
 ('const EditPreviewGeneration result','result'),
 ('const std::uint64_t current_photo','current_photo'),
 ('const std::uint64_t current_revision','current_revision'),
 ('const std::uint64_t current_before_revision = 0','current_before_revision = 0n'),
 ('const std::uint64_t current_gesture = 0','current_gesture = 0n'),
 (') noexcept {',') {'),('EditPreviewKind::NeutralBefore','"NeutralBefore"'),('EditPreviewKind::Current','"Current"'),('EditPreviewPolicy::Interactive','"Interactive"'),('current_gesture != 0','current_gesture != 0n'),('current_gesture == 0','current_gesture == 0n')]:
  need(a0 in a,'missing expected source fragment '+a0);a=a.replace(a0,b)
 k=T('kind').replace('[[nodiscard]] constexpr EditPreviewKind edit_preview_kind(const EditPreviewPolicy policy) noexcept','function kind(policy)').replace('EditPreviewPolicy::NeutralBefore','"NeutralBefore"').replace('EditPreviewKind::NeutralBefore','"NeutralBefore"').replace('EditPreviewKind::Current','"Current"')
 f=d['paint/src/editor/file-stream.ts']['snippets']['packet']['text'].split('export async function appendFileChunks')[0]
 f=f.replace("ticket: Pick<FileTicket, 'id'>","ticket").replace('chunk: BlobPart','chunk')
 return k+a+f+"""
const input=JSON.parse(require('fs').readFileSync(0,'utf8'));
function R(v){let [policy,photo,current_revision,before_revision,parameter_gesture,render_token]=v;return {policy,photo:BigInt(photo),current_revision:BigInt(current_revision),before_revision:BigInt(before_revision),parameter_gesture:BigInt(parameter_gesture),render_token:BigInt(render_token),kind(){return kind(policy)}}}
(async()=>{
 const signatures=input.records.map(v=>{const r=R(v);return input.contexts.map(c=>{const [p,cur,b,g]=c.map(BigInt);return (accepts_edit_preview(r,p,cur,b)?'1':'0')+(can_present_edit_preview(r,p,cur,g)?'1':'0')}).join('')});
 const packet=[];
 for(const x of input.packets){const q=await filePacket({id:Number(x)})(new Uint8Array([5,9]));packet.push(Array.from(new Uint8Array(q)));}
 console.log(JSON.stringify({signatures,packet}));
})()
"""
def main(base):
 d=verify(json.loads((base/'sources.json').read_text()))
 rng=Random(225)
 # independently compare exact quotient by complete response signature.
 rec=list(product(POL,range(3),range(3),range(3),range(3),range(2)))
 ctx=list(product(range(3),repeat=4))
 # Wide integer comparisons near uint64 boundary, explicit wrap examples,
 # distinct render tokens irrelevant to either of these specific pure predicates.
 u=2**64-1
 wide=[('Interactive',1,u-1,0,2,3),('Interactive',1,0,0,2,u),
       ('Settled',1,u,0,0,4),('NeutralBefore',1,0,u,0,5)]
 wctx=[(1,0,0,2),(1,u,u,0),(1,u-1,0,2),(1,1,u,2)]
 packets=[0,1,2**31-1,2**31,2**32-1]+[rng.randrange(2**32) for _ in range(125)]+[2**32+7,-1,3.75,2**53+1]
 inp={'records':rec+wide,'contexts':ctx+wctx,'packets':packets}
 # BigInt conversion input uses strings; malformed JS Number packet examples
 # explicitly represented as controlled Number values after decoding.
 inp['records']=[(r[0],*(str(x) for x in r[1:])) for r in inp['records']]
 inp['contexts']=[[str(x) for x in c] for c in inp['contexts']]
 raw=subprocess.run(['node','-e',source_js(d)],input=json.dumps(inp),text=True,capture_output=True,timeout=15)
 need(raw.returncode==0,raw.stderr)
 O=json.loads(raw.stdout)
 for r,s in zip(rec+wide,O['signatures']):
  expected=''.join(str(int(accepts(r,*c)))+str(int(present(r,*c))) for c in ctx+wctx)
  assert s==expected
 # Confirm coarsest query-specific partition over bounded domain (not just safe
 # sufficient support): compare canonical keys iff full response vectors equal.
 forward=[{},{}];reverse=[{},{}]
 for r,s in zip(rec,O['signatures']):
  for i,k in enumerate([qexact(r),qpresent(r)]):
   key=tuple(k);sig=s[i::2]
   assert forward[i].setdefault(key,sig)==sig
   assert reverse[i].setdefault(sig,key)==key
 for x,p in zip(packets,O['packet']):
  # JS Number conversion → ToUint32 modulo / truncation; Rust little endian.
  z=int(float(x))%(2**32)
  assert p==list(z.to_bytes(4,'little'))+[5,9]
 # Temporal coloring: interval expiry includes admitted delay duration.
 N=0;max_needed=0;collapse_examples=[];temporal_oracles=0
 for _ in range(200):
  n=rng.randint(1,7)
  I=[(lo:=rng.randrange(10),lo+rng.randrange(5)) for j in range(n)]
  expiry=[(a,b+rng.randrange(4)) for a,b in I]
  k,assignment=color(expiry)
  assert k==peak(expiry)==oracle_color(expiry)
  assert all(assignment[i]!=assignment[j] or not overlaps(expiry[i],expiry[j]) for i,j in combinations(range(n),2))
  N+=1;max_needed=max(k,max_needed)
  # Independent actual fresh/stale decision fibers over closed discrete time.
  # Arbitrary coloring as well as optimum, full delay-window model.
  for palette in [assignment,[rng.randrange(max(1,k)) for _ in I]]:
   R=[]
   for j,((birth,end),(_,expiry_end)) in enumerate(zip(I,expiry)):
    for t in range(birth,expiry_end+1):
     R.append(((t,palette[j]),{('accept',j)} if t<=end else {('reject',None)},j))
   good=all(exact_observer(R).values())
   proper=all(palette[i]!=palette[j] or not overlaps(expiry[i],expiry[j]) for i,j in combinations(range(n),2))
   assert good==proper
   temporal_oracles+=1
  if peak(I)<k:collapse_examples.append((peak(I),k))
 chain=[(j,j) for j in range(8)];extended=[(a,b+3) for a,b in chain]
 assert peak(chain)==1 and color(extended)[0]==4
 # Exact conditional observer feasibility. Independent enumerate all deterministic
 # decision maps on small finite observer images, compare maximal-safe accepting set.
 observer=0;action_tests=0
 for _ in range(180):
  n=rng.randint(1,7);rows=[(rng.randrange(3),bool(rng.randrange(2))) for j in range(n)]
  obs=sorted(set(o for o,g in rows));safe=maximal_safe(rows);valid=[]
  for bits in product([False,True],repeat=len(obs)):
   F=dict(zip(obs,bits))
   if all(not F[o] or g for o,g in rows):valid.append({o for o,g in F.items() if g})
  assert safe in valid and all(s<=safe for s in valid)
  assert any(all(dict(zip(obs,bits))[o]==g for o,g in rows) for bits in product([False,True],repeat=len(obs))) == all(len({g for q,g in rows if q==o})==1 for o in obs)
  observer+=1
  actions=[(rng.randrange(3),{k for k in range(3) if rng.randrange(2)},j) for j in range(n)]
  D=exact_observer(actions);obs=sorted(D)
  possible=any(all(dict(zip(obs,pick))[o] in Q for o,Q,_ in actions) for pick in product(range(3),repeat=len(obs)))
  assert possible==all(D.values());action_tests+=1
 # The nonzero-token ring differs from the raw u64 increment count at zero skip.
 wrap=[]
 for bits in [2,3,4,32,64]:
  M=2**bits
  for t in [1,M-1]:
   f=lambda k: (t-1+k)%(M-1)+1
   assert f(M-2)!=t and f(M-1)==t
   g=lambda k:(t+k)%M
   assert g(M-1)!=t and g(M)==t
   wrap.append({'bits':bits,'key':t,'raw_cycle':M,'nonzero_candidate_cycle':M-1})
 order_checks=0
 for M in [4,8,16,32]:
  for P,F in product(range(M),repeat=2):
   rows=[(d%M,{('older' if d>0 else 'newer' if d<0 else 'equal')},d) for d in range(-F,P+1)]
   assert all(exact_observer(rows).values())==(P+F<M)
   order_checks+=1
 return {'order_quotient_checks':order_checks,'pure_guards':{'records':len(rec),'contexts':len(ctx),'extra_records':len(wide),'extra_contexts':len(wctx),'signature_tests':len(O['signatures'])*(len(ctx)+len(wctx))*2,'exact_classes':len(forward[0]),'presentation_classes':len(forward[1]),'wide_signatures':O['signatures'][-4:]},
 'packet':{'valid_u32':130,'controlled_out_of_domain':4,'last_four':O['packet'][-4:]},
 'intervals':{'oracles':N,'temporal_fiber_oracles':temporal_oracles,'extended_peak_exceeds_live':len(collapse_examples),'max_needed':max_needed,'chain_live_peak':1,'chain_extent_peak':4,'chain_colors':color(extended)[1]},
 'observer':{'binary_fiber_checks':observer,'action_intersection_checks':action_tests},
 'wrap':wrap}
if __name__=='__main__':
 b=Path(sys.argv[-1]).resolve() if len(sys.argv)>1 else Path('.')
 out=json.dumps(main(b),sort_keys=True,indent=2)+'\n'
 if '--verify' in sys.argv:need((b/'results.json').read_text()==out,'replay differs');print('exact replay passed')
 else:(b/'results.json').write_text(out);print(out[:1400])
