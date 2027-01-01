from budget import *
from sourcepins import *
import random,subprocess,sys,copy
def enc(o):
    if isinstance(o,Q):return str(o.numerator)+'/'+str(o.denominator)
    if isinstance(o,dict):return {k:enc(v) for k,v in o.items()}
    if isinstance(o,(list,tuple)):return [enc(v) for v in o]
    return o
def rd(a):return dict(zip(('x','y','width','height'),a))
def ar(a):return tuple(a[k] for k in ('x','y','width','height'))
def pd(a):return {'x':a[0],'y':a[1]}
def ev(a):return {'clientX':a[0],'clientY':a[1]}
def cam(scale,pan=(0,0)):return {'scale':scale,'pan':pd(pan)}
def cfg(frame,size=(100,100),scale=1,pan=(0,0),stage=(0,0)):
    return {'frame':rd(frame),'size':{'width':size[0],'height':size[1]},'camera':cam(scale,pan),'stage':{'left':stage[0],'top':stage[1]}}
def call(g,a,b,previews=None,end=None,store=None):
    z={'kind':'drag','config':g,'start':ev(a),'end':ev(b),'previews':[ev(x) for x in previews or []]}
    if end:z['endConfig']=end
    if store:z['storeFrame']=rd(store)
    return z
def key(dx,dy,frame,store=None):
    z={'kind':'key','delta':pd((dx,dy)),'frame':rd(frame)}
    if store:z['storeFrame']=rd(store)
    return z
def node_oracle(R,tests):
    s=js(R)+'''
const fs=require("node:fs");
const cases=JSON.parse(fs.readFileSync(0,"utf8"));
let stage,cameraRef,size,doc;
function configure(c){
 stage={current:{getBoundingClientRect:()=>c.stage}};
 cameraRef={current:c.camera};
 size=c.size;doc={frame:c.frame};
}
function assertPlain(mask){if(mask.edits||mask.boundary)throw Error("non-plain-mask outside oracle");}
const result=cases.map(c=>{
 let mask=c.mask;const steps=[];
 for(const a of c.actions){
  assertPlain(mask);let t,frame,base=null,end=null,startView=null,endView=null,prevCount=0,delta=null;
  if(a.kind==="drag"){
   configure(a.config);frame=doc.frame;startView=viewport(cameraRef.current,size,doc.frame);
   base=worldPoint(a.start);const active={start:base,mask,corner:undefined};
   for(const e of a.previews){active.preview=selectionDrag(active,frame,worldPoint(e));prevCount++;}
   if(a.endConfig)configure(a.endConfig);frame=doc.frame;endView=viewport(cameraRef.current,size,doc.frame);
   end=worldPoint(a.end);delta={x:end.x-base.x,y:end.y-base.y};
   t=selectionDrag(active,frame,end);
  }else {frame=a.frame;delta=a.delta;t=moveSelection(mask,frame,delta);}
  const transformed=transformSelection(mask,t);
  const committed=clipMask(transformed,a.storeFrame||frame);
  steps.push({transform:t,transformed,committed,delta,base,end,startView,endView,previewCount:prevCount,clipIdentity:transformed===committed});
  mask=committed;if(!mask)break;
 }
 return steps;
});
process.stdout.write(JSON.stringify(result,(_,v)=>typeof v==="number"&&!Number.isFinite(v)?String(v):v));
'''
    p=subprocess.run(['node','-e',s],input=json.dumps(tests,allow_nan=False),text=True,capture_output=True,check=True,timeout=15)
    return json.loads(p.stdout)
def main(root):
    R=verify(json.loads((root/'sources.json').read_text()))
    out={'predecessor':PREV,'source_pins':{k:{'path':v['path'],'full_sha256':v['full_sha256'],'snippets':{i:z['sha256'] for i,z in v['snippets'].items()}} for k,v in R.items()},
         'numeric_contract':{},'source_oracles':{},'counterexamples':{},'precision_planning':{}}
    b=world_error(2000,1000,Q(1,128),2**24);E=b['delta_total'];out['numeric_contract']['worldpoint_composed_error']=b
    rng=random.Random(2001);tests=[];meta=[]
    for j in range(48):
        fx=rng.randint(-10000000,10000000);fy=rng.randint(-10000000,10000000);w=rng.randint(40,1000);h=rng.randint(40,1000)
        F=(fx,fy,w,h);mw=rng.randint(1,w);mh=rng.randint(1,h);M=(fx+rng.randint(0,w-mw),fy+rng.randint(0,h-mh),mw,mh);stable_integer(M,F)
        actions=[];inputs=[]
        for i in range(24):
            scale=None if i%6==0 else rng.choice([.02,.5,1.,2.,.125,.731]);size=(rng.randint(100,1200),rng.randint(100,1200));pan=(rng.uniform(-200,200),rng.uniform(-200,200));stage=(rng.uniform(-1000,1000),rng.uniform(-1000,1000));g=cfg(F,size,scale,pan,stage)
            p0=(rng.uniform(-1000,1000),rng.uniform(-1000,1000));p1=(rng.uniform(-1000,1000),rng.uniform(-1000,1000))
            actions.append(call(g,p0,p1,[(p0[0]+(p1[0]-p0[0])*.25,p0[1]+(p1[1]-p0[1])*.25)]))
            inputs.append((scale,size,pan,stage,p0,p1))
        tests.append({'mask':rd(M),'actions':actions});meta.append((M,F,inputs))
    ans=node_oracle(R,tests);n=0;round_unique=0;maxerr=Q(0);clips=0
    for (M,F,inputs),steps in zip(meta,ans):
        need(len(steps)==len(inputs),'unexpected null commit')
        for (scale,size,pan,stage,p0,p1),z in zip(inputs,steps):
            s=z['startView']['scale'];view=z['startView']['view'];need(s>=1/128 and all(abs(view[k])<=2**24 for k in ('x','y')) and z['startView']==z['endView'],'actual arithmetic qualifier')
            py=py_delta(F,{'scale':scale,'pan':pan},size,stage,p0,p1)
            act=(z['delta']['x'],z['delta']['y']);need(py==act,'independent primitive source reference')
            for i in range(2):
                ideal=(Q(p1[i])-Q(p0[i]))/Q(s);err=abs(Q(act[i])-ideal);need(err<=E,'composed error exceeded');maxerr=max(maxerr,err)
                L,U=quantized_interval(ideal,ideal,E);q=machine_round(act[i]);need(L<=q<=U,'quantizer bound')
                if L==U:need(q==L,'unique cell');round_unique+=1
                actual=z['transform'][('x','y')[i]]
                want=clamp(q,F[i]-M[i],F[i]+F[i+2]-M[i]-M[i+2])
                need(actual==want,'move clamp mismatch')
            new=(M[0]+int(z['transform']['x']),M[1]+int(z['transform']['y']),M[2],M[3]);stable_integer(new,F)
            need(ar(z['committed'])==new and ar(z['transformed'])==new and z['clipIdentity'],'exact integer transform / clip')
            M=new;n+=1;clips+=z['clipIdentity']
    out['source_oracles']['integer_gestures']={'commits':n,'exact_independent_world_delta_machine_checks':2*n,'unique_rounding_axes':round_unique,'clip_identity_count':clips,'max_observed_dyadic_error':maxerr,
       'scope':'fixed same viewport/stage/frame and plain contained bounded integer mask per commit; no actual UI or store executed'}
    # Synthetic source boundary tests render no content.
    F=(10000000,0,100,100);M=(10000010,10,10,10);G=cfg(F,(100,100),1)
    near=math.nextafter(.5,0)
    tie={'mask':rd(M),'actions':[call(G,(0,0),(near,0))]}
    # Same source mask/identity but changing camera violates the stable seam.
    f=(0,0,1000,1000);m=(400,400,100,100);g0=cfg(f,(800,800),1);g1=cfg(f,(800,800),.5)
    camera={'mask':rd(m),'actions':[call(g0,(100,100),(100,100),end=g1)]}
    # Plain fractional box satisfies local parser width threshold but
    # rounded endpoint reconstruction can shrink it below the threshold.
    frac={'mask':rd((10000010,10,1e-8,10)),'actions':[key(1,0,F)]}
    # Commit frame seam differs: clipMask is projection, not shape preservation.
    frame={'mask':rd((80,10,20,10)),'actions':[key(0,0,(0,0,100,100),store=(0,0,85,100))]}
    # Repeated independent commits vs one frozen-baseline gesture.
    f=(0,0,1000,1000);m=(100,100,20,20);g=cfg(f,(1000,1000),1)
    many={'mask':rd(m),'actions':[call(g,(0,0),(.49,0))]*100}
    one={'mask':rd(m),'actions':[call(g,(0,0),(49,0),[(.49*i,0) for i in range(1,100)])]}
    # Repeated bounded +0.51 inputs produce violating 6th move.
    fs=(0,0,100,100);ms=(40,40,20,20);gs=cfg(fs,(100,100),1)
    horizon={'mask':rd(ms),'actions':[call(gs,(0,0),(.51,0))]*6}
    # Saturating upper clamp collapses disparate precision outcomes.
    satA={'mask':rd((79,20,20,20)),'actions':[key(1,0,fs)]};satB={'mask':rd((79,20,20,20)),'actions':[key(3,0,fs)]}
    Z=node_oracle(R,[tie,camera,frac,frame,many,one,horizon,satA,satB])
    a,c,d,f0=Z[0][0],Z[1][0],Z[2][0],Z[3][0]
    need(Q(near)<Q(1,2) and a['delta']['x']==.5 and a['transform']['x']==1,'half-grid source counterexample')
    need(c['transform']['x']==-300 and c['delta']['x']==-300,'unstable camera seam counterexample')
    need(0<d['committed']['width']<1e-8,'fractional width reconstructed below codec premise')
    need(f0['committed']['width']==5 and not f0['clipIdentity'],'frame seam')
    need(Z[4][-1]['committed']['x']==100 and Z[5][0]['committed']['x']==149 and Z[5][0]['previewCount']==99,'preview accumulation counterexample')
    need(Z[6][4]['committed']['x']==45 and Z[6][5]['committed']['x']==46,'actual horizon witness')
    need(Z[7][0]['committed']['x']==Z[8][0]['committed']['x']==80,'projection reset')
    out['counterexamples']={
      'world_rounding_crosses_half_grid':{'ideal_exact_delta':Q(near),'machine_delta':a['delta']['x'],'machine_move':a['transform']['x'],'source_trace':a,'actual_pointer_reachability':'synthetic frozen helper input'},
      'camera_change_even_stationary_pointer':{'source_trace':c,'meaning':'identity of mask alone does not prove stable viewport scale/origin; no real gesture reachability claim'},
      'fractional_width_not_integer_lattice':{'initial_width':1e-8,'after':d['committed']['width'],'source_trace':d,'meaning':'below maskRectFrom codec minimum; actual save/load mapping and reachability unqualified'},
      'changed_store_frame':{'source_trace':f0,'meaning':'clip preserves containment but can trim width; stable frame through commitPreview/store read required for shape-preservation'},
      'many_preview_vs_many_commits':{'independent_commit_count':100,'independent_final_x':Z[4][-1]['committed']['x'],'one_gesture_preview_count':99,'one_gesture_final_x':Z[5][0]['committed']['x'],
          'meaning':'preview uses frozen start/mask, only pointer-up applies transform; per-gesture quantization may accumulate across independent commits; no accumulation from previews'},
      'bounded_horizon_witness':{'initial':ms,'first_possible_bad_H':6,'step5':Z[6][4]['committed'],'step6':Z[6][5]['committed'],'condition':'fixed source helper camera, .51 positive each gesture'},
      'clamp_reset':{'q1':Z[7][0]['committed'],'q3':Z[8][0]['committed'],'meaning':'all candidate moves toward same saturated endpoint can collapse error; idempotence alone does not guarantee reset for arbitrary future moves'}}
    # Precision planning as exact interval relation, then upper machine error.
    e=E;A=interval_delta((0,0),(Q(24,100),Q(26,100)),(Q(1,2),1));q0=quantized_interval(*A,e)
    B=interval_delta((0,0),(Q(24,100),Q(26,100)),(Q(3,5),1));q1=quantized_interval(*B,e)
    need(q0==(0,1) and q1==(0,0),'precision-guided source read')
    amb=quantized_interval(Q(1,2),Q(1,2),E);need(amb==(0,1),'half-grid ambiguous upper')
    need(clip_interval(79+1,79+3,0,80)==(80,80),'reset interval')
    out['precision_planning']['scale_refinement']={'coarse_delta':A,'coarse_round':q0,'refined_scale_delta':B,'refined_round':q1,'refined_margin':margin_single(*B,0),
      'boundary_half_grid_round_candidates':amb,'meaning':'qualify shared viewport then refine only scale or displacement if necessary; no probe needed if downstream clamp already constant'}
    # Runtime independent input intervals for each committed event, exact
    # monotone end extrema in the declared quantized alphabet.
    rng=random.Random(788);checks=0;reach=0
    for i in range(300):
        F=(0,rng.randrange(5,30));w=rng.randint(1,F[1]);cap=F[1]-w;l=rng.randint(0,cap);u=rng.randint(l,cap)
        p=rng.randint(-3,2);q=rng.randint(p,3);H=rng.randrange(15)
        a,b=l,u;la,ub=l,u
        for j in range(H):
            a=quantized_clip(a,p,F,w);b=quantized_clip(b,q,F,w);la=min(la,a);ub=max(ub,b)
        need(move_range((l,u),F,w,H,(p,q))==(a,b) and prefix_range((l,u),F,w,H,(p,q))==(la,ub),'independent quantized recurrence');checks+=1
        if i<40:
            K=set(range(l,u+1));S=set(K)
            for j in range(4):
                K={quantized_clip(x,d,F,w) for x in K for d in range(p,q+1)};S|=K
            need(move_range((l,u),F,w,4,(p,q))==(min(K),max(K)) and prefix_range((l,u),F,w,4,(p,q))==(min(S),max(S)),'tiny exhaustive alphabet')
            reach+=len(K)
    out['source_oracles']['quantized_interval']={'endpoint_recurrences':checks,'tiny_reachable_sets':40,'final_states_total':reach}
    H=5;q=quantized_interval(-Q(51,100),Q(51,100),E);need(q==(-1,1),'bounded action range')
    need(prefix_range((40,40),(0,100),20,H,q)==(35,45) and prefix_range((40,40),(0,100),20,H+1,q)==(34,46),'finite claim')
    Hbig=10**12;Q0=quantized_interval(-Q(49,100),Q(49,100),E);need(Q0==(0,0),'stable interior')
    out['precision_planning']['finite_numeric_guarantees']={'small_move_action_set':q,'safe_H5':prefix_range((40,40),(0,100),20,H,q),'H6_possible':prefix_range((40,40),(0,100),20,H+1,q),
        'subpixel_margin_H10^12':prefix_range((40,40),(0,100),20,Hbig,Q0),'subpixel_quantized_actions':Q0}
    # Error accumulation vs actual saturation reset.
    eps=Q(1,2)+E;A=error_chain(0,[(1,eps,None)]*10);B=error_chain(0,[(1,eps,None)]*5+[(1,eps,0)]+[(1,eps,None)]*4)
    need(A[-1]==10*eps and B[-1]==4*eps,'error budget recurrence')
    out['numeric_contract']['perturbation_vs_quantization']={'per_commit':eps,'ten_independent_commits_upper':A[-1],
       'qualified_common_projection_at_commit6_upper':B[-1],'fractional_width_preclip_error_for_bound_2^25':error_fractional_width(2**25),
       'scope':'reset only when same saturated cell independently established; otherwise nonexpansive projection does not remove already accumulated error'}
    # Negative checks keep seam/qualifier explicit.
    neg=0;t=copy.deepcopy(R);t['canvas']['snippets']['world']['text']+='x'
    for f in [lambda:verify(t),lambda:world_error(2000,1000,0,2**24),lambda:stable_integer((0,0,200,1),(0,0,10,10)),lambda:quantized_interval(1,0,E)]:
        try:f()
        except ValueError:neg+=1
        else:raise ValueError('invalid qualifier accepted')
    out['negative_checks']=neg;return enc(out)
if __name__=='__main__':
    root=Path(sys.argv[-1]) if len(sys.argv)>1 else Path('.');r=main(root);p=root/'results.json';b=(json.dumps(r,sort_keys=True,indent=2)+'\n').encode()
    if '--verify' in sys.argv:need(p.read_bytes()==b,'replay differs')
    else:p.write_bytes(b)
    print(json.dumps({'commits':r['source_oracles']['integer_gestures']['commits'],'numeric_oracle':r['source_oracles']['quantized_interval'],'negative':r['negative_checks'],'counterexamples':len(r['counterexamples'])},sort_keys=True))
