#!/usr/bin/env python3
"""Generic finite relation entry point. Use -B to leave no pycache anywhere.
--manifest catalog; or --relation + --query for an explicit supplied finite model."""
import argparse,copy,json,sys
from pathlib import Path
import core,adapters
HERE=Path(__file__).resolve().parent
def build(spec):
    core.need(isinstance(spec,dict) and 'kind' in spec,'relation catalog entry')
    if spec['kind']=='registered':
        core.keys(spec,'kind','name');return adapters.get_registered(spec['name'])
    if spec['kind']=='supplied':
        core.keys(spec,'kind','relation');return core.validate_relation(spec['relation'],registered=False)
    raise ValueError('unknown relation kind')
def one(r,q,oracle=False):
    result,rows=core.query(r,q)
    core.replay(result,r,q)
    result['scope']=r['meta']['scope'];result['cut']=r['meta']['cut'];result['coverage']=r['meta']['coverage']
    result['source_provenance']=r['meta']['provenance'];result['replayed']=True
    if oracle and len(q['costs'])<=10:
        o=core.small_oracle(rows,q);cert=result['certificate']
        if cert['status']=='MINIMUM_IN_DECLARED_MODEL':
            core.need(o['minimum']==cert['cost'],'independent subset oracle disagreed')
        else:core.need(o['minimum'] is None,'oracle found policy despite no-solution')
        result['independent_small_subset_oracle']=o
    elif oracle:
        result['full_subset_space']=2**len(q['costs'])
    return result
def load_catalog(m):
    core.keys(m,'schema','relation_catalog','queries')
    core.need(m['schema']=='sbs-generic-finite-query-v1','manifest schema')
    core.need(isinstance(m['relation_catalog'],dict) and isinstance(m['queries'],list),'catalog/query list')
    rels={};errors={}
    for key,s in m['relation_catalog'].items():
        try:rels[key]=build(s)
        except core.Unknown as e:errors[key]={'status':'UNKNOWN','reason':str(e)}
        except (ValueError,KeyError,TypeError) as e:errors[key]={'status':'INVALID_INPUT','reason':str(e)}
    return rels,errors
def run(m,oracle=True):
    rels,errors=load_catalog(m);result={};queries={}
    for job in m['queries']:
        core.keys(job,'id','relation','query')
        jid=job['id'];core.need(jid not in result and job['relation'] in m['relation_catalog'],'duplicate job or unknown catalog key')
        q=job['query'];core.need(q['id']==jid,'job/query identity mismatch');queries[jid]=q
        if job['relation'] in errors:result[jid]=errors[job['relation']];continue
        r=rels[job['relation']]
        try:result[jid]=one(r,q,oracle)
        except core.Unknown as e:result[jid]={'status':'UNKNOWN','reason':str(e)}
        except (ValueError,KeyError,TypeError) as e:result[jid]={'status':'INVALID_INPUT','reason':str(e)}
    return result,rels,queries

def regressions(m,results,rels,queries):
    # Same seven source-bound regression queries; compare independently produced
    # common minima/action-set incompatibility to accepted historical certificate.
    _,_,prior,_=adapters.previous();replay=0
    for id,r in prior['query_results'].items():
        c=r['certificate'];n=results[id]
        if c['minimum_observation'] is None:core.need(n['status']=='NO_ACTION_IN_DECLARED_ROW','old no-action result changed')
        else:
            core.need(n['status']=='MINIMUM_IN_DECLARED_MODEL' and n['certificate']['cost']==c['minimum_cost'],'minimum cost regression')
            core.need(sorted(n['certificate']['selected']) in [sorted(z) for z in c['all_cost_minimum_ties']],'new minimum outside accepted tie set')
        replay+=1
    # Rust fixed source actual record domain, changed independent contract lower and predictor.
    ru=results['rust-record-policy'];rv=results['rust-return-classifier'];rx=results['rust-changed-contract']
    core.need(ru['status']=='MINIMUM_IN_DECLARED_MODEL' and ru['certificate']['cost']==0 and ru['rows']==4096,'Rust source relation regression')
    core.need(rv['status']=='MINIMUM_IN_DECLARED_MODEL' and rv['certificate']['cost']==3,'Rust predictor projection')
    w=rx['certificate']['witness'];core.need(rx['status']=='NO_ACTION_IN_DECLARED_ROW' and rx['certificate']['empty_rows']==1024,'Rust altered contract counterexample count')
    core.need(w['evidence'] is not None and w['input']['amount_percent']==100 and w['input']['enabled'] and not w['input']['requestedPresent'],'Rust aligned controlled counterexample')
    # Synthetic wide hitting example has exact independent packing lower bound 12,
    # no 2^24 powerset enumeration. No production or runtime speed claim.
    w=results['supplied-pairs-minimum'];core.need(w['certificate']['cost']==12 and w['certificate']['selected']==[f'a{i:02}' for i in range(12)],'wide hitting proof')
    core.need(w['certificate']['proof_nodes']==1 and w['full_subset_space']==2**24,'wide lower proof shape')
    core.need(results['partial-unknown']['status']==results['missing-adapter-unknown']['status']=='UNKNOWN','missing coverage promotion')
    return {'accepted_paint_storybook_queries_replayed':replay,'rust_fixed_structural_rows':ru['rows'],
      'rust_changed_requirement_counterexample_rows':rx['certificate']['empty_rows'],'rust_prediction_raw_cost':rv['certificate']['cost'],
      'supplied_24_field_example':{'powerset_candidates_not_enumerated':2**24,'optimal_cost':12,
       'search_nodes_total':w['certificate']['search_nodes_total'],'final_lower_bound_proof_nodes':w['certificate']['proof_nodes'],
       'independent_disjoint_pair_lower_bound':12}}

def negative_tests(m,results,rels,queries):
    neg={}
    def reject(name,fn):
        try:fn()
        except (core.Unknown,ValueError,KeyError,TypeError) as e:neg[name]=str(e)
        else:raise AssertionError('accepted invalid '+name)
    paint=rels['paint'];q=queries['paint-preserve-and-serve']
    x=copy.deepcopy(q);x['expected_cut']='before-commitPreview'
    reject('changed_cut',lambda:core.query(paint,x))
    x=copy.deepcopy(q);x['requirement']=['lit','bool',True]
    reject('stale_changed_requirement',lambda:core.replay(results[q['id']],paint,x))
    x=copy.deepcopy(q);x['costs']['unregistered_field']=1
    reject('unknown_projection',lambda:core.query(paint,x))
    x=copy.deepcopy(q);x['requirement']=['and',['lit','int',1]]
    reject('typed_nonboolean_requirement',lambda:core.query(paint,x))
    x=copy.deepcopy(q);x['requirement']=['arbitrary_call']
    reject('unknown_requirement_operator',lambda:core.query(paint,x))
    # Spoofing a registered source identity via supplied JSON is prohibited.
    sup=m['relation_catalog']['supplied-pairs']['relation'];x=copy.deepcopy(sup)
    x['meta']['origin']='registered-source-summary';x['meta']['scope']='native production'
    reject('unverified_production_claim',lambda:core.validate_relation(x))
    x=copy.deepcopy(sup);x['rows'].append(copy.deepcopy(x['rows'][0]))
    reject('duplicate_row_id',lambda:core.validate_relation(x))
    x=copy.deepcopy(sup);x['rows'][0]['suffixes'].pop('one')
    reject('missing_action_is_not_unavailable',lambda:core.validate_relation(x))
    # Runtime field bounds and exact type; even accepted Rust relation validator refuses bad supplied payload shape.
    r=rels['rust'];x={**r,'rows':[copy.deepcopy(r['rows'][0])]}
    x['rows'][0]['input']['amount_percent']=256
    reject('u8_overflow',lambda:core.validate_relation(x,registered=True))
    x=copy.deepcopy(sup);x['rows'][0]['input']['a00']=1
    reject('integer_is_not_bool',lambda:core.validate_relation(x))
    # Lower-bound proof tree integrity: dropping one disjoint constraint invalidates cost certificate.
    rr=rels['supplied-pairs'];qq=queries['supplied-pairs-minimum'];z=copy.deepcopy(results[qq['id']])
    z['certificate']['hitting_certificate']['lower_tree']['prune_packing'].pop()
    reject('forged_lower_bound_packing',lambda:core.replay(z,rr,qq))
    z=copy.deepcopy(results[qq['id']]);z['certificate']['cost']-=1
    reject('forged_optimal_cost',lambda:core.replay(z,rr,qq))
    z=copy.deepcopy(results[q['id']]);z['certificate']['selected']=[]
    reject('forged_selected_fields',lambda:core.replay(z,paint,q))
    # Generic supplied relation with proper multiple suffixes, then no suffix.
    tiny={'meta':{'id':'tiny','origin':'supplied-finite-model','coverage':'exact-on-declared-domain','scope':'supplied finite model only','cut':'demo','provenance':{}},
          'input_types':{'x':{'kind':'bool'}},'outcome_types':{'ok':{'kind':'bool'}},'actions':['a'],
          'rows':[{'id':'r','input':{'x':True},'suffixes':{'a':[{'ok':True},{'ok':False}]},'evidence':None}]}
    tq={'id':'tiny','relation_id':'tiny','expected_scope':'supplied finite model only','expected_cut':'demo','require_nonempty':True,
        'actions':['a'],'requirement':['get','o.ok'],'initial_observations':[],'costs':{'x':1}}
    z=one(core.validate_relation(tiny),tq)
    core.need(z['status']=='NO_ACTION_IN_DECLARED_ROW','universal suffix omitted')
    neg['one_good_one_bad_suffix']='counterexample; not existentially safe'
    empty=copy.deepcopy(tiny);empty['rows'][0]['suffixes']['a']=[]
    core.need(one(core.validate_relation(empty),tq)['status']=='NO_ACTION_IN_DECLARED_ROW','empty unavailable')
    q0=copy.deepcopy(tq);q0['require_nonempty']=False
    core.need(one(core.validate_relation(empty),q0)['status']=='MINIMUM_IN_DECLARED_MODEL','explicit safety-only vacuity')
    neg['empty_suffix_scope']='nonempty requirement rejects; explicit safety-only permits vacuous suffix'
    # General multi-way core with no pair incompatibility.
    triple=copy.deepcopy(tiny);triple['actions']=['a','b','c'];triple['rows']=[]
    for i in range(3):
        a={k:[{'ok':j!=i}] for j,k in enumerate(triple['actions'])}
        triple['rows'].append({'id':str(i),'input':{'x':True},'suffixes':a,'evidence':None})
    tq0=copy.deepcopy(tq);tq0['actions']=triple['actions']
    tt=one(core.validate_relation(triple),tq0);core.need(tt['status']=='ADMITTED_OBSERVATIONS_INSUFFICIENT','three-way core missed')
    core.need(len(tt['certificate']['trace'][0]['core'])==3,'pair-only conflict detector')
    neg['nonpair_core']='three-way incompatibility; all admitted observations constant'
    # Branch lower proof nontrivial control: constraints with overlap, packing alone not tight.
    C=[{'a','b'},{'b','c'},{'a','c'}];W={k:1 for k in 'abc'}
    h=core.solve_hitting(C,W);n=core.verify_hitting(C,W,h)
    core.need(h['cost']==2 and 'branch' in h['lower_tree'] and n>1,'branch proof not exercised')
    bad=copy.deepcopy(h);bad['lower_tree']['children'].pop(next(iter(bad['lower_tree']['children'])))
    reject('incomplete_lower_bound_branch',lambda:core.verify_hitting(C,W,bad))
    neg['nontrivial_hitting_branch_control']={'minimum':2,'verified_proof_nodes':n}
    return neg

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--manifest',type=Path,default=HERE/'manifest.json')
    ap.add_argument('--relation',type=Path);ap.add_argument('--query',type=Path)
    ap.add_argument('--verify',type=Path);ap.add_argument('--no-oracle',action='store_true')
    ap.add_argument('--regression-tests',action='store_true',help='run accepted-demo regression and adversarial controls')
    a=ap.parse_args()
    if a.relation or a.query:
        try:
            core.need(a.relation is not None and a.query is not None,'both supplied relation and query required')
            r=core.validate_relation(json.loads(a.relation.read_text()))
            q=json.loads(a.query.read_text());out=one(r,q,not a.no_oracle)
        except core.Unknown as e:out={'status':'UNKNOWN','reason':str(e)}
        except (ValueError,KeyError,TypeError) as e:out={'status':'INVALID_INPUT','reason':str(e)}
    else:
        m=json.loads(a.manifest.read_text());res,rels,queries=run(m,not a.no_oracle)
        out={'manifest_sha256':core.digest(m),'results':res,'relations':{
          k:{'digest':core.digest(v),'meta':v['meta'],'rows':len(v['rows']),'actions':len(v['actions'])} for k,v in rels.items()},
         'scope_limitation':'exact finite declared relation only; absent source/callback/production coverage UNKNOWN; no timing or complete-program claim'}
        if a.regression_tests:
            out['regression_summary']=regressions(m,res,rels,queries)
            out['negative_tests']=negative_tests(m,res,rels,queries)
    if a.verify is not None:
        core.need(core.canonical(out)==core.canonical(json.loads(a.verify.read_text())),'result replay mismatch')
    print(json.dumps(out,ensure_ascii=False,sort_keys=True,indent=2))
if __name__=='__main__':main()
