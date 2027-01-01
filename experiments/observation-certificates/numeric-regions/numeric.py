from fractions import Fraction as Q
import itertools,math,collections
from sources import need
M=Q(1,100);G=Q(1,200);U=(1<<64)-1;GAP=3600000
def clip(x,a,b):return min(b,max(a,x))
def snap(x):return (x/G+Q(1,2))//1*G
def qclip(x,a,b,snapping):return clip(snap(x) if snapping else x,a,b)
def real_axis(x,w,d,op,do_snap=False):
    """Source-equivalent real axis (proposal for field edits absolute)."""
    if op=='move':return qclip(x+d,0,1-w,do_snap),w
    if op=='west':
        r=x+w;l=qclip(x+d,0,r-M,do_snap);return l,max(M,r-l)
    if op=='east':
        r=qclip(x+w+d,x+M,1,do_snap);return x,max(M,r-x)
    if op=='field-x':return clip(d,0,1-w),w
    if op=='field-w':return x,clip(d,M,1-x)
    if op=='unchanged':return x,max(M,(x+w)-x)
    raise ValueError('operation')
def valid_real(x,w):return 0<=x and M<=w and x+w<=1

# Linear proof certificates: forms in (x,w,z,m,constant). q chosen by
# arbitrary clamp satisfying low<=z<=high. No control value enumeration.
def lin(*v):return tuple(map(Q,v))
def plus(*a):return tuple(sum(xs) for xs in zip(*a))
def neg(a):return tuple(-x for x in a)
def sub(a,b):return plus(a,neg(b))
ZERO=lin(0,0,0,0,0);X=lin(1,0,0,0,0);W=lin(0,1,0,0,0);Z=lin(0,0,1,0,0);MM=lin(0,0,0,1,0);ONE=lin(0,0,0,0,1)
def affine_certificate():
    base={'x':X,'width-min':sub(W,MM),'slack':sub(sub(ONE,X),W),'min-nonnegative':MM}
    rows={
      'move-or-field-x':(ZERO,sub(ONE,W),Z,W,['x','slack'],[['clamp-low'],['width-min'],['clamp-high']]),
      'field-width':(MM,sub(ONE,X),X,Z,['width-min','slack'],[['x'],['clamp-low'],['clamp-high']]),
      'west':(ZERO,sub(plus(X,W),MM),Z,sub(plus(X,W),Z),['x','width-min'],[['clamp-low'],['clamp-high'],['slack']]),
      'east':(plus(X,MM),ONE,X,sub(Z,X),['width-min','slack'],[['x'],['clamp-low'],['clamp-high']])}
    out={}
    for name,(lo,hi,x,w,cl,proofs) in rows.items():
        need(plus(*(base[k] for k in cl))==sub(hi,lo),'nonempty clamp')
        B={**base,'clamp-low':sub(Z,lo),'clamp-high':sub(hi,Z)}
        target=[x,sub(w,MM),sub(sub(ONE,x),w)]
        for t,P in zip(target,proofs):need(plus(*(B[k] for k in P))==t,'invalid positive affine certificate')
        out[name]={'clamp_nonempty_positive_combination':cl,'invariant_positive_combinations':proofs,
                   'forms':{'lower':lo,'upper':hi,'post_x':x,'post_w':w},'resize_max_redundant_real':name in ('west','east')}
    return {'forms_order':['x','w','z','m','constant'],'preconditions':base,'rows':out}
def orbit(x,delta,cap,H,snapping):
    need(0<=x<=cap and H>=0,'movement domain')
    if H==0:return x
    if not snapping:return clip(x+H*delta,Q(0),cap)
    y=qclip(x+delta,0,cap,True)
    if y==x or y in (0,cap):return y
    need(y%G==0,'interior snapped grid')
    return clip(y+(H-1)*snap(delta),Q(0),cap)
def interval(lo,hi,w,d,H,snapping=False,prefix=True):
    need(0<=lo<=hi<=1-w and M<=w<=1 and d>=0,'move interval domain')
    l=orbit(lo,-d,1-w,H,snapping);u=orbit(hi,d,1-w,H,snapping)
    return (min(lo,l),max(hi,u)) if prefix else (l,u)
def first_bad(lo,hi,w,d,window,snapping=False):
    a,b=window
    def bad(h):
        x,y=interval(lo,hi,w,d,h,snapping);return x<a or y>b
    if bad(0):return 0
    if snapping:
        # One initial snap, and each subsequent nonzero translation has
        # absolute size >=1/200. Cap<=1. After at most 202 iterations fixed.
        if not bad(202):return None
        r=202
    else:
        if d==0 or a<=0 and b>=1-w:return None
        r=1
        while not bad(r):r*=2
    l=0
    while r-l>1:
        h=(l+r)//2
        if bad(h):r=h
        else:l=h
    return r
def unknown_width_move(xlo,xhi,wlo,whi,d,H):
    """Exact real unsnapped min-left, max-right over constrained rectangle
    initial box intersected with x+w<=1. Width fixed on each path."""
    need(0<=xlo<=xhi and M<=wlo<=whi<=1 and xlo+wlo<=1 and d>=0,'nonempty initial polytope')
    return max(0,xlo-H*d),min(1,min(1,xhi+whi)+H*d)
# Binary64 qualifier proof constants checked as exact dyadics.
M64=.01;C64=1-M64;EPS=Q(1,2**53)
def valid64(x,w):
    return math.isfinite(x) and math.isfinite(w) and 0<=x<=C64 and M64<=w<=1 and x+w<=1
def js_round(x):
    if not math.isfinite(x):return x
    n=math.floor(x);return float(n+(x-n>=.5))
def snap64(x,enabled):
    return js_round(x*200)/200 if enabled else x
def axis64(x,w,d,op,snapping=False):
    if op=='move':return clip(snap64(x+d,snapping),0.,1-w),w
    if op=='west':
        r=x+w;l=clip(snap64(x+d,snapping),0.,r-M64);return l,max(M64,r-l)
    if op=='east':
        r=clip(snap64(x+w+d,snapping),x+M64,1.);return x,max(M64,r-x)
    if op=='field-x':return clip(d,0.,1-w),w
    if op=='field-w':return x,clip(d,M64,1-x)
    if op=='unchanged':return x,max(M64,(x+w)-x)
    raise ValueError('op')
def rect_axis_ops(handle):
    if handle=='move':return 'move','move'
    return ('west' if handle.endswith('w') else 'east',
       'west' if handle.startswith('n') else 'east' if handle.startswith('s') else 'unchanged')
def rect_apply(f,R,handle,dx,dy,snap):
    a,b=rect_axis_ops(handle);x,w=f(R[0],R[2],dx,a,snap);y,h=f(R[1],R[3],dy,b,snap);return x,y,w,h
def machine_certificate():
    need(M64>0 and C64==1-M64 and 1-C64>=M64 and C64+M64<=1,'machine constant condition')
    return {'M64_exact':Q(M64),'C64_exact':Q(C64),'fl_1_minus_C64':Q(1-C64),'exact_rational_sum_C64_plus_M64':Q(C64)+Q(M64),
       'exact_stored_sum_tolerance':EPS,'rounded_sum_bound':1,
       'proof_dependencies':['binary64 nearest-even monotone arithmetic','fl(x+fl(1-x))=1 for binary64 x in [0,1]: absolute subtract error <= 2^-54, tie at lower midpoint rounds to even 1','clamp bounds ordered under machine invariant','NaN excluded from proposal; finite state and finite input arithmetic may produce infinities before clamp but no NaN for add/snap','literal M64 and C64 inequality as exact machine operations']}
def machine_unsnapped_bound(lo,hi,w,d,H,e0=Q(0)):
    """Conservative binary64-vs-real path error; ideal inputs exact
    dyadic values, d<=1, machine cap fixed by source rounded subtraction."""
    need(0<=d<=1 and e0>=0,'machine error premise')
    a,b=interval(lo,hi,w,d,H,False,True)
    # round x+delta in [-1,2] <=2^-53; cap round <=2^-54.
    per=Q(3,2**54);e=e0+H*per
    return max(0,a-e),min(1-w+Q(1,2**54),b+e),e
# u64 exact arithmetic helpers.
def sat(a,b,cap=U):return min(cap,a+b)
def segment_accept(start,end,fin,fout,gain=0,gap=0,cap=U):
    return 0<=start<end<=cap and 0<=fin<=cap and 0<=fout<=cap and -2400<=gain<=1200 and sat(fin,fout,cap)<=end-start and 0<=gap<=GAP
def fold(parts,cap=U):
    d=0
    for L,visible,gap in parts:d=sat(sat(d,L if visible else 0,cap),gap,cap)
    return d
def timeline_range(L,n,a_min=0,a_max=None,cap=U,gap=GAP):
    if a_max is None:a_max=n
    need(1<=n<=128 and n<=L<=cap and 0<=a_min<=a_max<=n,'timeline range')
    Vmax=0 if a_max==0 else L-(n-a_max)
    return (L if a_min==n else a_min),Vmax+n*gap
def prefix_budget(L,n,cap=U,gap=GAP):
    need(1<=n<=128 and n<=L<=cap and gap>=0,'timeline prefix domain')
    return min(n,(cap-L+n)//(gap+1))
def prefix_max(L,n,k,gap=GAP):
    need(0<=k<=n and 1<=n<=L,'prefix length')
    return 0 if k==0 else L-(n-k)+k*gap
def prefix_witness(L,n,k,gap=GAP):
    need(1<=k<=n<=L,'witness domain')
    return [(L-(n-1),True,gap)]+[(1,True,gap if j<k else 0) for j in range(1,n)]
def scale_bound(sx,sy,rho,eps):
    lo=Q(1,20);hi=Q(16);need(lo<=sx<=hi and lo<=sy<=hi and rho>0 and eps>=0,'scale source scope')
    a=max(lo/sx,lo/sy);b=min(hi/sx,hi/sy);r0=clip(1-eps/rho,a,b);r1=clip(1+eps/rho,a,b)
    return {'ratio_allowed':[a,b],'ratio_robust':[r0,r1],'sx':[sx*r0,sx*r1],'sy':[sy*r0,sy*r1]}
