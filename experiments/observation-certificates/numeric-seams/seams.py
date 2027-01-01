from fractions import Fraction as Q
import math,itertools
from pins import need
M=Q(1,100);TAU=Q(1,10**6);SAFE=1<<53;I64MAX=(1<<63)-1;DATE_MAX=8640000000000000
def clip(v,m,c):return min(c,max(m,v))
def jround(v):return (Q(v)+Q(1,2))//1
def cdist(c,d,z):
    a,b=min(c,d),max(c,d);return min(b-a,max(0,z-a))
def same_clamp(c,d,m,u):
    z=max(m,u);return c==d or z<=min(c,d)
def field(x,w,u,which):
    if which=='x':return clip(u,0,1-w),w
    if which=='width':return x,clip(u,M,1-x)
    raise ValueError('field')
def norm(x,w):return min(x,1-min(w,1)),min(w,1)
def sup(a,b):return max(abs(x-y) for x,y in zip(a,b))
def fcommit(s,u,k):
    P=field(*s,u,k);return (s,False) if sup(P,s)<TAU else (norm(*P),True)
def real_iso_step(prior,now):
    need(-DATE_MAX<=prior<=DATE_MAX and -DATE_MAX<=now<=DATE_MAX,'valid date domain')
    n=max(now,prior+1);return n if n<=DATE_MAX else None
def exact_id(r):
    need(type(r)is int and 0<=r<=I64MAX,'nonnegative signed id')
    b=r.bit_length();return b<=53 or r%(1<<(b-53))==0
def expected(r):
    y=int(float(r));return y if 0<=y<=I64MAX else None
def horizon(start,B,limit=SAFE):
    need(0<=start<=limit and B>=0,'contiguous safe identity domain')
    return None if B==0 else (limit-start)//B
def gain_raw(y,h):
    S=max(1,h-44);return 1200-3600*clip((y-22)/S,0,1)
def gain(y,h):return 50*jround(gain_raw(y,h)/50)
def gain_interval(Y,H,e=0):
    a,b=map(Q,Y);l,u=map(Q,H);need(a<=b and l<=u,'interval')
    A=[gain_raw(y,h) for y in (a,b) for h in (l,u)];lo,hi=min(A),max(A)
    return (lo,hi),(50*jround((lo-e)/50),50*jround((hi+e)/50))
def p2(x):
    x=Q(x);need(x>=0,'magnitude')
    if x==0:return Q(0)
    p=Q(2)**(x.numerator.bit_length()-x.denominator.bit_length())
    return p*2 if p<x else p
def u(x):return max(Q(1,2**1075),p2(x)*Q(1,2**53))
def gain_error(S,Y=4096):
    need(type(S)is int and 1<=S<=2004,'integer track span')
    sub=u(Y+22);div=u((Q(Y)+22+sub)/S)
    normalized=sub/S+div
    mul=u(3600);sub2=u(2400);last=u(48)
    E=3600*normalized+mul+sub2+50*last
    # forward gainToY error from exact g (integer within range)
    F=S*u(1)+u(S*(1+u(1)))+u(22+S+S*u(1)+u(S*(1+u(1))))
    return {'inverse_gain_pre_quantizer':E,'forward_y':F,'roundtrip_gain_pre_quantizer':E+Q(3600,S)*F}
