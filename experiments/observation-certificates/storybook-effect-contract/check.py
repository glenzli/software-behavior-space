#!/usr/bin/env python3
"""Independent narrowly scoped Storybook causal certificate checker.
No production reachability, app build, network, AST arbitrary lowering, or generic driver.
"""
import copy,hashlib,json,os,pathlib,subprocess,sys

HERE=pathlib.Path(__file__).resolve().parent
HOME=pathlib.Path.home()
REPO=HOME/'lab/storybook-co-editor'
ARCH=HOME/'lab/code-formalization/experiments/observation-certificates/storybook-causal'
REV='9e3353d39418f1577248dfe74d986099ebd4e16f'
EV_SHA='63a061563e7af7ba73a1211d55dc977e4121bea4e666505c0473e946944e6d68'
AUD_SHA='b0f7e2890abda2081a9762200bd9c51d7c73b648317ca2347d249c23e4c5719c'
SCOPE='first write attempt from captured expected e<submitted s, canonical ms, active owner/no reentry for acceptance theorem; separate switch-workspace path; no full loop success claim'
DOMAIN='integer canonical UTC milliseconds, valid and strictly advancing native next_revision within representable range'
PREMISES={
 'P1':'valid canonical integer-ms revisions, no overflow in strict next_revision',
 'P2':'same native workspace and resource generation, operation_lock total order of all relevant commits, no reset/regression, including commits outside compared paths',
 'P3':'winner event actually comes from strictly advancing native external commit; event occurrence carries identity of that exact commit, emit and delivery; not captured solely from payload fields',
 'P4':'frontend acknowledged success of the same attempt binds its actual native successful commit, expected e and submitted s; not generic success of another attempt',
 'P5':'first-attempt normal recovery, same active owner, immutable captured refs, publishing slot isolated, revision-preserving migration, no callback throw/reentry (only needed for acceptance/return behavior)',
}
def need(x,msg):
    if not x: raise ValueError(msg)
def sha(b): return hashlib.sha256(b).hexdigest()
def jsha(v): return sha(json.dumps(v,sort_keys=True,separators=(',',':')).encode())
def keys(obj,*expected): need(set(obj)==set(expected),'unexpected or missing fields')
def git_show(file):
    return subprocess.check_output(['git','--no-replace-objects','-C',str(REPO),'show',REV+':'+file],
        env={**os.environ,'GIT_NO_LAZY_FETCH':'1','GIT_OPTIONAL_LOCKS':'0','GIT_TERMINAL_PROMPT':'0'})

# Explicit reviewed extraction, not proof of arbitrary source-language semantics.
ANCHORS={
'app/src/project/nativeSync.ts':[
 'if (update.workspace_id !== project.workspaceId) return null;',
 'if (project.publishing) {',
 'project.deferredNativeUpdate = update;',
 'if (incoming.last_modified === project.nativeState.last_modified',
 'const state = project.state;\n        const expected = project.nativeState;',
 'project.publishing = state;',
 "await invoke('update_project_state'",
 'verifyWorkspace();\n            written = true;',
 'if (project.nativeState === expected)',
 'project.publishing = undefined;',
 'project.deferredNativeUpdate = undefined;',
 'if (deferred && isActive()) receiveNativeUpdate(deferred);',
 'if (project.nativeState === state) return state;',
 "if (!isActive()) throw new Error('PROJECT_WORKSPACE_CHANGED');"],
'app/src/ProjectContext.tsx':[
 'if (active.current !== project) return;',
 'const result = reconcileNativeSnapshot(project, update);',
 'if (!result) return;',
 'active.current === project,',
 'event.payload.workspace_id !== project.workspaceId'],
'app/src/project/externalUpdates.ts':['workspace_id: string;','state: ProjectState;','base_last_modified?: string;',"source: 'mcp' | string;"],
'app/src-tauri/src/project_operations.rs':[
 'if expected_last_modified.is_some_and(|expected| expected != current.state.last_modified)',
 '.is_some_and(|(incoming, stored)| incoming < stored)',
 'previous.checked_add_signed(chrono::Duration::milliseconds(1))',
 '.to_rfc3339_opts(SecondsFormat::Millis, true)',
 'require_project_revision(&snapshot.state, expected_last_modified)?;',
 'snapshot.state.last_modified = next_revision(expected_last_modified);',
 'emit_external_project_update(app, &snapshot, expected_last_modified, source)?;',
 'workspace_id: snapshot.workspace_id.clone(),',
 'base_last_modified: expected_last_modified.to_string(),',
 'state: snapshot.state.clone(),','source: source.to_string(),'],
'app/src-tauri/src/project_manager.rs':['tauri::async_runtime::spawn_blocking(move || {','project_operations::save_frontend_state('],
'app/src-tauri/src/project_storage.rs':[
 'let mut projected = state.clone();','projected.synchronize_composition_sources();',
 'std::fs::write(&temporary, content).and_then(|()| std::fs::rename(&temporary, state_file))',
 'history.rollback(id);']
}
def verify_sources(m):
    need(m['source_revision']==REV,'frozen revision mismatch')
    need(set(m['source_pins'])==set(ANCHORS),'source closure mismatch')
    status={}
    for f,p in m['source_pins'].items():
        keys(p,'sha256','spans')
        src=git_show(f); need(sha(src)==p['sha256'],'source hash mismatch: '+f)
        lines=src.splitlines(keepends=True)
        for sp in p['spans']:
            a,b=sp['lines'];need(1<=a<=b<=len(lines),'invalid source span')
            need(sha(b''.join(lines[a-1:b]))==sp['sha256'],'source span hash mismatch')
        txt=src.decode()
        for anchor in ANCHORS[f]:need(anchor in txt,'missing reviewed anchor')
        status[f]={'sha256':sha(src),'live_same':sha((REPO/f).read_bytes())==sha(src),'anchors':len(ANCHORS[f])}
    ev=(ARCH/'evidence.json').read_bytes(); audit=(ARCH/'audit_native_sync.mjs').read_bytes()
    need(sha(ev)==EV_SHA==m['fixture_archive_sha256'],'fixture archive pin mismatch')
    need(sha(audit)==AUD_SHA==m['fixture_harness_sha256'],'fixture harness pin mismatch')
    d=json.loads(ev);need(d['revision']==REV,'fixture revision mismatch')
    for f,p in m['source_pins'].items():
        if f in d['bindings']:need(d['bindings'][f]['sha256']==p['sha256'],'fixture/source mismatch')
    harness=audit.decode()
    for x in ["if(deferred)assert.equal(api.reconcileNativeSnapshot(p,deferred),null);",
              "if(opts.switchAway)stillActive=false;","resume();",
              "assert.equal(p.publishing,undefined);assert.equal(p.deferredNativeUpdate,undefined);",
              "Promise.reject(new Error('STOP_AFTER_FIRST_ATTEMPT'))",
              "const base={last_modified:clock(0),project_name:'Book',canvas_width:640};",
              "const submitted={...base,canvas_width:700,last_modified:clock(2)};",
              "['mid',update(1,'mid')]",
              "p.publishing,submitted",
              "workspaceId:'W'",
              "received.push({token:e.token,accepted:!!r})"]:
        need(x in harness,'fixture projection anchor mismatch')
    return status,d

def order_closure(nodes,edges):
    names=set(nodes);r={tuple(e) for e in edges}
    need(all(a in names and b in names and a!=b for a,b in r),'bad chronology nodes')
    # tiny graph transitive closure; not enumerate linear orders.
    for k in names:
        r|={(a,b) for a in names for b in names if (a,k) in r and (k,b) in r}
    need(not any((x,x) in r for x in names),'cyclic chronology')
    return r

def cert_negative_cycle(allowed,cycle):
    need(len(cycle)>=1,'empty negative cycle')
    need(all(tuple(edge) in allowed for edge in cycle),'non-derived inequality')
    need(all(cycle[i][1]==cycle[(i+1)%len(cycle)][0] for i in range(len(cycle))),'open cycle')
    w=sum(c for _,_,c in cycle);need(w<0,'not a negative cycle')
    return w

def verify_candidate(c):
    keys(c,'owner','attempt','cas_effect','external_effect','delivery','nodes','happens_before','bad_edges','branch_certificates','provenance')
    need(c['provenance']=='symbolic only; does not purport to record observed genuine native ids','unearned observed identity')
    owner=c['owner'];need(len(owner)==2 and all(isinstance(x,str) and x for x in owner),'missing workspace/generation')
    A,K,D,J=(c[x] for x in ('attempt','cas_effect','external_effect','delivery'))
    need(all(isinstance(x,str) and x for x in (A,K,D,J)) and K!=D,'distinct effect identities required')
    n={x['id']:x for x in c['nodes']};need(len(n)==len(c['nodes']),'duplicate occurrence ID')
    # Exact typed relation for this one proof. Missing binding is not evidence.
    expected=[
     ('begin','frontend','publishing_begin',{'attempt':A}),
     ('req','frontend','invoke_request',{'attempt':A}),
     ('cas','native','cas_commit',{'attempt':A,'effect':K,'before':'e','after':'s'}),
     ('external','native','strict_external_commit',{'effect':D,'after':'d'}),
     ('emit','native','emit',{'effect':D}),
     ('deliver','frontend','defer_delivery',{'effect':D,'delivery':J,'revision':'d'}),
     ('ack','frontend','written_success',{'attempt':A,'effect':K}),
     ('clear','frontend','finally_clear',{'attempt':A})]
    need(set(n)=={i for i,*_ in expected},'unrecognized occurrence kind')
    for i,actor,kind,kw in expected:
        need(n[i]==dict(id=i,actor=actor,kind=kind,owner=owner,**kw),'owner/effect/attempt/role mismatch: '+i)
    r=order_closure(n,c['happens_before'])
    required={('begin','req'),('req','cas'),('cas','ack'),('external','emit'),
              ('emit','deliver'),('begin','deliver'),('deliver','clear'),('ack','clear')}
    # No extra ordering may be silently introduced to make this query vacuous.
    need(r==order_closure(n,required),'chronology incomplete or narrowed beyond declared scope')
    need(c['bad_edges']==[['d','e',-1],['s','d',0]],'wrong bad predicate')
    branches={('external','cas'):[('e','d',0)],('cas','external'):[('d','s',-1)]}
    seen=set(); weights={}
    for b in c['branch_certificates']:
        keys(b,'order','derived_edges','negative_cycle')
        order=tuple(b['order'])
        need(order in branches and order not in seen,'non-exhaustive or invalid order branch')
        seen.add(order)
        # P2 makes this a total order between distinct writes; P3,P4 bind shared d/e/s.
        order_closure(n,[*c['happens_before'],order])
        need([tuple(x) for x in b['derived_edges']]==branches[order],'unjustified branch relation')
        allowed=set(map(tuple,c['bad_edges']))|set(branches[order])|{('s','e',-1)} # e<s premise
        weights['<'.join(order)]=cert_negative_cycle(allowed,b['negative_cycle'])
    need(seen==set(branches),'missing relative-order branch')
    return weights

def check_fixture(d):
    rows={(r['outcome'],r['band']):r for r in d['actual_first_attempt_cases']}
    rank={'absent':None,'older':-1,'at_e':0,'mid':1,'at_s':2,'above':3}
    need(len(rows)==len(d['actual_first_attempt_cases'])==12,'fixture matrix cardinality')
    need(set(rows)=={(o,b) for o in ('success','conflict') for b in rank},'fixture matrix incomplete')
    for (o,b),r in rows.items():
        t=rank[b]; a=t is not None and t>(2 if o=='success' else 0)
        need(r['deferred']==(None if t is None else b),'winner identity differs')
        need(r['received']==([] if t is None else [{'token':b,'accepted':a}]),'receive identity/value mismatch')
        need(r['calls'][0]['cmd']=='update_project_state','missing requested effect')
        need(r['exit']==('return_submitted' if o=='success' and not a else 'STOP_AFTER_FIRST_ATTEMPT'),'branch boundary mismatch')
    sw=d['switched_after_mock_transport_resolve']
    need(sw['outcome']=='success' and sw['deferred']=='late' and sw['received']==[] and
         sw['exit']=='PROJECT_WORKSPACE_CHANGED' and [x['cmd'] for x in sw['calls']]==['update_project_state'],'switch witness mismatch')
    need(d['alias_same_numeric_time_accepted'] is True,'canonical negative test missing')
    need(d['invalid_date_nonassociative']=={'left':'low','right':'high'},'NaN negative test missing')
    eq=d['conditional_native_equal_timestamp_guards']
    need(eq['first'] and eq['second'] and eq['actual_rust_executed'] is False,'equal timestamp guard model missing/overclaimed')
    need(len({x['rev'] for x in eq['states']})==1 and len({x['name'] for x in eq['states']})==3,'revision identity counterexample malformed')
    return rows,sw

# Replay finite sanity of exclusion over many small e<s; this is not the proof.
def sanity():
    n=0
    for e in range(-3,4):
        for s in range(e+1,5):
            for d in range(-5,7):
                for order in ('before','after'):
                    n+=1
                    may=(d<=e if order=='before' else d>s)
                    need(not(may and e<d<=s),'algebraic exclusion regression')
    return n

def verdict(q,weights,rows,sw):
    keys(q,'id','scope','cut','claim','premises')
    case=(q['scope'],q['cut'],q['claim'])
    if case==('assumed_native_environment','first_attempt','no_success_mid_winner'):
        need(set(q['premises'])=={'P1','P2','P3','P4','P5'} and len(q['premises'])==5,'premises incomplete')
        return {'verdict':'PROVED_CONDITIONAL','polarity':'upper_excluded','scope':q['scope'],'cycle_weights':weights,'assumptions':q['premises']}
    need(not q['premises'],'unrecognized conditional scope')
    if case==('native_production','first_attempt','no_success_mid_winner'):
        return {'verdict':'UNKNOWN','missing':['P1','P2','P3','P4','P5'],'scope':q['scope'],
                'reason':'local source anchors do not establish universal environment/instrumentation; no same-scope lower witness'}
    if case==('controlled_ts_fixture','first_attempt','no_success_mid_winner'):
        row=rows['success','mid']
        need(row['baseIsSubmitted'] and row['exit']=='return_submitted','successful fixture evidence incomplete')
        lower={'owner':['W','fixture-active-object'],'attempt':'fixture-success-mid-attempt',
               'delivery':'mid','expected_rank':0,'submitted_rank':2,'deferred_rank':1,
               'transport_result':'mock_resolved','written_branch':'success','recovery_accepted':False,
               'cut':'first_attempt','exit':'return_submitted','native_effect_identity':None,
               'identity_scope':'one controlled invocation, event token observed, no native receipt'}
        return {'verdict':'REFUTED_FIXTURE','polarity':'observed_lower','scope':q['scope'],
                'evidence_selector':'actual_first_attempt_cases[outcome=success,band=mid]',
                'evidence_sha256':jsha(row),'observed':row,'witness_projection':lower,'native_effect_identity':None}
    if case==('controlled_ts_fixture','actual_terminal_error','workspace_error_implies_no_request'):
        prefix=[
         {'node':'begin','kind':'publishing_begin','actor':'frontend','evidence':'asserted harness'},
         {'node':'req','kind':'invoke_request','actor':'frontend','evidence':'recorded call'},
         {'node':'late','kind':'deferral_input','actor':'frontend','delivery':'late','native_effect':None,'evidence':'asserted harness'},
         {'node':'switch','kind':'isActive_false','actor':'controlled_environment','evidence':'controlled'},
         {'node':'response','kind':'mock_transport_resolve','actor':'mock_transport','native_effect':None,'evidence':'controlled'},
         {'node':'clear','kind':'finally_clear','actor':'frontend','evidence':'asserted harness'},
         {'node':'error','kind':'terminal_error','actor':'frontend','reason':'PROJECT_WORKSPACE_CHANGED','evidence':'recorded exit'}]
        lower={'owner':['W','fixture-old-active-object'],'attempt':'fixture-switched-attempt',
               'occurrence_nodes':prefix,'happens_before':[[x['node'],y['node']] for x,y in zip(prefix,prefix[1:])],
               'native_effect_identity':None,'cut':'actual_terminal_error',
               'identity_scope':'one controlled invocation; no native receipt'}
        return {'verdict':'REFUTED_FIXTURE','polarity':'observed_lower','scope':q['scope'],
                'evidence_selector':'switched_after_mock_transport_resolve',
                'evidence_sha256':jsha(sw),'observed':sw,'witness_projection':lower,'durable_effect':'UNKNOWN',
                'prefix':['publishing_begin (asserted)','update_project_state invoke (recorded)','fixture late delivery (asserted)',
                          'isActive becomes false (controlled)','mock resolves (controlled)','finally clear (asserted)','PROJECT_WORKSPACE_CHANGED (recorded)']}
    if case==('native_production','actual_terminal_error','workspace_error_implies_no_durable_commit'):
        return {'verdict':'UNKNOWN','scope':q['scope'],'reason':'open upper permits native commit followed by workspace change, but no genuine shared-effect receipt or production trace',
                'candidate_upper_order':['request','native_commit?','response','verify_active_error','finally_clear','error'],
                'observed_fixture_is_not_native_lower':True}
    if case==('controlled_ts_fixture','full_operation_terminal','sentinel_means_product_failure'):
        return {'verdict':'UNKNOWN','scope':q['scope'],'reason':'harness STOP_AFTER_FIRST_ATTEMPT is intervention at next call, not nativeSync full-operation terminal semantics'}
    return {'verdict':'UNKNOWN','scope':q['scope'],'reason':'unsupported requirement or observation cut'}

def negative_controls(c):
    cases={}
    def reject(name,mut):
        f=copy.deepcopy(c);mut(f)
        try:verify_candidate(f)
        except ValueError as e:cases[name]=str(e)
        else:raise AssertionError('accepted invalid '+name)
    reject('different_generation',lambda f:f['nodes'][5].update(owner=['W','generation-2']))
    reject('replace_native_event_identity',lambda f:f['nodes'][5].update(effect='D2'))
    reject('alias_effect_ids',lambda f:f.update(external_effect=f['cas_effect']))
    reject('claim_symbolic_identity_observed',lambda f:f.update(provenance='observed'))
    reject('wrong_ack_attempt',lambda f:f['nodes'][6].update(attempt='B'))
    reject('collapse_order_to_one_case',lambda f:f['branch_certificates'].pop())
    reject('unjustified_extra_order',lambda f:f['happens_before'].append(['external','cas']))
    reject('missing_emit_delivery_order',lambda f:f['happens_before'].remove(['emit','deliver']))
    reject('forged_cycle',lambda f:f['branch_certificates'][0]['negative_cycle'].__setitem__(0,['d','e',-2]))
    reject('incorrect_mid_endpoint',lambda f:f['bad_edges'].__setitem__(1,['s','d',-1]))
    return cases

def main():
    m=json.loads((HERE/'manifest.json').read_text())
    need(m['schema']=='storybook-first-attempt-effect-certificate-v1','schema mismatch')
    keys(m,'schema','source_revision','source_pins','fixture_archive_sha256','fixture_harness_sha256',
         'scope','revision_domain','premises','queries','candidate')
    need(m['premises']==PREMISES and m['scope']==SCOPE and m['revision_domain']==DOMAIN,'premise semantics/scope mismatch')
    status,d=verify_sources(m);weights=verify_candidate(m['candidate']);rows,sw=check_fixture(d)
    need(len({q['id'] for q in m['queries']})==len(m['queries']),'duplicate query ID')
    result={q['id']:verdict(q,weights,rows,sw) for q in m['queries']}
    # Attempt to promote fixture evidence or a partial cut to a stronger scope fails.
    q=copy.deepcopy(m['queries'][2]);q['scope']='native_production'
    need(verdict(q,weights,rows,sw)['verdict']=='UNKNOWN','fixture promoted to production')
    q=copy.deepcopy(m['queries'][2]);q['cut']='full_operation_terminal'
    need(verdict(q,weights,rows,sw)['verdict']=='UNKNOWN','prefix promoted to terminal')
    q=copy.deepcopy(m['queries'][0]);q['premises'].remove('P3')
    try:verdict(q,weights,rows,sw)
    except ValueError:pass
    else:raise AssertionError('unproved witness identity premise accepted')
    print(json.dumps({
      'manifest_sha256':sha((HERE/'manifest.json').read_bytes()),
      'source_binding':status,'fixture_rows':len(rows),'verdicts':result,'negative_cycle_weights':weights,
      'negative_controls':negative_controls(m['candidate']),
      'promotion_controls':{'fixture_to_production':'UNKNOWN','prefix_to_terminal':'UNKNOWN','missing_identity_premise':'REJECT'},
      'assumption_probe_results':{
        'source_pins_and_recognized_anchors':'PASS frozen reviewed extraction, not semantic proof of all program owners',
        'P1':'LOCAL CONDITIONAL: strict native next_revision given valid in-range canonical previous; global canonical unproved, actual mock alias and NaN disprove broader reduction',
        'P2':'LOCAL CONDITIONAL: lock guards selected paths, all writers/no reset unproved',
        'P3':'MISSING production identity; wire payload has no commit/generation token',
        'P4':'LOCAL CONDITIONAL: selected Rust return chain + frontend await/verify; same attempt/commit not observed natively',
        'P5':'CONTROLLED fixture only for mocks; all live merge/dispatch/reentry paths unproved',
        'unique_effect_from_revision':'REFUTED conditional equal-revision guard model, no actual Rust execution',
      },
      'small_integer_order_sanity_cases':sanity(),
      'limits':'Conditionally proved upper exclusion and same-fixture lower witnesses only; no native trace, no production proof, no runtime claim, no arbitrary AST proof.'
     },sort_keys=True,indent=2))
if __name__=='__main__':main()
