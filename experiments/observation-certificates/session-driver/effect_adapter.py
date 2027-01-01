"""Historical Storybook effect certificate adapter; no new runtime/AST claims."""
import hashlib,json,runpy,copy
from pathlib import Path
BASE=Path.home()/'lab/code-formalization/experiments/observation-certificates/storybook-effect-contract'
H={'check.py':'f9a7b4ba6304323a289ba23b309d28ba7b3718641719bad57da514a89ce28972','manifest.json':'6e88e5c6bf3847f68ea269a6289832735fab6d0091a2ce04d3f04599877d2cec','results.json':'c40d71575e8a272c0c7a39054c3e4ff16acba272a8f30c8620cb0ccf7d0213bf'}
sha=lambda b:hashlib.sha256(b).hexdigest()
dig=lambda v:sha(json.dumps(v,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode())
def need(x,msg):
    if not x:raise ValueError(msg)
def fixed(f):
    raw=(BASE/f).read_bytes();need(sha(raw)==H[f],'Storybook sealed artifact changed: '+f);return raw
def source(id):
    fixed('check.py');m=json.loads(fixed('manifest.json'));old=json.loads(fixed('results.json'))
    ck=runpy.run_path(str(BASE/'check.py'),run_name='sealed_effect')
    need(m['schema']=='storybook-first-attempt-effect-certificate-v1','schema')
    ck['keys'](m,'schema','source_revision','source_pins','fixture_archive_sha256','fixture_harness_sha256','scope','revision_domain','premises','queries','candidate')
    need(m['premises']==ck['PREMISES'] and m['scope']==ck['SCOPE'] and m['revision_domain']==ck['DOMAIN'],'premise semantics/scope mismatch')
    status,d=ck['verify_sources'](m)
    need(all(status[f]['sha256']==s['sha256'] for f,s in m['source_pins'].items()),'source binding mismatch')
    drift=sorted(f for f,s in status.items() if not s['live_same'])
    if id=='storybook-effect-live':need(not drift,'live source drift against historical six-file closure: '+', '.join(drift))
    rows,sw=ck['check_fixture'](d)
    need(len(rows)==old['fixture_rows'],'fixture matrix changed')
    # The historical source identity deliberately excludes current live status.
    # The live facet has its own identity and must pass all six live checks.
    ident={'source_id':id,'language':'TypeScript/Rust','source_sha256':dig(m['source_pins']),'ir_sha256':dig(m['candidate']),
           'accepted_source_artifact_sha256':H['manifest.json'],'source_detail':m['source_revision']+':reviewed first-attempt source closure',
           'source_evidence':'frozen reviewed six-file source anchors and controlled TS fixture; native owner/attempt/commit receipts absent',
           'domain_sha256':dig({'domain':m['revision_domain'],'scope':m['scope'],'premises':m['premises']}),
           'revision':m['source_revision'],'source_facet':'historical-fixed' if id.endswith('fixed') else 'live-exact-match',
           'source_pins':m['source_pins'],'fixture_archive_sha256':m['fixture_archive_sha256'],'fixture_harness_sha256':m['fixture_harness_sha256'],
           'effect_checker_sha256':H['check.py'],'accepted_review_result_sha256':H['results.json']}
    return {'ir':m['candidate'],'family':'storybook-first-attempt-effects','source_id':id,'identity':ident,'full_points':None,'manifest':m,'checker':ck,'rows':rows,'sw':sw,
            'live_drift_files':drift,'live_matches':len(status)-len(drift)}
def requirement(r):
    need(isinstance(r,dict) and set(r)=={'scope','cut','claim','premises'},'unsupported effect requirement field(s)')
    need(r['scope'] in ('assumed_native_environment','native_production','controlled_ts_fixture'),'unknown effect environment')
    need(r['cut'] in ('first_attempt','actual_terminal_error','full_operation_terminal'),'unsupported observation cut')
    need(isinstance(r['claim'],str) and isinstance(r['premises'],list) and all(isinstance(x,str) for x in r['premises']),'invalid typed effect requirement')
    need(len(r['premises'])==len(set(r['premises'])) and set(r['premises'])<={'P1','P2','P3','P4','P5'},'invalid premise set')
    if r['scope']=='assumed_native_environment':
        need(r['cut']=='first_attempt' and r['claim']=='no_success_mid_winner' and set(r['premises'])=={'P1','P2','P3','P4','P5'},'incomplete or inapplicable conditional premises')
    else:need(not r['premises'],'conditional premises not admitted for production/fixture scope')
    return r
def query(r):return {'id':'driver-effect-query',**r}
def proof(m,r):
    ck=m['checker'];cand=m['ir'];weights=ck['verify_candidate'](cand)
    v=ck['verdict'](query(r),weights,m['rows'],m['sw'])
    if v['verdict']=='UNKNOWN':return {'verdict':'UNKNOWN','reason':v['reason'],'effect_result':v}
    return {'verdict':v['verdict'],'source_identity_sha256':dig(m['identity']),'requirement_sha256':dig(r),'scope':r['scope'],'cut':r['cut'],
            'candidate':copy.deepcopy(cand) if v['verdict']=='PROVED_CONDITIONAL' else None,'effect_result':v,
            'counterexample':v.get('witness_projection')}
def verify(m,r,c,b):
    need(set(c)=={'verdict','source_identity_sha256','requirement_sha256','scope','cut','candidate','effect_result','counterexample'},'effect certificate shape')
    need(c['source_identity_sha256']==dig(m['identity']) and c['requirement_sha256']==dig(r) and c['scope']==r['scope'] and c['cut']==r['cut'],'stale effect source/requirement/scope/cut')
    ck=m['checker']
    if c['verdict']=='PROVED_CONDITIONAL':
        need(c['candidate'] is not None,'missing occurrence proof')
        w=ck['verify_candidate'](c['candidate'])
        n=sum(len(x['negative_cycle']) for x in c['candidate']['branch_certificates'])
        need(n<=b,'effect certificate edge budget exceeded')
        coverage={'full_points':None,'relative_order_branches':len(w),'negative_cycle_edges':n,'coverage_kind':'necessary upper exclusion for declared conditional environment'}
    elif c['verdict']=='REFUTED_FIXTURE':
        need(c['candidate'] is None,'fixture witness cannot supply symbolic native proof')
        w={}
        need(b>=1,'fixture witness budget exceeded')
        coverage={'full_points':None,'observed_witnesses':1,'archived_fixture_matrix_rows':len(m['rows']),'coverage_kind':'same controlled fixture lower witness; not production'}
    else:raise ValueError('unsupported effect verdict')
    v=ck['verdict'](query(r),w,m['rows'],m['sw'])
    need(v==c['effect_result'] and v['verdict']==c['verdict'] and v.get('witness_projection')==c['counterexample'],'effect conclusion/witness mismatch')
    return coverage
