from pathlib import Path
import sys,json,copy,itertools,random,math
from compose import *
from fixtures8 import *
from schedule import *

def reject(fn):
    try:fn()
    except ValueError:return True
    raise AssertionError('negative control accepted')

def local(m,N):
    c=R.solve(m,N);R.check(m,c);return c
def selected(C):return {k:v['minimal_pairs'][0] for k,v in C.items()}
def count_oracle(G,proj,maps,N):
    # Direct dynamic step extension retaining each concrete path, not max
    # semiring recurrence or shuffling formula. Only on small N/product.
    d=[(s,dict.fromkeys(proj[s],0)) for s in G['initial']['hi']];maxima=dict.fromkeys(next(iter(proj.values())),0)
    levels=[len(d)];bad=[]
    adj=collections.defaultdict(list)
    for e,v in G['edges']['hi'].items():adj[v['from']].append((e,v))
    for n in range(N+1):
        bad.append(sum(s in G['bad']['hi'] for s,_ in d))
        for s,cs in d:
            for k,v in cs.items():maxima[k]=max(maxima[k],v)
        if n==N:break
        nxt=[]
        for s,cs in d:
            for e,v in adj[s]:nxt.append((v['to'],{k:cs[k]+len(maps[e][k]) for k in cs}))
        d=nxt;levels.append(len(d))
    return {'levels':levels,'max_projected_steps':maxima,'bad_path_counts':bad}
def random_module(r,n,label):
    F={f'f{k}':r.randint(1,3) for k in range(r.randint(1,2))}
    m=prev.blank({'case':label},F)
    for i in range(n):
        bad=i!=0 and r.random()<.35
        prev.add_state(m,str(i),[r.randrange(2)],{k:r.randrange(2) for k in F},i==0 or r.random()<.2,bad=bad,upper_bad=i!=0 and not bad and r.random()<.25)
    for i,j in itertools.product(range(n),repeat=2):
        if r.random()<.4:prev.add_edge(m,f'{i}:{j}',str(i),str(j),lo=r.random()<.70)
    m['anchors']=[{'initial':'0','edges':[]}]
    for k in range(1+r.randint(0,1)):
        ri={s for s in m['initial']['hi'] if r.random()<.25};re={i for i in m['edges']['hi'] if r.random()<.4}
        prev.assume(m,'a'+str(k),'seeded admission',lambda s:s in ri,lambda i,e:i in re)
    return m

def compute():
    out={};cert={}
    M={'P':prev.paint(),'S':prev.story()}
    for N in (1,2,3):
        C={k:local(m,N) for k,m in M.items()};c=independent(M,C);out['full-product@'+str(N)]=c;cert['full-local@'+str(N)]=C
    c=out['full-product@2'];need(len(c['minimal_pairs'])==20 and c['symbolic_states']==53760 and c['local_state_sum']==1712,'full product structural count')
    C=cert['full-local@2'];choices=selected(C)
    L={k:[R.path_counts(m,choices[k],j)['length_N'] for j in range(3)] for k,m in M.items()}
    need(L=={'P':[336,336,336],'S':[2,6,18]},'known actual local path counts')
    out['full-capped-schedule@100']=schedule(100,{'P':2,'S':2},C,L)
    out['full-capped-schedule@20']=schedule(20,{'P':2,'S':2},C,L)
    # One million+ global shuffles can be discharged from local witnesses
    # and nine scheduler states, without building full 53,760-state product.
    M=source_small();C={k:local(m,2) for k,m in M.items()};G,P,E=make_product(M);c=independent(M,C);q=local(G,2)
    need(c['minimal_pairs']==q['minimal_pairs']==R.exhaust(G,2),'actual reduced product exact support family')
    out['source-small-product']={'factorized':c,'global_supports':q['minimal_pairs'],'actual_states':len(G['states']),'actual_edges':len(G['edges']['hi'])}
    cert['source-small-local']=C;cert['source-small-product']=q
    def cap(k,p,i,e):return k!='S' or int(p['S'].split(':')[2])<2
    selected0=selected(C)
    for key,cp in [('capped',cap),('uncapped',None)]:
        G,P,E=make_product(M,cp,idle=True);AC=action_counts(G,M,'product');z=bridge(G,P,E,M,selected0,{k:2 for k in M},100,count_contract=AC)
        out['source-small-'+key]={'bridge':z,'actual_lower_bad':R.shortest(G,[],100,'lo',True)}
        cert['source-small-'+key+'-bindings']={'global':digest(G),'projection':digest([P,E]),'count':digest(AC)}
        b=bridge(G,P,E,M,selected0,{k:2 for k in M},4,count_contract=AC);o=count_oracle(G,P,E,4)
        need(b['max_projected_steps']==o['max_projected_steps'],'explicit trace budget oracle')
        out['source-small-'+key]['small_path_oracle']=o
        if key=='capped':
            need(z['status']=='CERTIFIED_COMPOSITION' and z['max_projected_steps']=={'P':2,'S':2} and not sum(o['bad_path_counts']),'capped scope')
            localwords={k:[R.path_counts(m,selected0[k],j)['length_N'] for j in range(3)] for k,m in M.items()}
            want=schedule(4,{'P':2,'S':2},C,localwords);need(want['exact_global_paths_at_N']==o['levels'][-1] and want['exact_prefix_paths_le_N']==sum(o['levels']),'source shuffling oracle')
            # A deleted action projection must not silently claim a count of
            # zero, including state-preserving invocation labels.
            t=copy.deepcopy(E);edge=next(e for e,p in t.items() if p['S'])
            t[edge]['S']=[]
            # Select reachable edge, not arbitrary unreachable source state.
            reach=set(G['initial']['hi'])
            edge=next(e for e,p in E.items() if p['S'] and G['edges']['hi'][e]['from'] in reach);t=copy.deepcopy(E);t[edge]['S']=[]
            x=bridge(G,P,t,M,selected0,{k:2 for k in M},4,count_contract=AC)
            need(any(v['kind']=='action-count-contract-mismatch' for v in x['failures']),'hidden invocation undercount')
            out['count-tamper']={'detected':True,'edge':edge}
        else:
            need(z['status']=='UNKNOWN_COMPOSITION' and z['max_projected_steps']['S']==3 and out['source-small-'+key]['actual_lower_bad'] is not None,'uncapped required horizon exhaustion')
    M,G,P,E=shared_provider();C={k:local(m,2) for k,m in M.items()};q=local(G,2);z=providers(G,P,M,{'L':['private'],'R':['private']})
    need(z['provider_front']==q['minimal_pairs']==[['packed'],['L-private','R-private']],'shared packed global observer')
    out['shared-provider']={'local_fronts':{k:C[k]['minimal_pairs'] for k in C},'local_greedy_cost_sum':4,'global_min_cost':3,'provider':z,'global_exact_front':q['minimal_pairs']}
    cert['shared-provider-global']=q;cert['shared-provider-local']=C
    M,G,P,E=shared_environment_conflict();C={k:local(m,1) for k,m in M.items()};q=local(G,1);f=independent(M,C)
    need(f['minimal_pairs']==[['A::only-own-mode','B::only-own-mode']] and not q['minimal_pairs'],'shared admission incompatibility')
    out['shared-environment']={'naive_independent_front':f['minimal_pairs'],'actual_correlated_front':q['minimal_pairs'],
       'forbidden_assumptions':q['forbidden_assumptions'],'actual_lower_bad':R.shortest(G,[],1,'lo',True),'global_anchor_roots':G['initial']['lo']}
    cert['shared-environment']=q
    # Independent local valid records do not express the coupling objective.
    for mode in ('atomic','unrestricted','stale-prepare','recheck','atomic-invalidate'):
        M,G,P,E=rust_global(mode);C={k:local(m,100) for k,m in M.items()};S0=selected(C)
        body=bridge(G,P,E,M,S0,{k:100 for k in M},100,count_contract=action_counts(G,M,'rust'))
        need(body['status']=='UNKNOWN_COMPOSITION' and any(x['kind']=='unreflected-global-bad' for x in body['failures']),'independent local requirements cannot reflect coupling')
        MM,PP,EE=rust_coupling(M,G,P,E,mode);q=local(MM['coupling'],100)
        bad=R.shortest(G,[],100,'lo',True)
        z={'local_only':body,'compact_coupling_states':len(MM['coupling']['states']),'full_global_states':len(G['states']),
           'compact_coupling_edges':len(MM['coupling']['edges']['hi']),'global_edges':len(G['edges']['hi']),
           'coupling_minimal_supports':q['minimal_pairs'],'actual_declared_lower_bad':bad}
        if q['minimal_pairs']:
            for K in q['minimal_pairs']:
                SS={**S0,'coupling':K};j=bridge(G,PP,EE,MM,SS,{k:100 for k in MM},100,count_contract=action_counts(G,MM,'rust'))
                need(j['status']=='CERTIFIED_COMPOSITION' and bad is None,'sound coupling bridge')
            z['complete_bridge']=j
        else:
            need(bad is not None,'expected controlled lower counterexample')
        if mode=='atomic-invalidate':need(q['minimal_pairs']==[['A-active','B-active','permitA','permitB']],'nonlocal coupled support')
        if mode=='stale-prepare':need(len(bad['edges'])==4,'stale prepared lower path length')
        out['rust-'+mode]=z;cert['rust-'+mode+'-coupling']=q;cert['rust-'+mode+'-local']=C
    for mode in ('stale','corrected'):
        M,G,P,E=paint_frame(mode);C={k:local(m,3) for k,m in M.items()};z=bridge(G,P,E,M,selected(C),{k:3 for k in M},3,count_contract=action_counts(G,M,'paint'))
        bad=R.shortest(G,[],3,'lo',True);out['paint-'+mode]={'bridge':z,'actual_or_controlled_lower_path':bad}
        cert['paint-'+mode]=C
        if mode=='stale':
            need(z['status']=='UNKNOWN_COMPOSITION' and len(bad['edges'])==2 and any(x['edge']=='foreign' for x in z['failures'] if 'edge' in x),'real archived cut invalidation')
            need('lost' in G['bad']['lo'] and G['edges']['lo']['apply-captured']['to']=='lost','actual lost C outcome')
            out['paint-'+mode]['archived_loss_lower_path']=['capture','foreign','apply-captured']
        else:need(z['status']=='CERTIFIED_COMPOSITION' and bad is None,'controlled invalidation correct, no service claim')
    M,G,P,E,AC=story_macro();C1={k:local(m,1) for k,m in M.items()};C2={k:local(m,2) for k,m in M.items()}
    s1={'S':['gt0']};s2=selected(C2)
    a=bridge(G,P,E,M,s1,{'S':1},1,count_contract=AC);b=bridge(G,P,E,M,s2,{'S':2},1,count_contract=AC)
    need(a['status']=='UNKNOWN_COMPOSITION' and a['max_projected_steps']['S']==2 and b['status']=='CERTIFIED_COMPOSITION','macro budget must count constituent actions')
    # Even though the selected one-bit observation puts index1 and index2
    # into the same block, it is not valid to undercount the macro invocation.
    T=copy.deepcopy(E);key=next(iter(T));T[key]['S']=T[key]['S'][:1]
    q=bridge(G,P,T,M,s1,{'S':1},1,count_contract=AC)
    need(any(v['kind']=='action-count-contract-mismatch' for v in q['failures']),'two invocations hidden under same quotient observation')
    out['storybook-macro']={'short_local_horizon':a,'adequate_local_horizon':b,'actual_global_paths':R.path_counts(G,[],1),'tampered_macro_rejected':True};cert['storybook-macro-local1']=C1;cert['storybook-macro-local2']=C2
    # Cross-boundary assumption transfer and unknown projection negative controls.
    neg=0
    for what in ('initial-state','edge-mapping','false-reflection','malformed-projection'):
        PP=copy.deepcopy(P);EE=copy.deepcopy(E);GG=copy.deepcopy(G)
        if what=='initial-state':
            s=GG['initial']['hi'][0];PP[s]['S']=next(t for t in M['S']['states'] if M['S']['states'][t]['features']['cursor']==1)
        elif what=='edge-mapping':del EE[next(iter(EE))]['S']
        elif what=='false-reflection':
            s=GG['initial']['hi'][0];GG['bad']['hi'].append(s)
        else:del PP[next(iter(PP))]
        if what=='malformed-projection':reject(lambda:bridge(GG,PP,EE,M,s2,{'S':2},1,count_contract=AC))
        else:need(bridge(GG,PP,EE,M,s2,{'S':2},1,count_contract=AC)['status']=='UNKNOWN_COMPOSITION','bad bridge accepted: '+what)
        neg+=1
    out['bridge-negative-controls']={'rejected':neg+2}
    # Exact factorization theorem tested on independent partial finite
    # products under admission filters and arbitrary baseline observations.
    r=random.Random(8012027);oracle=0;checks=0
    for i in range(96):
        M={k:random_module(r,r.randint(2,4),f'random-{i}-{k}') for k in ('X','Y')};N=r.randint(0,3)
        C={k:local(m,N) for k,m in M.items()};G,P,E=make_product(M);f=independent(M,C);q=local(G,N)
        need(f['minimal_pairs']==q['minimal_pairs']==R.exhaust(G,N),'independent product exact min family including partial evidence and assumptions')
        need(f['symbolic_states']==len(G['states']) and f['symbolic_edges']=={k:len(v) for k,v in G['edges'].items()},'factorized structural counts')
        oracle+=1
        if q['minimal_pairs']:
            # Independently verify local-to-global projection under product
            # selected assumptions; global choice induces per-module choices.
            for s in q['minimal_pairs'][:2]:
                Sel={k:[f.split('::',1)[1] for f in s if f.startswith(k+'::')] for k in M}
                z=bridge(G,P,E,M,Sel,{k:N for k in M},N,s,count_contract=action_counts(G,M,'product'))
                need(z['status']=='CERTIFIED_COMPOSITION' and R.direct_verify(G,s,N),'bridge on exact independent factorized theorem')
                checks+=1
    return cert,{'results':out,'validation':{'seeded_independent_product_oracles':oracle,'seeded_bridge_checks':checks,
        'source_small_complete_subset_oracle':1,'provider_complete_subset_oracle':1,'source_direct_path_extension_oracles':2,
        'source_derived_or_controlled_cases':len(out),'bridge_negative_controls':neg+2,'no_new_product_execution':True}}

def entry():
    out=Path(sys.argv[-1]);verify='--verify' in sys.argv;c,r=compute()
    for name,obj in [('certificates.json',c),('results.json',r)]:
        b=(json.dumps(obj,sort_keys=True,ensure_ascii=False,indent=2)+'\n').encode();p=out/name
        if verify:need(p.read_bytes()==b,name+' byte mismatch')
        else:p.write_bytes(b)
    print(r['validation'])
if __name__=='__main__':entry()
