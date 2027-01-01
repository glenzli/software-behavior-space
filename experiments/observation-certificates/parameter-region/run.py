from cases15 import *
import argparse,json,random,hashlib

def plain(x):return json.loads(json.dumps(x,sort_keys=True))
def must_fail(f):
    try:f()
    except (ValueError,AssertionError):return 1
    raise AssertionError('tampering accepted')
def summary(m,c,cap):
    return {'parameters':m['parameters'],'modes':m['modes'],'scope':m['scope'],'model_binding':digest(m),
            'state_count':len(m['states']),'edge_counts':{k:len(v) for k,v in m['edges'].items()},
            'certificate_stats':{k:c[k]['stats'] for k in ('lo','hi')},'proof_checks':c['proof_checks'],
            'minimum_bad_witnesses':{k:c[k]['bad_frontier'] for k in ('lo','hi')},
            'grid':audit_grid(m,c,cap),'unbounded_profile':unbounded_profile(c)}
def run():
    result={'predecessor_manifest_sha256':PIN,'cases':{},'composition':{},'counterexamples':{},'method':'dual Pareto forward resource closure; fixed finite source qualification; no application execution'}
    C={};M={}
    def addcase(k,m,cap):
        c=solve(m);check(m,c);C[k]=c;M[k]=m;result['cases'][k]=summary(m,c,cap);return c
    for k,m,cap in [
       ('paint-correct-cut',paint(False),(4,2,3,2)),('paint-controlled-stale-cut',paint(True),(4,2,3,2)),
       ('paint-actual-callback',paint_frame('stale'),(4,2,1)),('paint-controlled-invalidation',paint_frame('corrected'),(4,2,1)),
       ('storybook-cursor-threshold',story_progress(),(5,4,3)),('storybook-upper-boundary20',story_unknown(20),(24,1,3)),
       ('rust-stale-prepare',rust('stale-prepare'),(6,2,2,2)),('rust-recheck',rust('recheck'),(6,2,2,2)),
       ('rust-atomic-invalidate',rust('atomic-invalidate'),(6,2,2,2))]:
        addcase(k,m,cap)
    for k,cap in [('paint-correct-cut',(10**12,2,3,10**12)),('paint-controlled-stale-cut',(10**12,2,3,10**12)),
                  ('rust-stale-prepare',(10**12,2,10**12,10**12)),('rust-recheck',(10**12,2,10**12,10**12)),
                  ('storybook-upper-boundary20',(10**12,10**12,10**12))]:
        result['cases'][k]['wide_cap_without_graph_rescan']=box_profile(C[k],cap)
    p=C['paint-controlled-stale-cut'];need(front(p,'lo')==[(2,0,1,1),(2,1,0,1)],'Paint actual boundary mismatch')
    need(front(C['paint-correct-cut'],'hi')==[],'Paint exact bounded policy')
    need(front(C['paint-actual-callback'],'lo')==[(2,1,1),(3,1,0)],'Paint hazard scope')
    need(front(C['paint-controlled-invalidation'],'hi')==[],'Paint proposed invalidation')
    z=C['storybook-cursor-threshold'];need(front(z,'lo')==[(1,2,3),(2,3,2),(3,4,1)],'storybook threshold')
    analytic=0
    for H,L,r in itertools.product(range(6),range(5),range(4)):
        expect='NO_ADMITTED_UPPER_ROOT' if L==0 else 'KNOWN_BAD' if min(H,L-1)>3-r else 'CERTIFIED_SAFE'
        need(classify(z,(H,L,r))==expect,'analytic cursor arithmetic');analytic+=1
    result['cases']['storybook-cursor-threshold']['independent_arithmetic_checks']=analytic
    a=C['storybook-upper-boundary20'];need(front(a,'hi')==[(21,1,0)] and not front(a,'lo'),'unknown external boundary')
    b=C['rust-stale-prepare'];need(front(b,'lo')==[(4,2,1,1)],'Rust concurrency threshold')
    need(not front(C['rust-recheck'],'hi') and not front(C['rust-atomic-invalidate'],'hi'),'Rust conditional closure')
    wm=b['lo']['bad_frontier'][0];rm=M['rust-stale-prepare']
    path=[rm['edges']['lo'][i]['target'] for i in wm['edges']]
    pa=max(int(t[-2]) for t in path);pb=max(int(t[-1]) for t in path)
    joint=max(t[-2:].count('1') for t in path)
    need((pa,pb,joint)==(1,1,2),'concurrency composition counterexample')
    result['counterexamples']['local-max-pending-not-global-max']={'witness':wm,'local_maxima':[pa,pb],'max_of_local_maxima':max(pa,pb),'actual_joint_peak':joint,
        'reason':'global peak of sum of simultaneous local pending indicators; max of local peaks is not an upper bound. Need joint state or separately qualified sum bound.'}
    result['cases']['rust-stale-prepare']['horizon_readouts']={str(p):horizon_read(b,p) for p in [(0,0,5,5),(0,1,5,5),(0,2,1,1),(0,2,0,5)]}
    # Feasible parameter family constrained by ONE total clear budget. Its
    # coordinatewise bounding box contains impossible joint permits.
    domain=[p for p in itertools.product(range(7),range(3),range(3),range(3)) if p[2]+p[3]<=1]
    need(all(classify(b,p)=='CERTIFIED_SAFE' for p in domain),'coupled budget leak')
    maxima=maxs(domain);hull=tuple(map(max,zip(*domain)));need(classify(b,hull)=='KNOWN_BAD','correlated hull did not create bad')
    result['counterexamples']['correlated-budget']={'family':'A+B<=1 (joint physical environment contract, not independent caps)',
        'points':len(domain),'all_safe':True,'relative_maxima':[list(x) for x in maxima],'bounding_box_corner':hull,'corner_status':classify(b,hull),
        'note':'No actual bad parameter vector inside coupled family; replacing with coordinate hull loses useful assurance.'}
    # Exact source-derived independent factors vs full product.
    L,Q=rust_product();lc={k:addcase('rust-local-'+k,v,(4,2,2)) for k,v in L.items()};qc=addcase('rust-independent-global',Q,(4,2,2))
    for mode in ('lo','hi'):
        J=product(front(lc['A'],mode),front(lc['B'],mode),Q['modes']);need(J==front(qc,mode),'independent conjunction product')
    result['composition']['rust-independent-conjunction']={'local_bad_frontiers':{k:front(c,'hi') for k,c in lc.items()},'composed_joint_bad_frontier':front(qc,'hi'),
       'local_sum_states':sum(len(v['states']) for v in L.values()),'product_states':len(Q['states']),
       'scope':'free asynchronous shuffle; all modes additive; independent owner identities, both local final states inactive, no interleaving or external coupling beyond declared scope'}
    # Same state identity at a composition seam; actual captured callback.
    m=M['paint-actual-callback'];rs={}
    for mode in ('lo','hi'):
        A={('idle','captured'):allpairs(m,mode,'idle','captured')}
        B={('captured','lost'):allpairs(m,mode,'captured','lost')}
        J=compose_transfer(A,B,m['modes'])['idle','lost'];K=allpairs(m,mode,'idle','lost');need(J==K,'Paint qualified seam')
        rs[mode]={'first':A['idle','captured'],'second':B['captured','lost'],'composed':J}
    result['composition']['paint-seam']=rs
    m=seam();c=addcase('controlled-seam',m,(3,4))
    A={('s',s):allpairs(m,'hi','s',s) for s in ('x','y')}
    B={(s,'b'):allpairs(m,'hi',s,'b') for s in ('x','y')}
    J=compose_transfer(A,B,m['modes'])['s','b'];need(J==front(c,'hi')==[(2,2)],'seam joint result')
    forged=product(add(A['s','x'],A['s','y']),add(B['x','b'],B['y','b']),m['modes'])
    need(forged==[(2,0)],'lost seam counterexample')
    result['counterexamples']['forget-seam-identity']={'actual':J,'merged-seam':forged,'meaning':'local best prefix and suffix use different middle identities; forged cheaper budget only upper possibility, not lower witness'}
    # Domain of exactly N step endpoint is not monotone, unlike prefix safety.
    m=nonmonotone();c=addcase('controlled-nonnested-endpoint',m,(6,));p={0};exact=[]
    for N in range(7):
        exact.append('BAD' if 1 in p else 'SAFE');p={1-x for x in p}
    cl=[classify(c,(N,)) for N in range(7)]
    need(exact[1:4]==['BAD','SAFE','BAD'] and cl[1:]==['KNOWN_BAD']*6,'nonmonotone boundary')
    result['counterexamples']['exact-N-endpoint']={'exact_endpoint':exact,'all_prefix':cl,'reason':'different parameter values restrict different languages, not nested; antichain invalid for exact endpoint condition'}
    m,n=deleted_route();c=addcase('controlled-old-cheap',m,(3,3));d=addcase('controlled-after-removal',n,(3,3))
    need(front(c,'hi')==[(1,1)] and front(d,'hi')==[(1,2)],'latent dominated path')
    result['counterexamples']['deletion-loses-nondominated-witness']={'old':front(c,'hi'),'new':front(d,'hi'),
        'scope':'removing cheap edge removes old witness, previously dominated expensive path becomes minimal; old frontier alone insufficient to extend proof to exact new frontier'}
    # Nonnegative cycle removal supplies global simple path witnesses. A graph
    # of n+1 states can nevertheless have 2^n incomparable resource vectors.
    widths=[]
    for n in range(1,9):
        m=tradeoff(n);c=solve(m);check(m,c)
        F=front(c,'hi');need(len(F)==2**n and F==sorted((n,)+tuple(b for x in w for b in [int(x==0),int(x==1)]) for w in itertools.product((0,1),repeat=n)),'exponential antichain')
        widths.append({'n':n,'states':len(m['states']),'edges':len(m['edges']['hi']),'minima':len(F),'labels':c['hi']['stats']['stored_labels'],'extensions':c['hi']['stats']['edge_label_extensions']})
        if n==8:C['controlled-exponential-width']=c
    result['counterexamples']['exponential-antichain']={'series':widths,'note':'explicit antichain representation itself can be exponential; special factorization may compress, but no universal polynomial guarantee'}
    # Negative proof tests: absence of a necessary label, wrong resource,
    # stale model binding, and edge polarity violation.
    checks=0;m=M['paint-actual-callback'];z=C['paint-actual-callback']
    t=copy.deepcopy(z);del t['hi']['frontier']['captured'];checks+=must_fail(lambda:check(m,t))
    t=copy.deepcopy(z);t['lo']['bad_frontier'][0]['demand'][0]=0;checks+=must_fail(lambda:check(m,t))
    t=copy.deepcopy(z);t['lo']['bad_frontier'].pop();checks+=must_fail(lambda:check(m,t))
    t=copy.deepcopy(m);t['edges']['hi']['capture']['demand'][0]+=1;checks+=must_fail(lambda:check(t,z))
    t=copy.deepcopy(m);del t['edges']['hi']['capture'];checks+=must_fail(lambda:solve(t))
    result['negative_certificate_checks']=checks
    rnd={'cases':0,'grid_points':0,'oracle_edge_extensions':0,'oracle_visited_budget_states':0,'checked_labels':0}
    for seed in range(72):
        m=random_case(seed+55401);c=solve(m);z=audit_grid(m,c,(4,3,2));rnd['cases']+=1;rnd['grid_points']+=z['points'];rnd['oracle_edge_extensions']+=z['oracle_edge_extensions'];rnd['oracle_visited_budget_states']+=z['oracle_visited_budget_states'];rnd['checked_labels']+=sum(c['proof_checks'].values())
    result['random_oracle']=rnd
    result['total_grid_points']=sum(x['grid']['points'] for x in result['cases'].values())+rnd['grid_points']
    return plain(result),plain(C)
if __name__=='__main__':
    import sys
    r,c=run()
    root=Path(sys.argv[-1]) if len(sys.argv)>1 else Path('.')
    for f,z in [('results.json',r),('certificates.json',c)]:
        b=(json.dumps(z,sort_keys=True,indent=2)+'\n').encode()
        if '--verify' in sys.argv:need((root/f).read_bytes()==b,'byte replay '+f)
        else:(root/f).write_bytes(b)
    print(json.dumps({'cases':len(r['cases']),'grid_points':r['total_grid_points'],'random':r['random_oracle'],'cert_negatives':r['negative_certificate_checks']},sort_keys=True))
