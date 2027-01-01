"""Tiny finite check of the mathematical identities; no product claims."""
from itertools import product
S = (0, 1)
P = tuple(product(S, repeat=2))
ALL = [frozenset(p for k,p in enumerate(P) if m>>k&1) for m in range(16)]

def compose(r,s):
    return frozenset((a,c) for a,b in r for bb,c in s if b==bb)

def corridor(l,r,g):
    return frozenset((i,j) for i,j in P if all((a,b) in g for a,ii in l for jj,b in r if i==ii and j==jj))

count=0
for l,r,g in product(ALL,repeat=3):
    c=corridor(l,r,g)
    for x in ALL:
        assert (compose(compose(l,x),r)<=g)==(x<=c)
        count+=1

def profile_left(c,i): return frozenset(j for ii,j in c if i==ii)
def profile_right(c,j): return frozenset(i for i,jj in c if j==jj)
PARTS=((0,0),(0,1))
qcount=0
for c in ALL:
    for p,q in product(PARTS,repeat=2):
        rectangular=all(((i,j) in c)==((ii,jj) in c)
                        for i,j,ii,jj in product(S,repeat=4)
                        if p[i]==p[ii] and q[j]==q[jj])
        refine_profile=(all(profile_left(c,i)==profile_left(c,ii)
                            for i,ii in product(S,repeat=2) if p[i]==p[ii]) and
                        all(profile_right(c,j)==profile_right(c,jj)
                            for j,jj in product(S,repeat=2) if q[j]==q[jj]))
        assert rectangular==refine_profile
        qcount+=1

# Independent editing counterexample. Pairs are start/cut and cut/end.
old_l=frozenset({(0,0)})
new_l=frozenset({(0,1)})
old_r=frozenset({(0,0),(1,0)})
new_r=frozenset({(0,0),(1,1)})
good=frozenset({(0,0)})
assert compose(new_l,old_r)<=good
assert compose(old_l,new_r)<=good
assert not compose(new_l,new_r)<=good
assert compose(old_l,frozenset())<=good and not compose(old_l,frozenset())

# Prefix environment extension: same interface status, earlier accepted prefix,
# newly admitted rejected prefix. End value 1 is the "saved" assertion.
old_prefix=frozenset({(0,0)})
expanded=frozenset({(0,0),(1,0)})
consumer=frozenset({(0,1)})
accepted_contract=frozenset({(0,0),(0,1),(1,0)})
assert compose(old_prefix,consumer)<=accepted_contract
assert not compose(expanded,consumer)<=accepted_contract

# Currently equivalent because intersected; not stable under removing a demand.
c1=frozenset({(0,0),(1,0),(1,1)})
c2=frozenset({(0,0),(0,1),(1,0)})
assert profile_left(c1&c2,0)==profile_left(c1&c2,1)
assert profile_left(c1,0)!=profile_left(c1,1)
assert profile_left(c2,0)!=profile_left(c2,1)

# Point checks of distributivity and anti/monotonicity for residuals over
# all choices of 2x2 matrices in active slot; fixed varied context instead of
# claiming software coverage.
laws=0
for l,r,g,h in product(ALL,repeat=4):
    assert corridor(l,r,g&h)==corridor(l,r,g)&corridor(l,r,h)
    assert corridor(l|h,r,g)==corridor(l,r,g)&corridor(h,r,g)
    assert corridor(l,r|h,g)==corridor(l,r,g)&corridor(l,h,g)
    laws+=3
print(f"residual equivalences={count}; profile rectangles={qcount}; algebra identities={laws}; four counterexample groups verified")
