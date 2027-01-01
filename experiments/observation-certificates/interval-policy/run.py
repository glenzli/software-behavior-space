#!/usr/bin/env python3
import copy,json,sys,random
from pathlib import Path
from argparse import ArgumentParser
from interval import *
from source_models import *
from probes import directed

def finite_fixture(rows):
    obs={'x':[0,1],'y':[0,1]}
    return {'scope':{'case':'explicit controlled correlation fixture'},'stable':True,'cost':{'x':1,'y':1},'domains':obs,'actions':['a','b'],'original_rows':rows}

def negatives(finites):
    outcomes={}
    def reject(name,fn):
        try:fn()
        except(ValueError,KeyError,TypeError):outcomes[name]='rejected'
        else:raise AssertionError('accepted false certificate: '+name)
    x=rust_input(64);r=combine(x)
    reject('source_cut_hash_changed',lambda:check({**x,'scope':{**x['scope'],'cut':'later'}},r))
    z=copy.deepcopy(x);z['stable']=False;a=combine(z);check(z,a);need(a['status']=='UNKNOWN','changing cut promoted')
    outcomes['changing_cut']='UNKNOWN'
    z=copy.deepcopy(x);z['upper'].pop();reject('omitted_symbolic_product_cell',lambda:audit_rust(z))
    z=copy.deepcopy(x);z['upper'][0]['sure']=['predict-111'];reject('wrong_guarantee_polarity',lambda:audit_rust(z))
    z=copy.deepcopy(x);z['lower'][0]['maybe']=['predict-000'];reject('wrong_exclusion_polarity',lambda:audit_rust(z))
    z=copy.deepcopy(x);z['evidence']['selected_history_witnesses'][0]['history'][0]=False;reject('bad_summary_history',lambda:audit_rust(z))
    z=copy.deepcopy(x);z['evidence']['source']['runtime_mir_sha256']='fake';reject('bad_source_provenance',lambda:audit_rust(z))
    z=copy.deepcopy(r);z['worst_upper']-=1;reject('bad_upper_cost',lambda:check(x,z))
    z=copy.deepcopy(r);z['upper']['policy']['if'].pop(next(iter(z['upper']['policy']['if'])));reject('missing_observation_outcome',lambda:check(x,z))
    z=copy.deepcopy(r);z['lower']['binding']='fake';reject('forged_lower_proof_binding',lambda:check(x,z))
    z=copy.deepcopy(r);z['lower']=None;reject('claimed_optimum_without_lower',lambda:check(x,z))
    # Real source bound hidden upper information: no result is a negative proof.
    z=rust_input(64,hide=True);a=combine(z);check(z,a);need(a['status']=='UNKNOWN','missing upper proof promoted');outcomes['missing_guarantees_are_not_unsafe']='UNKNOWN'
    y=finite_fixture([{'id':'0','obs':{'x':0,'y':0},'allowed':['a']},{'id':'1','obs':{'x':1,'y':1},'allowed':['b']}])
    U=[{'id':'a','restrict':{'x':[0],'y':[0]},'sure':['a']},{'id':'b','restrict':{'x':[1],'y':[1]},'sure':['b']}]
    L=[witness(row) for row in y['original_rows']]
    a=as_interval(y,U+[{'id':'spurious','restrict':{'x':[0],'y':[1]},'sure':[]}],L,{})
    qualify(y,a);p=combine(a);check(a,p);need(p['status']=='UNKNOWN' and p['worst_lower']==1,'overapprox no-policy promoted')
    b=as_interval(y,U,L,{});qualify(y,b);t=combine(b);check(b,t);need(t['status']=='CERTIFIED_OPTIMUM' and t['worst_upper']==1,'empty spurious removal')
    outcomes['genuine_lower_budget_spurious_upper_no_policy']={'before':'UNKNOWN','after':'CERTIFIED_OPTIMUM','worst':1}
    c=as_interval(y,U,L[:1],{});qualify(y,c);p=combine(c);check(c,p);need((p['worst_lower'],p['worst_upper'])==(0,1) and p['status']=='CERTIFIED_POLICY_WITH_GAP','subset optimistic promoted')
    outcomes['single_sample_pass_does_not_close_lower']={'interval':[0,1]}
    # Same observed x,y but different hidden state: lower table genuinely excludes actions.
    y=finite_fixture([{'id':'H0','obs':{'x':0,'y':0},'allowed':['a']},{'id':'H1','obs':{'x':0,'y':0},'allowed':['b']}])
    I=as_interval(y,[{'id':'all','restrict':{'x':[0],'y':[0]},'sure':[]}],[witness(row) for row in y['original_rows']],{})
    qualify(y,I);p=combine(I);check(I,p);need(p['status']=='CERTIFIED_NO_POLICY','genuine incompatibility missed')
    outcomes['duplicate_observation_distinct_hidden_witnesses']='CERTIFIED_NO_POLICY'
    o=finites['storybook-joint-raw'];U=exact_cover(o);I=as_interval(o,U,[],{})
    z=copy.deepcopy(I);z['upper'][0]['sure']=['continue-keep'];reject('finite_source_illegal_positive_promotion',lambda:qualify(o,z))
    z=copy.deepcopy(I);w=witness(o['original_rows'][0]);w['maybe']=[];z['lower']=[w];reject('finite_source_illegal_negative_promotion',lambda:qualify(o,z))
    z=copy.deepcopy(I);z['upper'].pop();reject('finite_source_coverage_missing',lambda:qualify(o,z))
    z=copy.deepcopy(I);z['scope']['cut']='later';reject('finite_source_cut_mismatch',lambda:qualify(o,z))
    # Actual read history across different states can't qualify this method.
    return outcomes

def outcome_polarity():
    # Complete finite exhaustive interval checks for one real action with four
    # outcomes, both availability contracts. A missing upper relation is tested
    # separately, and is not the empty upper relation.
    D={0:True,1:True,2:False,3:False};allsets=[set(i for i in D if (m>>i)&1) for m in range(16)]
    checked=0
    for actual,lo,hi in itertools.product(allsets,repeat=3):
        if not lo<=actual<=hi:continue
        for nonempty in (True,False):
            a,b=action_bounds(['a'],D,{'a':lo},{'a':hi},nonempty)
            truth= (not nonempty or bool(actual)) and all(D[t] for t in actual)
            need((not a or truth) and (not truth or b),'outcome bound unsound');checked+=1
    def b(lo,hi,nonempty=True):return action_bounds(['a'],D,{'a':lo},{'a':hi},nonempty)
    need(b([],None)==([],['a']) and b([],[])==([],[]) and b([],[],False)==(['a'],['a']),'unknown/empty action conflation')
    need(b([0],None)==([],['a']) and b([0],[0,2])==([],['a']) and b([2],None)==([],[]),'outcome polarity')
    need(b([],[0])==([],['a']) and b([0],[0])==(['a'],['a']),'availability lower witness')
    return {'exhaustive_action_interval_checks':checked,'good_sample_only_is_not_proof':True,'possible_bad_only_is_not_exclusion':True,'witness_bad_excludes':True,'unavailable_vs_uncovered':True}

def interval_small_sweep():
    # Verify interval inequalities against independent exact full point solver,
    # from complete truth tables with random withheld witness actions and
    # dropped upper guarantees; all support dims explicit in finite fixture.
    rng=random.Random(70101);count=0;status={}
    for _ in range(120):
        rows=[]
        for i,(a,b) in enumerate(itertools.product((0,1),repeat=2)):
            if rng.randrange(5)==0:continue
            rows.append({'id':str(i),'obs':{'x':a,'y':b},'allowed':[act for act in ['a','b'] if rng.randrange(2)]})
        if not rows:continue
        F=finite_fixture(rows);U=[{'id':'B'+r['id'],'restrict':{f:[v] for f,v in r['obs'].items()},'sure':[a for a in r['allowed'] if rng.randrange(2)]} for r in rows]
        L=[witness(r,[a for a in F['actions'] if a in r['allowed'] or rng.randrange(2)]) for r in rows if rng.randrange(2)]
        I=as_interval(F,U,L,{});qualify(F,I);r=combine(I);check(I,r)
        # Independent explicit-tree minimax on real rows, using recursive partition;
        # no interval cover optimization, previous adaptive proof or certificates.
        def brute(B,fs):
            if set.intersection(*(set(row['allowed']) for row in B)):return 0
            opts=[]
            for f in fs:
                parts=[[row for row in B if row['obs'][f]==v] for v in F['domains'][f]]
                child=[brute(s,[g for g in fs if g!=f]) for s in parts if s]
                if None not in child:opts.append(F['cost'][f]+max(child))
            return min(opts) if opts else None
        t=brute(rows,list(F['cost']))
        if r['status']=='CERTIFIED_NO_POLICY':need(t is None,'false impossible')
        else:
            lo=r['worst_lower'];hi=r['worst_upper']
            need(t is None or lo<=t,'false lower budget')
            if hi is not None:need(t is not None and t<=hi,'false upper budget')
            if r['status']=='CERTIFIED_OPTIMUM':need(t==lo==hi,'false exact optimum')
        count+=1;status[r['status']]=status.get(r['status'],0)+1
    return {'trials':count,'statuses':status,'oracle':'full row exact point recursion on tiny controlled cases'}

def make():
    fs=finite_originals();cases={};probes={}
    for n,x in fs.items():
        U=exact_cover(x);out=directed(x);probes[n]=out
        I=as_interval(x,U,out['final_lower_witnesses'],{'finite_declared_model':'offline source qualification, probes from unresolved boxes'})
        cases[n]=(I,qualify(x,I))
    for name,n,changed,whole,hide in [('rust-one',1,False,False,False),('rust-repeat-64',64,False,False,False),('rust-repeat-64-changed',64,True,False,False),
                                    ('rust-repeat-64-whole-record',64,False,True,False),('rust-repeat-64-uncertain',64,False,False,True)]:
        I=rust_input(n,changed,whole,hide);cases[name]=(I,audit_rust(I))
    results={};cert={}
    for name,(x,q) in cases.items():
        r=combine(x);check(x,r)
        results[name]={'status':r['status'],'bounds':[r.get('worst_lower'),r.get('worst_upper')],
                      'upper_blocks':len(x['upper']),'lower_witnesses':len(x['lower']),
                      'qualification':q,'policy':r['upper']['policy'] if r.get('upper') else None,
                      'scope':x['scope'],'proof_digest':digest(r),'model_digest':digest(x)}
        if 'represented_pre_record_and_history_points' in x['evidence']:results[name]['represented_points']=x['evidence']['represented_pre_record_and_history_points']
        cert[name]={'interval':x,'proof':r}
    need(results['paint-preserve-and-serve']['bounds']==[4,4] and probes['paint-preserve-and-serve']['selected_source_model_rows']==7,'Paint expected replay')
    need(results['storybook-joint-raw']['bounds']==[2,2] and probes['storybook-joint-raw']['selected_source_model_rows']==3,'Storybook expected replay')
    need(results['rust-one']['bounds']==results['rust-repeat-64']['bounds']==[3,3],'Rust cost')
    need(results['rust-repeat-64']['represented_points']==2**75,'Rust history domain')
    need(results['paint-atomic-error']['status']==results['rust-repeat-64-changed']['status']=='CERTIFIED_NO_POLICY','invalid genuine lower')
    need(results['rust-repeat-64-uncertain']['status']=='UNKNOWN','unproved claim')
    p=results['rust-repeat-64-changed']['qualification']['pointwise_scope_counts'];need(p['capable_exact_source_oracle']==2**74+1024 and p['no_action_exact_source_oracle']==2**74-1024,'symbolic safe-space counts')
    need(results['rust-repeat-64-whole-record']['bounds']==[0,0],'full-record recurrence')
    return fs,cert,{'schema':'sbs-interval-policy-v1','cases':results,'probes':probes,
                    'negative_and_boundary_controls':negatives(fs),'independent_small_oracle':interval_small_sweep(),'suffix_evidence_polarity':outcome_polarity(),
                    'scope':'only stable finite frozen abstract domains; upper actions proven for all covered actual states; lower concrete modeled witnesses with proven exclusions; no runtime production tests or traffic estimates'}

def main():
    p=ArgumentParser();a=p.add_mutually_exclusive_group(required=True);a.add_argument('--emit',type=Path);a.add_argument('--verify',type=Path);o=p.parse_args()
    fs,c,s=make();dst=o.emit or o.verify
    if o.verify:
        old=json.loads((dst/'certificates.json').read_text());need(set(old)==set(c),'cert case drift')
        for k,b in old.items():
            I=b['interval'];p=b['proof']
            if k in fs:qualify(fs[k],I)
            else:audit_rust(I)
            check(I,p)
    for f,data in [('certificates.json',c),('results.json',s)]:
        blob=(json.dumps(data,sort_keys=True,separators=(',',':'))+'\n').encode()
        if o.emit:(dst/f).write_bytes(blob)
        else:need((dst/f).read_bytes()==blob,'not byte identical: '+f)
    print('8 scoped cases; '+str(s['independent_small_oracle']['trials'])+' independent interval oracle trials; '+str(len(s['negative_and_boundary_controls']))+' negative/boundary controls; '+('saved' if o.emit else 'checked archived proofs and replayed bytes'))
if __name__=='__main__':main()
