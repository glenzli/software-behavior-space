from seams import *
from pins import *
import random,subprocess,sys,copy
def enc(o):
    if isinstance(o,Q):return str(o.numerator)+'/'+str(o.denominator)
    if isinstance(o,dict):return {k:enc(v) for k,v in o.items()}
    if isinstance(o,(list,tuple)):return [enc(v) for v in o]
    return o
def node(R,data):
    s=js(R)+'''
const fs=require("node:fs"), d=JSON.parse(fs.readFileSync(0,"utf8"));
let trackSurface={height:100},gainCentibels=0;function pushCurrent(){}
const out={};
out.sb=d.sb.map(z=>{const p=editRegionRectField(z.rect,z.field,z.value);
  const commit=!sameRegionRect(p,z.rect);
  const normalized=commit?getRegionRect(z.rect,p):z.rect;
  return {p,commit,normalized};});
out.percent=d.percent.map(x=>percentIntent(...x));
out.same=d.same.map(x=>sameRegionRect(...x));
out.normalize=d.normalize.map(x=>{const v=getRegionRect(x,x);return [v,getRegionRect(v,v)];});
out.gain=d.gain.map(z=>{trackSurface.height=z.h;const q=yToGain(z.y);setGain(q);return {q,stored:gainCentibels};});
out.roundtrip=d.heights.map(h=>{trackSurface.height=h;return Array.from({length:3601},(_,i)=>{const g=i-2400,q=yToGain(gainToY(g));return q;});});
out.ids=d.ids.map(x=>{let r=BigInt(x),n=Number(r),back=BigInt(n);return {roundtrip:back.toString(),equal:r===back};});
const saved=Date.now;Date.now=()=>0;
const max=8640000000000000;let p=new Date(max-2).toISOString();out.date=[p];
for(let i=0;i<3;i++){try{p=nextProjectRevision(p);out.date.push(p);}catch(e){out.date.push(e.name);}}
Date.now=saved;
process.stdout.write(JSON.stringify(out));
'''
    p=subprocess.run(['node','-e',s],input=json.dumps(data),text=True,capture_output=True,check=True,timeout=12);return json.loads(p.stdout)
def R(x,w):return {'x':x,'y':.2,'width':w,'height':.2}
def rect_axis(x):return Q(x['x']),Q(x['width'])
def main(root):
    d=verify(json.loads((root/'sources.json').read_text()));rng=random.Random(2101)
    out={'prior':PREV,'source_hashes':{k:{'path':v['path'],'full_sha256':v['full_sha256'],'snippets':{i:z['sha256'] for i,z in v['snippets'].items()}} for k,v in d.items()},'storybook':{},'wave':{},'seam_theorems':{},'counterexamples':{}}
    # Exact weakest clamp seam and status-aware composition.
    n=0;mix=0;eq=0
    for j in range(900):
        m=Q(rng.randint(0,1),100);c=m+Q(rng.randint(0,90),100);v=m+Q(rng.randint(0,90),100);r=Q(rng.randint(-100,200),100)
        a,b=clip(r,m,c),clip(r,m,v)
        need(abs(a-b)==cdist(c,v,max(m,r)) and (a==b)==same_clamp(c,v,m,r),'weakest same-request clamp')
        n+=1;eq+=a==b
    for j in range(420):
        w=Q(rng.randint(5,70),100);x=(1-w)*Q(rng.randint(0,100),100);s=(x,w);k=rng.choice(['x','width'])
        h=Q(rng.randint(-8,8),10**7);t=(x+h,w) if 0<=x+h<=1-w else s
        u=s[0 if k=='x' else 1]+Q(rng.randint(-15,15),10**7);v=u+Q(rng.randint(-10,10),10**7)
        a,ba=fcommit(s,u,k);b,bb=fcommit(t,v,k);E=max(sup(s,t),abs(u-v))
        need(sup(field(*s,u,k),field(*t,v,k))<=E and sup(a,b)<=E+(TAU if ba!=bb else 0),'status-aware error theorem')
        mix+=ba!=bb
    out['seam_theorems']['clamp']={'checks':n,'equal_outputs':eq,'same_request_exact_condition':'caps equal OR clamped lower proposal <= min(caps)',
        'exact_discrepancy':'min(abs(c-d), max(0,max(m,u)-min(c,d)))','nonexpansive_product_metric':True,'suppression_status_mixed_checks':mix,
        'scope':'metric effect on touched field; full write-frame, branch status, revision identity separate'}
    # Build independent pure source oracle requests.
    sb=[];inputs=[]
    for j in range(360):
        w=rng.uniform(.05,.8);x=rng.random()*(1-w);field0=rng.choice(['x','width'])
        u=rng.uniform(-.1,1.1);sb.append({'rect':R(x,w),'field':field0,'value':u});inputs.append((Q(x),Q(w),Q(u),field0))
    # Approximate equality nontransitivity and source no-op display.
    a=R(.2,.2);b=R(.20000075,.2);c=R(.2000015,.2)
    sb.extend([{'rect':a,'field':'x','value':.2+0.999999e-6},{'rect':a,'field':'x','value':.2+1.000001e-6}])
    percent=[[.12345,.12345,'12.3'],[.12345,.12345,'12.4'],[.12345,.12344,'12.4'],[.12345,.12345,'12.30000001']]
    normtests=[R(.8000000005,.2),R(.2,.2),R(0.,1.0)]
    gdata=[];ginputs=[]
    for j in range(620):
        h=rng.randint(45,2048);y=rng.uniform(-2048,4096);gdata.append({'h':h,'y':y});ginputs.append((h,Q(y)))
    # Revision data clustered around each binary binade and signed bound.
    ids=set(range(0,40))
    for k in range(50,64):
        for i in range(-24,25):
            r=(1<<k)+i
            if 0<=r<=I64MAX:ids.add(r)
    for j in range(180):ids.add(rng.randrange(I64MAX+1))
    ids=sorted(ids);D={'sb':sb,'percent':percent,'same':[[a,b],[b,c],[a,c]],'normalize':normtests,'gain':gdata,'heights':[45,100,356,2033],'ids':list(map(str,ids))}
    Z=node(d,D);count=0;branch=0
    for (x,w,v,k),z in zip(inputs,Z['sb']):
        s=(x,w);p=field(x,w,v,k);m=rect_axis(z['p']);E=Q(1,2**52)
        need(sup(p,m)<=E,'source float field residual')
        actual=rect_axis(z['normalized']);asserted=norm(*p)
        if z['commit']:need(sup(actual,asserted)<=2*E,'source normalizer metric')
        else:need(sup(actual,p)<=TAU+2*E,'source suppress discrepancy')
        count+=1;branch+=z['commit']
    need(Z['same']==[True,True,False],'tolerance nontransitive')
    need(Z['percent'][0]['out'] is None and Z['percent'][1]['out']==.124 and Z['percent'][2]['out'] is None,'percent no-op/identity guard')
    need(not Z['sb'][-2]['commit'] and Z['sb'][-1]['commit'],'numeric suppression discontinuity')
    need(all(x==y for x,y in Z['normalize']),'normalizer idempotence')
    out['storybook']={'machine_field_chain_checks':count,'commit_count':branch,'percent_cases':Z['percent'],'nontransitive_geometry_guard':Z['same'],'near_tau_transition':Z['sb'][-2:],
      'normalization_cases':Z['normalize'],'normalizer_metric':'sup-norm nonexpansive over valid exact real numeric domain; same finite bounded input machine residual <= declared dyadic envelope'}
    # Coarse cap intervals and exact operation-conditioned support.
    A=(Q(1,5),Q(1,5));B=(Q(1,5),Q(3,10));low=Q(1,2);high=Q(3,4)
    out['storybook']['weak_seam_examples']={'old_rect':A,'new_rect':B,'interior_request':low,'old_new_interior':[field(*A,low,'x'),field(*B,low,'x')],
       'boundary_request':high,'old_new_clamped':[field(*A,high,'x'),field(*B,high,'x')],
       'note':'touched x output identical for interior despite differing widths; full rect payload would overwrite width, so not sufficient for original commit contract'}
    # Storybook string revision exact Date bound and token progress.
    need(Z['date'][-1]=='RangeError' and Z['date'][0]!=Z['date'][1]!=Z['date'][2],'Date boundary')
    H=horizon(DATE_MAX-100,3,DATE_MAX);need(H==33 and real_iso_step(DATE_MAX,0) is None,'dated horizon')
    out['storybook']['revision_bound']={'date_max_integer_millis':DATE_MAX,'safe_integer_limit':SAFE,'source_date_boundary':Z['date'],
       'conditional_example_start':DATE_MAX-100,'max_step_increment_millis':3,'guaranteed_valid_content_commits':H,
       'scope':'canonical valid prior Date string, integer now, qualified 1..3 increment, same local content/undo revision protocol; no external/reload identity promise'}
    # Wave conditional machine error and exact projection grid.
    unique=amb=0;maxerr=Q(0)
    for (h,y),z in zip(ginputs,Z['gain']):
        S=h-44;e=gain_error(S)['inverse_gain_pre_quantizer'];ideal=gain_raw(y,Q(h));L,U=50*jround((ideal-e)/50),50*jround((ideal+e)/50)
        need(L<=z['q']<=U and z['stored']==z['q'] and -2400<=z['stored']<=1200 and z['stored']%50==0,'wave numeric envelope')
        if L==U:unique+=1
        else:amb+=1
    tie=0;grid=0;off=0;examples=[]
    for h,arr in zip(D['heights'],Z['roundtrip']):
        e=gain_error(h-44)['roundtrip_gain_pre_quantizer'];need(e<1,'gain conditioning')
        for i,q in enumerate(arr):
            g=i-2400;L,U=50*jround((Q(g)-e)/50),50*jround((Q(g)+e)/50)
            need(L<=q<=U and abs(q-g)<=25,'wave roundtrip')
            if g%50==0:need(q==g,'idempotent gain lattice');grid+=1
            else:off+=1
            ideal=50*jround(Q(g,50))
            if q!=ideal:
                need(g%50==25,'only tie can change decision');tie+=1
                if len(examples)<6:examples.append({'height':h,'gain':g,'ideal_tie':ideal,'actual':q})
    out['wave']['gain_chain']={'direct_machine_inputs':len(ginputs),'unique_cell':unique,'ambiguous_upper':amb,'roundtrip_checks':sum(map(len,Z['roundtrip'])),'grid_fixed_checks':grid,'off_grid':off,
       'actual_tie_differences':tie,'tie_examples':examples,'max_roundtrip_error_cB':25,'machine_budget_height45':gain_error(1),'machine_budget_height2033':gain_error(1989),
       'scope':'standalone pure numeric QML functions; integer track height, finite y; C++/Rust exact int16 gain only if transport and all other graph validation qualified'}
    A= gain_interval((46,46),(116,117));B=gain_interval((46,46),(116,118))
    need(A[1]==(0,0) and B[1]==(0,50),'weak gain-cell seam')
    out['wave']['weak_gain_seam']={'y':46,'height116_to117':A,'height116_to118':B,'half_cell_pixel_width_when_S72':Q(72,144),
       'meaning':'different height need not change numeric effect if normalized gain remains same quantization cell, stable geometry stronger than necessary; no need resolve height exactly for this output'}
    # Binary64 revision ID identity and synthetic atomic CAS comparison.
    exact=0;loss=0;out_range=0
    for r,z in zip(ids,Z['ids']):
        raw=int(z['roundtrip']);need(z['equal']==exact_id(r) and raw==int(float(r)),'revision binary64 oracle')
        exact+=z['equal'];loss+=not z['equal'];out_range+=raw>I64MAX
    r=SAFE+3;c=SAFE+4;need(expected(r)==c and not exact_id(r),'stale upward alias')
    r0=SAFE+1;need(expected(r0)==SAFE,'downward alias')
    need(expected(I64MAX) is None,'out-of-range conversion')
    H=horizon(SAFE-100,3);need(H==33,'identity horizon')
    out['wave']['revision_identity']={'tested_ids':len(ids),'exact':exact,'lossy':loss,'number_outside_signed_i64':out_range,'largest_all_contiguous_exact_id':SAFE,
       'exact_id_criterion':'bitlength<=53 OR divisible by 2^(bitlength-53)',
       'synthetic_stale_accept_if_exact_Qt_conversion':{'captured':r,'transmitted':expected(r),'later_current':c,'rust_exact_CAS_accepts':expected(r)==c,'actual_stale':r!=c},
       'synthetic_false_conflict':{'captured_current':r0,'transmitted':expected(r0),'rust_CAS_accepts':expected(r0)==r0},
       'signed_max_Number_rounds_to':int(float(I64MAX)),'signed_max_Qt_conversion':'UNKNOWN; outside signed qint64, do not assume wrap/saturate',
       'conditional_H_example':{'current':SAFE-100,'max_global_id_growth_per_step':3,'guaranteed_identity_through':H,'first_not_guaranteed':H+1,'possible_lossy_id':SAFE+1},
       'scope':'QML Number/double source and exact Rust CAS; Node models binary64, not actual Qt FFI. Transmitted integer exactness and actual extreme revision reachability are not established.'}
    # Nontransitivity of local tolerances/proof support; strict chain
    # accumulation is possible without an absolute anchor.
    tau=TAU;chain=[Q(i)*3*tau/4 for i in range(9)]
    need(all(abs(x-y)<tau for x,y in zip(chain,chain[1:])) and chain[-1]==6*tau,'tolerance accumulation')
    out['counterexamples']['tolerance_not_equivalence']={'adjacent_ok':True,'H8_anchor_error':chain[-1],'meaning':'do not use approximate sameRegionRect as quotient equality or revision identity; actual revision gate is separate'}
    neg=0;t=copy.deepcopy(d);t['wave_cas']['snippets']['cas']['text']+='!'
    for f in [lambda:verify(t),lambda:gain_error(0),lambda:horizon(SAFE+1,3),lambda:exact_id(-1)]:
        try:f()
        except ValueError:neg+=1
        else:raise ValueError('invalid qualification')
    out['negative_checks']=neg;return enc(out)
if __name__=='__main__':
    root=Path(sys.argv[-1]) if len(sys.argv)>1 else Path('.');r=main(root);p=root/'results.json';b=(json.dumps(r,sort_keys=True,indent=2)+'\n').encode()
    if '--verify' in sys.argv:need(p.read_bytes()==b,'byte replay')
    else:p.write_bytes(b)
    print(json.dumps({'sb':r['storybook']['machine_field_chain_checks'],'wave':r['wave']['gain_chain']['roundtrip_checks'],'revision':r['wave']['revision_identity']['tested_ids'],'negative':r['negative_checks']},sort_keys=True))
