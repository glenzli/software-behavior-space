from numeric import *
from sources import *
import random,subprocess,sys
def encode(o):
    if isinstance(o,Q):return f'{o.numerator}/{o.denominator}'
    if isinstance(o,dict):return {k:encode(v) for k,v in o.items()}
    if isinstance(o,(tuple,list)):return [encode(x) for x in o]
    return o
def direct_real(R,handle,dx,dy,snapping):
    x,y,w,h=R
    def C(z,l,u):return min(u,max(l,(snap(z) if snapping else z)))
    if handle=='move':return C(x+dx,0,1-w),C(y+dy,0,1-h),w,h
    l=x;t=y;r=x+w;b=y+h
    if handle.endswith('w'):l=C(l+dx,0,r-M)
    else:r=C(r+dx,l+M,1)
    if handle.startswith('n'):t=C(t+dy,0,b-M)
    elif handle.startswith('s'):b=C(b+dy,t+M,1)
    return l,t,max(M,r-l),max(M,b-t)
def rect_dict(R):return dict(zip(('x','y','width','height'),R))
def from_dict(R):return tuple(R[k] for k in ('x','y','width','height'))
def machine_apply(R,A):
    if A['kind']=='drag':return rect_apply(axis64,R,A['handle'],A['dx'],A['dy'],A['snap'])
    R=list(R);f=A['field'];i={'x':0,'y':1,'width':2,'height':3}[f];j=i%2
    x,w=axis64(R[j],R[j+2],A['value'],'field-x' if i<2 else 'field-w')
    R[j]=x;R[j+2]=w;return tuple(R)
def direct_node(d,cases):
    js=js_geometry(d)+'''
const fs=require("node:fs");
const Q=JSON.parse(fs.readFileSync(0,"utf8"));
function num(v){ if(v==="NaN")return NaN;if(v==="Infinity")return Infinity;if(v==="-Infinity")return -Infinity;return v; }
const out=Q.map(c=>{
 let r=c.initial;
 return c.actions.map(a=>{
   if(a.kind==="drag")r=dragRegionRect(r,a.handle,num(a.dx),num(a.dy),a.snap);
   else r=editRegionRectField(r,a.field,num(a.value));
   return r;
 });
});
process.stdout.write(JSON.stringify(out,(_,v)=>typeof v==="number"&&!Number.isFinite(v)?String(v):v));
'''
    P=subprocess.run(['node','-e',js],input=json.dumps(cases,allow_nan=False),text=True,capture_output=True,check=True,timeout=15)
    return json.loads(P.stdout)
def fraction(x):return Q(x)
def main(root):
    d=verify(json.loads((root/'sources.json').read_text()))
    R={'predecessor_manifest':PREV,'source_pins':{k:{'path':v['path'],'full_file_sha256':v['full_file_sha256'],'snippets':{i:q['sha256'] for i,q in v['snippets'].items()}} for k,v in d.items()},
       'certificates':{},'storybook':{},'wave':{},'paint':{},'limitations':[]}
    R['certificates']['real_relational_invariant']=affine_certificate();R['certificates']['binary64_geometry']=machine_certificate()
    rng=random.Random(1901);handles=['move','nw','ne','sw','se','w','e'];N=0
    for j in range(72):
        # Valid exact rational initial box, rational deltas including ties.
        w=Q(rng.randint(1,100),100);h=Q(rng.randint(1,100),100)
        x=(1-w)*Q(rng.randrange(1001),1000);y=(1-h)*Q(rng.randrange(1001),1000);R0=(x,y,w,h)
        for i in range(24):
            a=rng.choice(handles);dx=Q(rng.randint(-400,400),400);dy=Q(rng.randint(-400,400),400);sn=bool(rng.randrange(2))
            A=rect_apply(real_axis,R0,a,dx,dy,sn);B=direct_real(R0,a,dx,dy,sn)
            need(A==B and valid_real(A[0],A[2]) and valid_real(A[1],A[3]),'exact source real axis/rectangle mismatch');R0=A;N+=1
            if i%4==0:
                k=rng.choice(range(4));v=Q(rng.randint(-100,200),100);a=k%2
                x,w=real_axis(R0[a],R0[a+2],v,'field-x' if k<2 else 'field-w');z=list(R0);z[a]=x;z[a+2]=w;R0=tuple(z)
                need(valid_real(R0[0],R0[2]) and valid_real(R0[1],R0[3]),'field invariant');N+=1
    R['storybook']['exact_rational_operation_checks']=N
    # Exact source machine functions, only type erasure in 4 signatures.
    # Generate finite invariant inputs and long/large finite deltas in small
    # controlled sequences. No media, app or GUI execution.
    tests=[];python_paths=[];rng=random.Random(6782)
    for j in range(64):
        w=rng.uniform(M64,1);h=rng.uniform(M64,1);x=rng.random()*(1-w);y=rng.random()*(1-h)
        need(valid64(x,w) and valid64(y,h),'test machine initial domain')
        A=[];z=(x,y,w,h);path=[]
        for i in range(36):
            if i%5==0:
                a={'kind':'field','field':rng.choice(['x','y','width','height']),'value':rng.uniform(-2,2)}
            else:
                V=[rng.uniform(-2,2),rng.choice([-1,1])*1e308,0.0025,-0.0025]
                a={'kind':'drag','handle':rng.choice(handles),'dx':rng.choice(V),'dy':rng.choice(V),'snap':bool(rng.randrange(2))}
            z=machine_apply(z,a);need(valid64(z[0],z[2]) and valid64(z[1],z[3]),'machine closure failed')
            need(Q(z[0])+Q(z[2])<=1+EPS and Q(z[1])+Q(z[3])<=1+EPS,'machine dyadic page tolerance')
            A.append(a);path.append(z)
        tests.append({'initial':rect_dict((x,y,w,h)),'actions':A});python_paths.append(path)
    # Controlled actual source counterexamples vs overly strong/weak specs.
    w=.11;x=0.;R0=(x,.2,w,.2);a={'kind':'drag','handle':'move','dx':2.,'dy':0.,'snap':True}
    weak=(math.nextafter(C64,1),.2,M64,.2);b={'kind':'field','field':'width','value':.5}
    tests.extend([{'initial':rect_dict(R0),'actions':[a]},{'initial':rect_dict(weak),'actions':[b]},
                  {'initial':rect_dict(R0),'actions':[{'kind':'drag','handle':'move','dx':'NaN','dy':0.,'snap':True}]}])
    outputs=direct_node(d,tests);checks=0
    for path,O in zip(python_paths,outputs):
        need([from_dict(z) for z in O]==path,'frozen source Node vs machine reference');checks+=len(O)
    A=from_dict(outputs[-3][0]);B=from_dict(outputs[-2][0]);NAN=outputs[-1][0]
    need(Q(A[0])+Q(A[2])>1 and A[0]+A[2]==1 and valid64(A[0],A[2]),'strict-real counterexample')
    need(weak[0]+weak[2]==1 and weak[2]>=M64 and weak[0]>C64 and B[2]<M64,'weak machine invariant counterexample')
    need(NAN['x']=='NaN','NaN source boundary')
    tight=(.5,math.nextafter(.5,1));need(valid64(*tight) and Q(tight[0])+Q(tight[1])==1+EPS,'machine tolerance sharp in invariant')
    R['storybook']['machine_source_checks']=checks
    R['storybook']['boundary_probes']={
       'strict_stored_real_page_violation':{'initial':R0,'source_move':a,'result':A,'exact_dyadic_x_plus_w_minus_1':Q(A[0])+Q(A[2])-1,'rounded_sum':A[0]+A[2]},
       'weaker_rounded_page_invariant_not_inductive':{'initial':weak,'source_edit':b,'result':B,'width_below_M64':True,'missing_premise':'x<=fl(1-M64); actual caller reachability of weak shape unqualified'},
       'NaN_input_propagates':NAN,'sharp_dyadic_tolerance_admitted_state':tight}
    # Source-observed quantitative discrepancy between exact-real and
    # binary64 repeated unsnapped moves at the 45-step boundary.
    path_action={'kind':'drag','handle':'move','dx':-.002,'dy':0.,'snap':False}
    init=rect_dict((.39,.2,.2,.2))
    z=direct_node(d,[{'initial':init,'actions':[path_action]*45}])[0]
    end=z[-1]['x'];need(end<.3 and z[-2]['x']>.3,'machine movement boundary witness')
    # Use decimal contract widened to contain exact admitted binary initial
    # and displacement values; conservative rounding error bound.
    a=Q(.39);b=Q(.41);w64=Q(.2);delta64=Q(.002)
    need(a-45*delta64>=Q(.3) and b+45*delta64<=Q(.5),'dyadic exact-real H45')
    low,high,e=machine_unsnapped_bound(a,b,w64,delta64,44)
    need(low>=Q(.3) and high<=Q(.5),'certified finite machine radius')
    R['storybook']['machine_unsnapped_horizon']={'qualified_safe_through':44,'error_bound_H44':e,
       'certified_prefix_window_H44':[low,high],'actual_source_witness_step45_x':end,'comparison_window_min_literal':.3,
       'known_boundary_trajectory':'45 repetitions of frozen source unsnapped move dx=-.002 from x=.39; no real UI event executed',
       'real_arithmetic_safe_through':45,'note':'no transfer of non-Lipschitz snapped trajectories by this additive bound; rounding thresholds require own proof'}
    # Independent stepwise scalar oracle and explicit small reachable sets
    # of 3 displacement alternatives. Direct endpoint recurrence.
    n=0;reach_trials=0
    for j in range(500):
        w=M+Q(rng.randint(0,989),1000);cap=1-w;l=cap*Q(rng.randint(0,100),100);u=l+(cap-l)*Q(rng.randint(0,100),100)
        delta=Q(rng.randint(0,20),4000);H=rng.randrange(25);sn=bool(rng.randrange(2));v,w1=l,u;vl,wu=l,u
        for i in range(H):
            v=qclip(v-delta,0,cap,sn);w1=qclip(w1+delta,0,cap,sn);vl=min(vl,v);wu=max(wu,w1)
        need(interval(l,u,w,delta,H,sn,False)==(v,w1) and interval(l,u,w,delta,H,sn,True)==(vl,wu),'accelerated endpoint oracle');n+=1
        if j<48:
            K={l,u};P=set(K)
            for i in range(4):K={qclip(x+a,0,cap,sn) for x in K for a in (-delta,0,delta)};P|=K
            need(interval(l,u,w,delta,4,sn,False)==(min(K),max(K)) and interval(l,u,w,delta,4,sn,True)==(min(P),max(P)),'extreme paths attained');reach_trials+=len(K)
    R['storybook']['endpoint_oracle']={'recurrences':n,'small_reachable_sets':48,'final_distinct_states_total':reach_trials}
    X=Q(2,5);l=X-Q(1,100);u=X+Q(1,100);w=Q(1,5);delta=Q(1,500);window=(Q(3,10),Q(1,2))
    H=first_bad(l,u,w,delta,window,False);need(H==46,'real movement horizon')
    snapH=first_bad(Q(3,10),Q(3,10),w,Q(1,400),(Q(1,5),Q(2,5)),True);need(snapH==21,'snap asymmetry horizon')
    stopH=first_bad(Q(3,10),Q(3,10),w,Q(1,500),(Q(1,5),Q(2,5)),True);need(stopH is None,'snap small step stable')
    R['storybook']['move_horizons']={'unsnapped':{'initial_interval':[l,u],'width':w,'delta':delta,'window':window,'first_bad':H,'safe_through':H-1,'next_prefix':interval(l,u,w,delta,H)},
       'snapped_tie':{'input':Q(3,10),'delta':Q(1,400),'first_bad':snapH,'safe_through':snapH-1,'lower_translation':snap(-Q(1,400)),'upper_translation':snap(Q(1,400))},
       'snapped_below_half_grid':{'delta':Q(1,500),'first_bad':stopH},
       'huge_H_exact_range':{'H':10**12,'delta':Q(1,10**15),'range':interval(l,u,w,Q(1,10**15),10**12)},
       'unknown_width_relational':{'initial_x':[Q(1,10),Q(9,10)],'initial_width':[Q(1,10),Q(9,10)],'constraint':'x+w<=1','after_H10_left_min_right_max':unknown_width_move(Q(1,10),Q(9,10),Q(1,10),Q(9,10),Q(1,100),10),'independent_box_max_x_plus_width':Q(9,5)}}
    # Nested refinement check: compare same claim and exact endpoint ranges.
    r0=interval(l,u,w,delta,20);r1=interval(X,X,w,delta/2,20);need(r0[0]<=r1[0]<=r1[1]<=r0[1],'precision monotonicity')
    R['storybook']['refinement']={'coarse':r0,'finer':r1,'claim':'same transition and narrower initial/input sets'}
    # Rust integer source guard and fold. Exhaustively verify reduced domains
    # independent arithmetic; actual u64 claim by exact algebra.
    c=0;bad=0
    for cap in (3,7,15):
        for L in range(1,cap+1):
            for a,b in itertools.product(range(cap+1),repeat=2):
                got=segment_accept(0,L,a,b,cap=cap)
                want=(a+b<=L or L==cap)
                need(got==want,'saturating fade theorem');c+=1;bad+=got and a+b>L
    R['wave']['fade_guard_oracle']={'small_cap_cases':c,'accepted_exact_overlap_failures_only_at_full_length':bad}
    need(segment_accept(0,U,U,1) and U+1>U and not segment_accept(0,U-1,U,1),'u64 guard boundary')
    R['wave']['u64_constructor_witness']={'start':0,'end':U,'fade_in':U,'fade_out':1,'source_saturating_sum':U,'exact_sum':U+1,'accepted_by_guard':True,'tight_scope':'full u64 constructor domain; actual app input reachability/caller duration bounds not claimed'}
    # Independent small compositions and exact folds. Gap bound is a
    # controlled miniature analogue to the source constant.
    def comps(L,n):
        if n==1:yield (L,);return
        for x in range(1,L-n+2):
            for y in comps(L-x,n-1):yield (x,)+y
    c=0;fam=0
    for cap in (5,7,9):
        for L in range(1,cap+1):
            for n in range(1,min(3,L)+1):
                by=collections.defaultdict(list);pmax=[0]*(n+1)
                for Ls in comps(L,n):
                    for B in itertools.product((False,True),repeat=n):
                        for gs in itertools.product(range(3),repeat=n):
                            parts=list(zip(Ls,B,gs));exact=sum((l if v else 0)+g for l,v,g in parts)
                            need(fold(parts,cap)==min(cap,exact),'saturating fold invariant')
                            by[sum(B)].append(exact);c+=1
                            acc=0
                            for j,(l,v,g) in enumerate(parts,1):acc+=(l if v else 0)+g;pmax[j]=max(pmax[j],acc)
                for a,V in by.items():
                    lo,hi=timeline_range(L,n,a,a,cap,2);need((min(V),max(V))==(lo,hi),'correlated hidden count bound')
                need(pmax==[prefix_max(L,n,k,2) for k in range(n+1)],'prefix correlated bound')
                H=prefix_budget(L,n,cap,2);need(all((x<=cap)==(i<=H) for i,x in enumerate(pmax)),'prefix exact horizon')
                fam+=1
    R['wave']['integer_timeline_oracle']={'miniature_exact_timelines':c,'length_count_families':fam}
    L=U-10*GAP;n=128;H=prefix_budget(L,n);parts=prefix_witness(L,n,H+1)
    need(H==10 and sum(x+g for x,v,g in parts[:H])<=U<sum(x+g for x,v,g in parts[:H+1]),'full u64 witness')
    start=0
    for l,v,g in parts:
        need(segment_accept(start,start+l,0,0,gap=g),'full timeline witness segment');start+=l
    need(start==L and len(parts)==n and fold(parts)==U,'full timeline saturating output')
    R['wave']['exact_prefix_qualification']={'U64_MAX':U,'max_segments':128,'gap_cap_millis':GAP,'worst_full_gap_budget':128*GAP,'sufficient_trim_limit':U-128*GAP,
        'example_trim_length':L,'guaranteed_exact_prefix_segments':H,'first_possible_saturating_segment':H+1,'prefix_upper_at_H':prefix_max(L,n,H),'prefix_upper_next':prefix_max(L,n,H+1),
        'witness_parts':parts,'actual_fold_result':fold(parts),'mathematical_unsaturated_total':sum(l+g for l,v,g in parts)}
    # Numeric nonlinear source scale slice. Independent rational direct
    # formulas on bounded nondegenerate hypothetical geometry.
    n=0;B=scale_bound(Q(2),Q(4),Q(1),Q(1,8));rng=random.Random(8237)
    for j in range(400):
        x=Q(rng.randint(-16,16),8);y=Q(rng.randint(-16,16),8);p=Q(rng.randint(-2,2),16);q=Q(rng.randint(-2,2),16)
        if x*x+y*y<1 or p*p+q*q>Q(1,64):continue
        s=clip(1+(x*p+y*q)/(x*x+y*y),*B['ratio_allowed'])
        need(B['ratio_robust'][0]<=s<=B['ratio_robust'][1] and Q(1,20)<=2*s<=16 and Q(1,20)<=4*s<=16,'nonlinear norm bound')
        n+=1
    R['paint']['qualified_real_scale_bound']={**B,'norm_lower':1,'displacement_norm_upper':Q(1,8),'rational_checks':n,'qualification':'not a caller proof; finite real nonzero distance vector, both original scales in range'}
    R['paint']['unknown_cases']={'independent_d_box':['[-1,1]','[-1,1]'],'denominator_interval':[0,2],'division_readout':'UNKNOWN without nondegenerate relational norm floor',
      'relational_norm_floor_1_success':B['ratio_robust'],'controlled_machine_overflow':'d=(1e308,0), delta=(1e308,0): dot and squared norm overflow to infinity, ratio NaN',
      'controlled_machine_underflow':'d=(1e-200,0), delta=(1e-200,0): dot and squared norm underflow to zero, ratio NaN; no source caller reachability claimed'}
    # Numeric boundary counterexamples aren't guessed: verify with host
    # IEEE operations (same primitive +/-/* semantics for finite inputs).
    for t in (1e308,1e-200):
        p=t*t;q=t*t;need((math.isinf(p) and math.isinf(q)) or p==q==0,'overflow/underflow boundary')
    # Sparse reachable integer set: interval hull contains gaps, and exact
    # unions of contiguous grid intervals have exponential output size.
    K={0};width=[]
    for h in range(1,11):
        K={3*x+i for x in K for i in (0,2)}
        need(len(K)==2**h and min(K)==0 and max(K)==3**h-1 and all(x+1 not in K for x in K),'sparse integer growth')
        width.append({'H':h,'exact_points':len(K),'contiguous_grid_components':len(K),'hull_points':3**h})
    R['limitations'].append({'controlled':'x_next=3*x or 3*x+2 from x=0','series':width,'meaning':'exact interval-union output can itself be exponential; coarse hull may contain spurious middle digits. Symbolic structure can help this example but no generic finite compactness promise.'})
    neg=0
    import copy
    t=copy.deepcopy(d);t['storybook']['snippets']['geometry']['text']+=' '
    try:verify(t)
    except ValueError:neg+=1
    else:raise ValueError('tamper accepted')
    for fn in [lambda:interval(Q(0),Q(9,10),Q(1,2),Q(0),1),lambda:scale_bound(Q(2),Q(4),Q(0),Q(1,8)),lambda:timeline_range(2,3,0,1)]:
        try:fn()
        except ValueError:neg+=1
        else:raise ValueError('invalid numeric premise accepted')
    R['negative_checks']=neg
    return encode(R)
if __name__=='__main__':
    root=Path(sys.argv[-1]) if len(sys.argv)>1 else Path('.')
    r=main(root);b=(json.dumps(r,sort_keys=True,indent=2)+'\n').encode();p=root/'results.json'
    if '--verify' in sys.argv:need(p.read_bytes()==b,'byte replay')
    else:p.write_bytes(b)
    print(json.dumps({'rational_ops':r['storybook']['exact_rational_operation_checks'],'node_machine_ops':r['storybook']['machine_source_checks'],'endpoint':r['storybook']['endpoint_oracle'],'wave':r['wave']['integer_timeline_oracle'],'scale':r['paint']['qualified_real_scale_bound']['rational_checks']},sort_keys=True))
