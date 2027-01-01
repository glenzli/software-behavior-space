from fractions import Fraction as Q
import math,itertools
from sourcepins import need
def clamp(x,a,b):return min(b,max(a,x))
def qround(t):return (t+Q(1,2))//1
def fr(v):return Q(v)
def pow2ceil(x):
    need(x>=0,'magnitude');x=Q(x)
    if x==0:return Q(0)
    k=x.numerator.bit_length()-x.denominator.bit_length()
    p=Q(2)**k
    if p<x:p*=2
    return p
def rounding_abs(R):
    """Safe binary64 absolute nearest rounding bound for finite exact results
    within |v|<=R; exclude overflow by declared magnitude checks."""
    R=Q(R);need(0<=R<Q(2)**1023,'bounded finite arithmetic')
    return max(Q(1,2**1075),pow2ceil(R)*Q(1,2**53))
def world_error(C,L,smin,V):
    # Inputs exact stored binary client/stage coordinates. The same stored
    # scale and view origin used for both events is an explicit seam.
    C,L,smin,V=map(Q,(C,L,smin,V));need(C>=0 and L>=0 and smin>0 and V>=0,'input qualifier')
    E_screen=rounding_abs(C+L)
    D=(C+L+E_screen)/smin
    E_div=rounding_abs(D)
    E_add=rounding_abs(V+D+E_div)
    E_world=E_screen/smin+E_div+E_add
    E_sub=rounding_abs(2*(V+D+E_div+E_add))
    return {'screen_subtract':E_screen,'world_division':E_div,'world_add':E_add,'world_error':E_world,'delta_subtract':E_sub,'delta_total':2*E_world+E_sub,'magnitude_bounds':{'screen_exact':C+L,'division_exact':D,'world_exact_operands':V+D+E_div,'delta_exact_operands':2*(V+D+E_div+E_add)}}
def interval_delta(p0,p1,scale):
    a,b=map(Q,p0);c,d=map(Q,p1);l,u=map(Q,scale);need(a<=b and c<=d and 0<l<=u,'coarse input intervals')
    nums=[c-b,d-a]
    vals=[x/y for x in nums for y in (l,u)];return min(vals),max(vals)
def quantized_interval(lo,hi,e):
    lo,hi,e=map(Q,(lo,hi,e));need(lo<=hi and e>=0,'quantizer interval')
    return qround(lo-e),qround(hi+e)
def clip_interval(l,u,a,b):
    need(l<=u and a<=b,'valid projection')
    return clamp(l,a,b),clamp(u,a,b)
def move_range(initial,F,width,steps,quantized,errors=None):
    """Coarse quantized-action relation; exact extrema in the declared
    independent interval alphabet, not automatically actual machine paths."""
    a,b=initial;lo,hi=F;cap=hi-width;need(lo<=a<=b<=cap and steps>=0 and width>0,'integer selection domain')
    p,q=quantized;need(p<=q and type(p)is int and type(q)is int,'quantized integer alphabet')
    return clamp(a+steps*p,lo,cap),clamp(b+steps*q,lo,cap)
def prefix_range(initial,F,width,H,quantized):
    a,b=move_range(initial,F,width,H,quantized);return min(a,initial[0]),max(b,initial[1])
def error_chain(initial,stages):
    """Stage metric contract: Lipschitz L and qualified local residual e;
    reset=None means ordinary; reset r is a separately established common
    output error bound, not inferred from idempotence."""
    E=Q(initial);out=[E]
    for L,e,reset in stages:
        L,e=Q(L),Q(e);need(L>=0 and e>=0,'error budget')
        E=L*E+e
        if reset is not None:need(Q(reset)>=0,'reset bound');E=min(E,Q(reset))
        out.append(E)
    return out
def margin_single(lo,hi,k):
    # Lower tie included; upper tie excluded by JS Math.round.
    lo,hi=Q(lo),Q(hi);need(lo<=hi,'margin domain')
    return {'lower_slack':lo-(Q(k)-Q(1,2)),'upper_slack_strict':Q(k)+Q(1,2)-hi}
def quantized_clip(x,q,F,width):
    lo,hi=F;return clamp(x+q,lo,hi-width)
def error_fractional_width(B):
    """Before store clip; x,w real stored binary64, integer translation q,
    all exact intermediate operands/results bounded in |.|<=B. Four rounds:
    x+w, right+q, left+q, right-left. No width preservation claim at clip."""
    e=rounding_abs(B);return 4*e
def stable_integer(m,frame):
    B=2**40
    X,Y,W,H=m;f,g,w,h=frame
    need(all(type(x)is int and abs(x)<=B for x in (*m,*frame)) and W>0 and H>0 and w>0 and h>0,'integer lattice')
    need(-B<=f<=X and X+W<=f+w<=B and -B<=g<=Y and Y+H<=g+h<=B,'contained bounded endpoints')
    return True
def machine_round(x):
    if not math.isfinite(x):return x
    return float(math.floor(x)+(x-math.floor(x)>=.5))
def py_view(frame,camera,size):
    s=camera['scale']
    if s is None:s=clamp(min((size[0]-82)/frame[2],(size[1]-72)/frame[3]),.015,2)
    return s,(frame[0]+frame[2]/2-(size[0]/2+camera['pan'][0])/s,frame[1]+frame[3]/2-(size[1]/2+camera['pan'][1])/s)
def py_delta(frame,camera,size,stage,left,right):
    s,v=py_view(frame,camera,size)
    def pt(P):return tuple(v[i]+(P[i]-stage[i])/s for i in range(2))
    a,b=pt(left),pt(right);return tuple(b[i]-a[i] for i in range(2))
