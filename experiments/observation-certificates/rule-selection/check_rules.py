"""Independent tiny set-logic sanity checks plus binding archived examples.
No production-source translation or native execution.
"""
from itertools import product
from pathlib import Path
import random,json,hashlib
from collections import Counter
OUT=Path(__file__).resolve().parent
SBS=Path.home()/'lab/code-formalization/experiments/observation-certificates'
def ps(omega):
    o=tuple(omega)
    return [frozenset(x for i,x in enumerate(o) if (m>>i)&1) for m in range(1<<len(o))]
def triples(omega):
    # 0 neither; 1 U only; 2 R and U; 3 L, R and U
    o=tuple(omega)
    for a in product(range(4),repeat=len(o)):
        yield tuple(frozenset(x for x,i in zip(o,a) if i>=j) for j in (3,2,1))
def comp(a,b):return frozenset((x,z) for x,y in a for yy,z in b if y==yy)
def residual(l,r,g):
    return frozenset((i,j) for i,j in product((0,1),repeat=2)
                     if all((a,b) in g for a,ii in l for jj,b in r if i==ii and j==jj))
def inside(v):return v[0]<=v[1]<=v[2]
def component(f,x,y):return tuple(f(a,b) for a,b in zip(x,y))

counts=Counter()
omega=frozenset(range(3));ts=list(triples(omega))
for l,r,u in ts:
    assert inside((l,r,u))
    assert omega-u <= omega-r <= omega-l
    counts['complement_polarity']+=1
    alpha=lambda s:s//2
    image=lambda s:frozenset(map(alpha,s))
    assert image(l)<=image(r)<=image(u)
    counts['image_polarity']+=1
    colors=image(omega)
    for bad in ps(omega):
        may=image(bad)
        must=frozenset(c for c in colors if all(x in bad for x in omega if alpha(x)==c))
        assert image(r)&must <= image(r&bad) <= image(r)&may
        if not image(u)&may:assert not r&bad
        if image(l)&must:assert r&bad
        counts['property_projection_and_verdict']+=1
    for other in ts:
        for op in (lambda a,b:a|b,lambda a,b:a&b):
            assert inside(component(op,(l,r,u),other))
            counts['boolean_monotone']+=1
        ll,rr,uu=other
        if rr==r:
            assert l|ll <= r <= u&uu
            counts['evidence_merge']+=1

# Exact information boundary: don't use the actual choice R in decision rule
# established from L/U. Test all admissible set values, including nonempty.
for l,u in product(ps(omega),repeat=2):
    if not l<=u:continue
    models=[r for r in ps(omega) if l<=r<=u]
    for good in ps(omega):
        assert (all(bool(r) and r<=good for r in models))==(bool(l) and u<=good)
        assert (all(not r<=good for r in models))==bool(l-good)
        counts['epistemic_complete_bound']+=2
        if any(r for r in models):
            genuine_nonempty=[r for r in models if r]
            assert (all(r<=good for r in genuine_nonempty))==(u<=good)
            # On all nonempty compatible R, "some bad" holds iff no admissible
            # pure-good R exists. If L contains a bad row, it holds. Otherwise
            # a pure-good positive row exists iff U∩good is nonempty.
            assert (all(not r<=good for r in genuine_nonempty))==(bool(l-good) or not bool(u&good))
            counts['known_nonempty_complete_bound']+=2

# Same actual typed interface; the true relation may have distinct rows
# than either lower/upper.
rel_domain=frozenset(product((0,1),repeat=2));rt=list(triples(rel_domain))
for a,b in product(rt,repeat=2):
    assert inside(component(comp,a,b))
    counts['concrete_sequence']+=1
rng=random.Random(20270101)
for _ in range(2048):
    l,r,g=[rng.choice(rt) for _ in range(3)]
    low=residual(l[2],r[2],g[0]); actual=residual(l[1],r[1],g[1]);high=residual(l[0],r[0],g[2])
    assert low<=actual<=high
    counts['residual_polarity']+=1
# Pointwise condition of mixed polarity with shared context.
# If ref relation has no matching baseline, the outer row is bad.
def unmatched(retry,baseline,match):
    return frozenset(r for r in retry if not any((r,b) in match for b in baseline))
small=(0,1);st=list(triples(small))
for _ in range(2048):
    retry,base,match=rng.choice(st),rng.choice(st),rng.choice(rt)
    low=unmatched(retry[0],base[2],match[2]);real=unmatched(retry[1],base[1],match[1]);up=unmatched(retry[2],base[0],match[0])
    assert low<=real<=up
    counts['unmatched_polarity']+=1
# Fake lower after abstraction: real R;S empty but same coarse label hides difference.
r=frozenset({(0,0)});s=frozenset({(1,0)})
assert not comp(r,s)
rp=frozenset((a,0) for a,i in r);sp=frozenset((0,b) for i,b in s)
assert comp(rp,sp)==frozenset({(0,0)})
# Repeated mixed-polarity use of same R: naive safe interval extension loses correlation.
l,u=frozenset(),omega
assert (l&(omega-u))==frozenset() and (u&(omega-l))==omega
assert all(not (r & (omega-r)) for r in ps(omega))
counts['negative_control_groups']=2

# Tie evidence to existing archived results, without claiming new source proof.
def load(p):
    raw=(SBS/p).read_bytes()
    return json.loads(raw),hashlib.sha256(raw).hexdigest()
p,ph=load('paint-support/results.json')
scale=p['proofs']['scale-only'];pos=p['proofs']['position-turn'];wrong=p['proofs']['incorrect-uniform']
assert scale['verdict']=='PROVED' and scale['support']==['arg.sx','arg.sy'] and scale['coverage']['checked_points']==9
assert pos['coverage']['checked_points']==144 and pos['verdict']=='PROVED'
assert p['native_digest_matched'] and p['full_direct_points']==20736 and wrong['verdict']=='REFUTED'
w,wh=load('wave-guard-factors/evidence.json')
assert w['baseline']['query_count']==0 and w['controlled_attack_mutation']['query_count']==11887981
story,sh=load('storybook-causal/evidence.json')
rows=story['actual_first_attempt_cases']
falsely_composable=[x['band'] for x in rows if x['outcome']=='success' and not x['passesNecessaryNativeMonotonicity']]
assert falsely_composable==['mid','at_s']
assert story['invalid_date_nonassociative']['left']!=story['invalid_date_nonassociative']['right']
shadow,dh=load('shadow-return/results.json')
assert shadow['projection_fibers']['False']==['reject','saved']
assert 'std-empty' in shadow['archived_native_fixture_matches'] and 'exact' in shadow['archived_native_fixture_matches']
assert shadow['production_reachability_proved'] is False
evidence={'checks':counts,'artifact_sha256':{'paint':ph,'wave':wh,'storybook':sh,'shadow':dh},
          'observed_example':{'paint':{'reps':9,'full_comparison':20736,'scope':'declared pure records'},
                              'wave':{'false_negative_or_positive_count':0,'virtual_mutation_bad_count':11887981},
                              'storybook':{'necessary_causality_excludes_upper_fixture_success_bands':falsely_composable},
                              'shadow':{'false_return_required_actions':shadow['projection_fibers']['False'],'native_fixture_names':shadow['archived_native_fixture_matches'],'production_reachability_proved':False}},
          'limits':'Independent finite set-logic sanity check and read-only archive selection. No new app source proof or product execution; prior artifact scope preserved.'}
print(json.dumps(evidence,indent=2,sort_keys=True))
