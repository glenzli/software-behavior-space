"""Independent finite strategy frontier and malformed/torn-snapshot controls."""
from itertools import combinations,product
from functools import lru_cache
from collections import Counter,defaultdict
import copy,random
from adaptive import solve,atom,require
from checker import verify
from fixtures import manual


def stats(g,t):
    hist=Counter()
    for row in g['rows']:
        paid=0;p=t
        while 'read' in p:
            f=p['read'];paid+=g['cost'][f];p=p['if'][atom(row['obs'][f])]
        require(p['act'] in row['allowed'],'replay leaf');hist[paid]+=row['mass']
    return {str(k):v for k,v in sorted(hist.items())}


def tiny_oracle(g):
    # All Pareto-nondominated achievable pairs (worst,total). No worst-cap search,
    # solver pruning, proof DAG, or bitset code. Also evaluate tempting local lexicographic shortcut.
    rows=g['rows'];F=list(g['cost'])
    @lru_cache(None)
    def go(ids,greedy):
        if set.intersection(*(set(rows[i]['allowed']) for i in ids)):return ((0,0),)
        opts=[];w=sum(rows[i]['mass'] for i in ids)
        for f in F:
            groups=defaultdict(list)
            for i in ids:groups[atom(rows[i]['obs'][f])].append(i)
            if len(groups)==1:continue
            each=[go(tuple(v),greedy) for v in groups.values()]
            for comb in product(*each):
                c=g['cost'][f]
                opts.append((c+max(x[0] for x in comb),c*w+sum(x[1] for x in comb)))
        if not opts:return ()
        if greedy:return (min(opts),)
        best=[];low=None
        for pair in sorted(set(opts)):
            if low is None or pair[1]<low:best.append(pair);low=pair[1]
        return tuple(best)
    idx=tuple(range(len(rows)));return go(idx,False),go(idx,True)


def slack():
    x=[('10101',0,1),('00100',0,3),('10100',1,3),('01001',0,1),('01010',1,1)]
    W=dict(zip('abcde',[1,1,1,2,3]))
    return manual('different-local-and-global-budget',W,['0','1'],
                  [(dict(zip(W,map(int,bits))),[str(y)],m) for bits,y,m in x])


def oracle_sweep():
    tested=0; sat=0;unsat=0
    def run(g):
        nonlocal tested,sat,unsat
        p=solve(g);verify(g,p);front,_=tiny_oracle(g)
        if front:
            require(p['status']=='CERTIFIED_OPTIMUM' and (p['worst'],p['mass_total_cost'])==min(front),'independent strategy frontier mismatch');sat+=1
        else:
            require(p['status'] in {'NO_ACTION_IN_DECLARED_ROW','NO_SNAPSHOT_POLICY'},'incorrect impossibility');unsat+=1
        tested+=1
    bits=list(product(range(2),repeat=3));W={'x':1,'y':2,'z':1}
    for f in range(256):
        run(manual('all-3-bit-truth-tables',W,['0','1'],[(dict(zip(W,b)),[str((f>>i)&1)],1+(i%3)) for i,b in enumerate(bits)]))
    R=random.Random(731191)
    for _ in range(192):
        w={f'v{i}':R.choice([1,1,2,3]) for i in range(4)}
        a=['a','b','c'];data=[]
        for i in range(R.randrange(2,8)):
            vv={k:R.randrange(2) for k in w};act=[t for t in a if R.randrange(2)]
            data.append((vv,act,R.randrange(1,5)))
        run(manual('seed-731191-overlap',w,a,data))
    return {'all_3bit_functions':256,'seeded_overlapping_actions':192,'agreement':tested,
            'feasible':sat,'infeasible':unsat,'oracle':'enumerate all nondominated achievable tree (worst,mass-total) pairs by child Cartesian products'}

def controls(games, ps):
    ret={}
    def no(name,g,p):
        try:verify(g,p)
        except (ValueError,KeyError,TypeError):ret[name]='rejected'
        else:raise AssertionError('invalid acceptance: '+name)
    s='storybook-joint-raw';g=games[s][0];p=ps[s]
    mut=copy.deepcopy(p);mut['worst']-=1;no('forged_worst',g,mut)
    mut=copy.deepcopy(p);mut['mass_total_cost']-=1;no('forged_mean',g,mut)
    mut=copy.deepcopy(p);mut['policy']={'act':g['actions'][0]};no('unsafe_leaf_all_members_required',g,mut)
    mut=copy.deepcopy(p);mut['policy']['if'].pop(next(iter(mut['policy']['if'])));no('missing_observation_outcome',g,mut)
    mut=copy.deepcopy(p);rec=mut['nodes'][p['lower_before_worst']]['alternatives'];rec.pop(next(iter(rec)));no('cheaper_read_omitted_in_impossibility_proof',g,mut)
    mut=copy.deepcopy(p);mut['nodes'][p['lower_at_worst']]['lower']+=1;no('false_mass_lower',g,mut)
    mut=copy.deepcopy(p);mut['lower_before_worst']=p['lower_at_worst'];no('different_budget_node_substitution',g,mut)
    mut=copy.deepcopy(p);mut['nodes']['extra']={'lower':0};no('spare_unbound_proof_node',g,mut)
    g2=copy.deepcopy(g);g2['cost'][next(iter(g2['cost']))]+=1;no('read_cost_drift',g2,p)
    g2=copy.deepcopy(g);g2['rows'][0]['mass']+=1;no('measure_drift',g2,p)
    g2=copy.deepcopy(g);g2['binding']['cut']='later';no('cut_identity_drift',g2,p)
    g2=copy.deepcopy(g);g2['rows'][0]['obs'].pop(next(iter(g2['cost'])));no('missing_read_is_not_false',g2,p)
    g2=copy.deepcopy(g);g2['rows'][0]['mass']=0;no('zero_mass_is_not_a_safety_exception',g2,p)
    for qual in ['incomplete','changing-cut']:
        g2=copy.deepcopy(g);g2['qualification']=qual;p2=solve(g2);verify(g2,p2)
        require(p2['status']=='UNKNOWN','forgot stability or support');ret[qual]='UNKNOWN'
    p2=solve(g,max_subproblems=1);verify(g,p2);require(p2['status']=='UNKNOWN','exhaustion promoted');ret['search-budget-exhausted']='UNKNOWN'
    eg=manual('three-way-missing-capability',{'same':1},['a','b','c'],
              [({'same':'v'},lst,1) for lst in [['a','b'],['a','c'],['b','c']]])
    ep=solve(eg);verify(eg,ep);require(ep['status']=='NO_SNAPSHOT_POLICY' and len(set(ep['exclusions'].values()))==3,'three-way core lost')
    ret['pairwise_compatible_triple']=ep['exclusions']
    mut=copy.deepcopy(ep);mut['exclusions']['c']=mut['exclusions']['b'];no('forged_irreducible_core',eg,mut)
    # Controlled countermodel: split the two reads across different source-modeled rows.
    # No transition connecting such rows is claimed for the actual normal frozen Storybook cut.
    key=p['policy']['read'];witness=None
    for r0 in g['rows']:
        for r1 in g['rows']:
            if r0['id']==r1['id']:continue
            t=p['policy'];trace=[]
            while 'read' in t:
                row=r0 if not trace else r1
                f=t['read'];val=row['obs'][f];trace.append([f,val,row['id']]);t=t['if'][atom(val)]
            if t['act'] not in r0['allowed'] and t['act'] not in r1['allowed']:
                witness={'switch':'after first read; explicitly supplied transition, not observed app behavior',
                         'rows':[r0['id'],r1['id']],'trace':trace,'chosen':t['act'],
                         'safe_in_first':r0['allowed'],'safe_in_second':r1['allowed']};break
        if witness:break
    require(witness is not None,'no torn-snapshot countermodel found');ret['torn_snapshot_unsafe_at_both_endpoints']=witness
    return ret
