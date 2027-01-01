from pathlib import Path
import sys,json,itertools,random,collections,math
from cases13 import *
from quotients import *

def all_partitions(S):
    if not S:yield {};return
    def rec(i,labels,k):
        if i==len(S):yield dict(zip(S,labels));return
        for j in range(k+1):yield from rec(i+1,labels+[str(j)],max(k,j+1))
    yield from rec(1,['0'],1)
def oracle_dist(g,H):
    adj=collections.defaultdict(set)
    for s,a,t in g['edges']:adj[s].add(t)
    D={}
    for s in g['states']:
        q={s};d=H+1
        for n in range(H+1):
            if q&set(g['bad']):d=n;break
            q={t for x in q for t in adj[x]}
        D[s]=d
    return D
def exact_horizon_scope(q,c):
    H=q['H'];return {'earliest_upper':min((c['upper'][s] for s in q['upper']['initial']),default=H+1),
        'earliest_lower':min((c['lower'][s] for s in q['lower']['initial']),default=H+1),
        'query_horizon':H,'H+1_means_no_witness_through_H':True}
def source_results(Q,ordinary):
    C={};L={};res={}
    for k,q in Q.items():
        c=distance_profile(q);dist_quotient_exact(q,c)
        need(all(c[p]==oracle_dist(q[p],q['H']) for p in ('lower','upper')),'independent source distance oracle')
        h=layered([q]);verify_layers([q],h)
        C[k]=c;L[k]=h
        for p in ('lower','upper'):
            g=layered_graph(q[p],h['layers']);d=reverse_distance(g,q['H']);need(all(d[str(q['H'])+':'+h['layers'][-1][s]]==v for s,v in c[p].items()),'layered source exact distance')
        hf=q['H'];verdicts={}
        for n in range(hf+1):
            roots=q['upper']['initial'];saf=sum(c['upper'][s]>n for s in roots);bad=sum(s in q['lower']['initial'] and c['lower'][s]<=n for s in roots)
            verdicts[str(n)]={'safe_roots':saf,'known_lower_bad_roots':bad,'unknown_roots':len(roots)-saf-bad}
        fixed=blockmap({s:'safe' if c['upper'][s]>hf else 'known-bad' if c['lower'][s]<=hf else 'unknown' for s in c['upper']})
        res[k]={'scope_hash':digest(q),'distance_blocks':len(set(c['partition'].values())),
                'fixed_single_horizon_verdict_blocks':len(set(fixed.values())),'per_horizon_root_profiles':verdicts,
                'distance_quotient_edge_counts':{p:len(projected(q[p],c['partition'])['edges']) for p in ('lower','upper')},
                'layered_block_counts':h['counts'],'layered_row_action_signatures':h['row_action_signatures'],
                'earliest_bounds':exact_horizon_scope(q,c),'identity_states':len(q['upper']['states']),
                'edge_counts':{p:len(v['edges']) for p,v in q.items() if p in ('lower','upper')}}
    M=meet([c['partition'] for c in C.values()]);J=join([c['partition'] for c in C.values()]);H=layered(list(Q.values()));verify_layers(list(Q.values()),H)
    lifts={k:lift_one_query(q['upper'],M,C[k]['partition'],C[k]['upper'],q['H']) for k,q in Q.items()}
    same_q=ordinary;Z={}
    for k in same_q:
        q=Q[k];r=reconstruction(q['upper'],[C[j]['partition'] for j in same_q]);d=reverse_distance(r['join_upper'],q['H']);e=reverse_distance(r['exact_joint'],q['H'])
        need(all(d[s]<=e[s] for s in d),'join upper distance monotonicity')
        # Distance profile is exact on the joint meet (fine refines each
        # query's exact distance partition). Reconstructed edges checked
        # independently; if overapprox remains, keep a visible unknown gap.
        need(all(e[r['partition'][s]]==C[k]['upper'][s] for s in q['upper']['states']),'joint projection lost exact distance')
        Z[k]={**r,'shortened_joint_distance_states':sum(d[s]<e[s] for s in d),'initial_distance_reconstructed':min(d[r['partition'][s]] for s in q['upper']['initial']),
              'initial_distance_exact':min(e[r['partition'][s]] for s in q['upper']['initial']),
              'shared_witness_check':joined_witnesses(q['upper'],[C[j]['partition'] for j in same_q],r['join_upper'])}
    return {'queries':res,'sum_query_distance_blocks':sum(x['distance_blocks'] for x in res.values()),
            'joint_distance_profile_blocks':len(set(M.values())),'join_coarsening_blocks':len(set(J.values())),
            'joint_layered_block_counts':H['counts'],'joint_layered_signature_checks':H['row_action_signatures'],
            'sum_local_layered_signature_checks':sum(x['layered_row_action_signatures'] for x in res.values()),
            'same_scope_join_checks':Z,'one_query_approximate_lifts':lifts}, {'distance_certificates':C,'layered_certificates':L,'joint_distance_partition':M,'joint_layered':H}

def main():
    results={};cert={}
    Q,scope=paint_queries();z,c=source_results(Q,['preserve-and-serve','retain-current-members','no-incompatible-requested-commit','no-rejected-terminal','compatible-selection'])
    results['paint']={**z,'scope':scope};cert['paint']=c
    Q,scope=story_queries();z,c=source_results(Q,['top-H3','event-H3','throw-H3'])
    results['storybook']={**z,'scope':scope};cert['storybook']=c
    need(refines(c['distance_certificates']['top-H3']['partition'],c['distance_certificates']['top-H1']['partition']),'horizon-specific refinement')
    # Actual archived source join can invent a stutter, violating a valid
    # bounded progress statement although the safety-distance use may still
    # be appropriate. All lengths from source driver, select length2 cursor0.
    src=prev.prev();m,_=src.story('redo');S=m['states'];E=[(s,'redo',t) for s in S for t in m['edges']['hi'][s]];g=graph(S,E,m['goal']['hi'],[s for s in m['initial']['hi'] if S[s]['length']==2])
    Qs=[blockmap({s:v[k] for s,v in S.items()}) for k in ('length','top')]
    a=reconstruction(g,Qs);start=a['exact_joint']['initial'][0];bad=a['exact_joint']['bad']
    need((start,'redo',start) not in a['exact_joint']['edges'] and (start,'redo',start) in map(tuple,a['join_upper']['edges']),'expected spurious source join self-loop')
    need(all(q[2] in bad for q in a['exact_joint']['edges'] if q[0]==start),'actual length2 cursor advances to top')
    results['storybook-source-join-progress']={'scope':m['scope'],'initial_length2_block':start,'true_joint_edges':a['exact_joint']['edges'],'reconstructed_spurious':a['spurious_edges'],
        'one_step_top_guaranteed_exact_joint':True,'join_upper_allows_nonprogress_cycle':True,'note':'unknown progress under reconstructed join, not actual loop in source'}
    # Supplied nondeterministic controls: intersection of local stable
    # equivalences need not be stable; and even if stable, independent
    # projection edge sets can create a false joint edge.
    g,p,q=nondet(False);z=meet([p,q]);a=stable(g,p);b=stable(g,q);c=stable(g,z);need(a['stable'] and b['stable'] and not c['stable'],'nondet meet congruence failure')
    results['nondet-meet']={'left':a,'right':b,'intersection':c,'partition':z}
    g,p,q=nondet(True);z=meet([p,q]);j=reconstruction(g,[p,q]);need(stable(g,p)['stable'] and stable(g,q)['stable'] and stable(g,z)['stable'],'stable meet controlled case')
    d=reverse_distance(j['join_upper'],2);e=reverse_distance(j['exact_joint'],2);need(d[z['s1']]==1 and e[z['s1']]==3,'join upper false bad witness')
    results['stable-but-spurious-join']={'joint':j,'lower_concrete_distance':e[z['s1']],'upper_join_distance':d[z['s1']],
        'bad_combinations':'s1 has t00 and t11 successors; local bit-A=0 and bit-B=1 each have a lower successor, but no common edge to t01; cannot lift separate must/existence witnesses',
        'common_ids':joined_witnesses(g,[p,q],j['join_upper'])}
    Q=deterministic();l=[layered([q],2)['layers'] for q in Q];joint=layered(Q,2)['layers']
    need(all(same_partition(meet([z[i] for z in l]),joint[i]) for i in range(3)),'deterministic same-scope meet should be exact')
    results['deterministic-exact-sharing']={'local_layers':l,'joint_layers':joint}
    Q=mixed_scopes();l=[layered([q],2)['layers'] for q in Q];joint=layered(Q,2)['layers'];M=meet([z[-1] for z in l])
    need(not same_partition(M,joint[-1]),'mixed scope missing congruence')
    results['mixed-deterministic-scopes']={'local_layers':l,'joint_layers':joint,'meet':M,'scope1_stability':stable(Q[0]['upper'],M)}
    q=distance_vs_word();c=distance_profile(q);g=projected(q['upper'],c['partition'])
    need(c['partition']['x']==c['partition']['y'] and path_language(q['upper'],'x',('b',))!=path_language(g,c['partition']['x'],('b',)),'distance not action word exact')
    results['distance-not-word']={'partition':c['partition'],'concrete_word_b':path_language(q['upper'],'x',('b',)),'quotient_word_b':path_language(g,c['partition']['x'],('b',))}
    # Bad colors can cease to reflect if least common coarsening mistakenly
    # treated as a refinement. This actual control creates zero-step false bad.
    S=['a','b','c'];p={'a':'0','b':'0','c':'1'};q={'a':'0','b':'1','c':'1'};Z=join([p,q]);g=graph(S,[],['c'],['a'])
    need(reverse_distance(g,0)['a']==1 and reverse_distance(projected(g,Z),0)[Z['a']]==0,'coarsening spurious initial bad')
    results['join-coarsening-warning']={'join':Z,'exact_initial_distance':1,'coarsened_initial_distance':0,'note':'cap=1 at H=0'}
    # Independent requirement readouts can be compact individually and
    # exponential jointly; supplied bit population finite proof family.
    n=10;S=[''.join(map(str,x)) for x in itertools.product((0,1),repeat=n)]
    Q=[query(S,[],[],[s for s in S if s[j]=='1'],[s for s in S if s[j]=='1'],[S[0]],[S[0]],0,'bit'+str(j)) for j in range(n)]
    P=[distance_profile(q)['partition'] for q in Q];joint=meet(P);need(all(len(set(x.values()))==2 for x in P) and len(set(joint.values()))==2**n,'independent readout explosion')
    results['independent-bit-scaling']={'states':2**n,'query_count':n,'per_query_blocks':2,'sum_local_blocks':2*n,'joint_blocks':2**n,'proof':'all 2^n distinct bit readout tuples occur; any common exact readout partition must separate them'}
    # A new conjunction can require more precision even after exact
    # individual-distance sharing. u,v have same distances to B1 and B2,
    # but only v can reach intersection B1∩B2. A rooted quotient from u
    # falsely transfers the other representative's joint witness.
    S=['u','v','x','y','z'];E=[('u','a','x'),('u','a','y'),('v','a','z')]
    Q=[query(S,E,E,['x','z'],['x','z'],['u'],['u'],1,'one'),query(S,E,E,['y','z'],['y','z'],['u'],['u'],1,'two')]
    Cs=[distance_profile(q) for q in Q];M=meet([c['partition'] for c in Cs]);g=graph(S,E,['z'],['u'])
    need(M['u']==M['v'] and reverse_distance(g,1)['u']==2 and reverse_distance(projected(g,M),1)[M['u']]==1,'new conjunction coupling counterexample')
    q=query(S,E,E,['z'],['z'],['u'],['u'],1,'intersection');d=distance_profile(q);need(d['partition']['u']!=d['partition']['v'],'new query observer')
    results['new-coupled-requirement']={'old_exact_distance_meet':M,'joint_bad_initial_upper_distance':1,'concrete_new_query_distance':2,'new_query_distance_partition':d['partition'],
        'scope':'same exact declared graph; no bad intersection on u path; individual bad-reach claims each true but not jointly on one path; new colored query refines old meet'}
    # Seeded exact partial and nondeterministic graphs; direct BFS and
    # enumerated raw words, plus exhaustive partition necessity at each layer.
    r=random.Random(13012027);oracles=0;words=0;partchecks=0;detchecks=0;unknownchecks=0;liftchecks=0
    for j in range(90):
        S=[str(k) for k in range(r.randint(2,5))];A=['a','b'];E=[]
        det=j%2==0
        for s,a in itertools.product(S,A):
            ts=([r.choice(S)] if r.random()<.70 else []) if det else [t for t in S if r.random()<.33]
            E.extend((s,a,t) for t in ts)
        Lo=[e for e in E if r.random()<.7];H=r.randint(1,3);Q=[]
        for k in range(2):
            B=[s for s in S if r.random()<.35];L=[s for s in B if r.random()<.7];Q.append(query(S,Lo,E,L,B,[S[0]],[S[0]],H,f'{j}:{k}'))
        C=[distance_profile(q) for q in Q];M=meet([c['partition'] for c in C])
        Ls=[layered([q],H)['layers'] for q in Q];J=layered(Q,H);verify_layers(Q,J)
        for i,q in enumerate(Q):
            c=C[i];dist_quotient_exact(q,c)
            for p in ('upper','lower'):
                g=q[p];need(c[p]==oracle_dist(g,H),'random distance oracle')
                lg=layered_graph(g,J['layers'])
                for s in S:
                    for h in range(H+1):
                        for w in itertools.product(A,repeat=h):
                            need(path_language(g,s,w)==path_language(lg,f'{H}:{J["layers"][H][s]}',w),'raw labelled word oracle')
                            words+=1
                # Exact distance of refined shared partition: refinement
                # preserves distance profile under the SAME query graph.
                d=reverse_distance(projected(g,M),H);need(all(d[M[s]]==c[p][s] for s in S),'distance transfer to finer meet')
            lift_one_query(q['upper'],M,c['partition'],c['upper'],H);liftchecks+=1
            Jp=reconstruction(q['upper'],[c1['partition'] for c1 in C])
            d=reverse_distance(Jp['join_upper'],H);e=reverse_distance(Jp['exact_joint'],H)
            need(all(d[s]<=e[s] for s in d),'join upper distance inequality');unknownchecks+=1
        if det:
            need(all(same_partition(meet([x[h] for x in Ls]),J['layers'][h]) for h in range(H+1)),'deterministic same-scope meet exact theorem');detchecks+=1
        # Necessity/completeness of recursive joint criterion: enumerate all
        # partitions at each layer; any satisfying color/refinement and
        # successor signatures into previous common layer refines J_h.
        for h,Z in enumerate(J['layers']):
            for P in all_partitions(S):
                if h and not refines(P,J['layers'][h-1]):continue
                ok=True
                for q in Q:
                    for p in ('upper','lower'):
                        g=q[p];B=set(g['bad']);adj=collections.defaultdict(lambda:collections.defaultdict(set));A0=sorted({a for s,a,t in g['edges']})
                        for s,a,t in g['edges']:adj[s][a].add(t)
                        vals={}
                        for s in S:
                            z=(s in B,tuple(tuple(sorted({J['layers'][h-1][t] for t in adj[s][a]})) for a in A0) if h else ())
                            if P[s] in vals and vals[P[s]]!=z:ok=False;break
                            vals[P[s]]=z
                        if not ok:break
                    if not ok:break
                if ok:need(refines(P,Z),'non-coarsest joint layer')
                partchecks+=1
        oracles+=1
    # Reject corrupt distances or layer proof, verify no silent source merge.
    neg=0;q=distance_vs_word();c=distance_profile(q);d=dict(c['upper']);d['x']=0
    try:verify_distance(q['upper'],q['H'],d)
    except ValueError:neg+=1
    else:raise AssertionError('false distance accepted')
    L=layered([q]);L['layers'][1]={s:'same' for s in L['layers'][1]}
    try:verify_layers([q],L)
    except ValueError:neg+=1
    else:raise AssertionError('bad layer collapse accepted')
    return {'results':results,'validation':{'seeded_partial_graphs':oracles,'raw_labelled_word_oracles':words,'partition_necessity_checks':partchecks,
       'deterministic_common_meet_oracles':detchecks,'join_upper_distance_oracles':unknownchecks,'one_query_spurious_lift_oracles':liftchecks,'negative_controls':neg,
       'no_actual_product_execution':True}},cert
def entry():
    o=Path(sys.argv[-1]);z,c=main()
    for k,v in [('results.json',z),('certificates.json',c)]:
        b=(json.dumps(v,sort_keys=True,ensure_ascii=False,indent=2)+'\n').encode();p=o/k
        if '--verify' in sys.argv:need(p.read_bytes()==b,'byte mismatch '+k)
        else:p.write_bytes(b)
    print(z['validation'])
if __name__=='__main__':entry()
