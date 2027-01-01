"""Frozen narrow Shadow source-to-control projection certificate.
No compiler, no application run, no writes to repos. Prior AST archive is a
trusted source slice witness; this script independently verifies exact byte
provenance, recognizes control predicates, and checks exact finite relation."""
import hashlib, itertools, json, re, subprocess
from pathlib import Path
ROOT=Path.home()/"lab"
SBS=ROOT/"code-formalization"
SH=ROOT/"shadow"
PLAN=SBS/"experiments/retry/shadow/cross/plan.json"
EVID=SBS/"experiments/retry/shadow/cross/evidence.json"
REV='cbc18af56eeef1a584e92fabc4081fe6d8af2423'
CONTROL='apps/desktop/src/edit_persistence_coordinator.cpp'
WORKER='apps/desktop/src/edit_task_runner.cpp'
sha=lambda b:hashlib.sha256(b).hexdigest()
def git(*args):
    return subprocess.check_output(['git','-C',str(SH),*args])
def lines(b,a,z):
    return b''.join(b.splitlines(keepends=True)[a-1:z])
def func(b,signature,end_signature):
    # exact unique signature and next declared method. Both frozen and live.
    start=signature.encode();end=end_signature.encode()
    assert b.count(start)==1 and b.count(end)==1
    i=b.index(start);j=b.index(end,i)
    return b[i:j]
def text(b):return b.decode()
def compact(b):return re.sub(r'\s+','',text(b) if isinstance(b,bytes) else b)
def verified_slice(source,entry):
    got=source[entry['start']:entry['end']]
    assert sha(got)==entry['sha256']
    return got
def require_once(src,needle):
    assert src.count(needle)==1,needle

# Frozen lexical/structural obligation checker. Only one explicit alternative
# predicate (|| or &&) is admitted for the private mutation test. No generic
# C++ correctness or arbitrary changed source accepted. Whole functions are
# pinned separately by byte hash and prior AST slice checks.
def lower_apply(apply,reference):
    src=text(apply)
    ref=text(reference)
    match=re.search(r'^bool EditController::applyAutosavedState\(BackendPhotoEditState state\) \{\n    if \(state\.photo_id != photo_id_ (\|\||&&) state\.source_path != source_path_\) \{(.*?)\n    \}\n',src,re.S)
    assert match
    body=match.group(2)
    assert compact(body)==compact('''
        setStatusMessage(edit_message(QT_TRANSLATE_NOOP(
            "EditController",
            "Catalog returned autosave state for a different photo"
        )));
        return false;
    ''')
    assert re.findall(r'\breturn\s+([^;]+);',src)==['false','changed_after_snapshot']
    require_once(src,'const bool changed_after_snapshot =\n        working_revision_ != persistence_state_.autosaveSnapshotRevision();')
    require_once(src,'durable_working_commit_id_ = state.base_commit_id;')
    require_once(src,'setPhotoVariants(std::move(state.active_variant_id), std::move(state.variants));')
    require_once(src,'setDirty(changed_after_snapshot);')
    require_once(src,'return changed_after_snapshot;')
    # Everything outside the recognized predicate is exact frozen source.
    # Mutation shan't accidentally alter tail, early returns or effects.
    norm=lambda s:s.replace('state.photo_id != photo_id_ || state.source_path != source_path_', 'IDENTITY_GUARD',1).replace('state.photo_id != photo_id_ && state.source_path != source_path_', 'IDENTITY_GUARD',1)
    assert norm(src)==norm(ref)
    return {'mismatch_guard':match.group(1),'reject_return':False,
            'accept_return':'snapshotChanged','early_status':'mismatch',
            'accept_marker':'reaches accepted tail/setPhotoVariants',
            'apply_source_sha256':sha(apply)}
def lower_finish(finish,ref):
    # Source bytes must match complete pinned function; Phase16 AST and
    # independent structural facts below establish exact selected cuts.
    assert finish==ref
    s=text(finish)
    for needle in [
        'if (result.photo_generation != photo_generation_) {',
        'if (!result.error.isEmpty()) {',
        'bool autosave_needs_follow_up = false;',
        'autosave_needs_follow_up = applyAutosavedState(std::move(result.state));',
        'if (autosave_needs_follow_up) {',
        'if (result.kind == EditStateTaskKind::LoadDraft && document_history_enabled_) {',
        'if (document_history_enabled_\n        && (result.kind == EditStateTaskKind::Save\n            || result.kind == EditStateTaskKind::ResetIncompatibleRecipe))',
        'if (result.kind == EditStateTaskKind::Open) {\n        if (!result.document_undo.undo.empty())',
        'if (result.kind == EditStateTaskKind::ResetIncompatibleRecipe) {\n        if (!recipe_recovery_message_.isEmpty())',
        'if (std::optional<QString> pending_name = persistence_state_.takePendingVersionSave()) {',
        'if (std::optional<QString> pending_commit_id =\n                persistence_state_.takePendingVersionLoad()) {',
        'if (!persistence_state_.closePhotoAfterAutosave() && openPendingPhoto()) {',
        'case EditStateTaskKind::Autosave:\n        setStatusMessage(\n            edit_message(QT_TRANSLATE_NOOP("EditController", "Current adjustments saved locally"))\n        );\n        break;',
    ]:require_once(s,needle)
    # The exact return guard after producer call is structurally pinned.
    assert re.search(r'autosave_needs_follow_up = applyAutosavedState\(std::move\(result\.state\)\);\s+if \(autosave_needs_follow_up\) \{.*?scheduleAutosave\(\);\s+\}\s+return;\s+\}',s,re.S)
    assert s.index('if (!result.error.isEmpty())')<s.index('autosave_needs_follow_up = applyAutosavedState')<s.index('case EditStateTaskKind::Autosave:\n        setStatusMessage')
    return {'follow_up_guard':'return_bool','false_arm':'continue_to_saved_under_scope',
            'error_guard':'!result.error.isEmpty()','finish_source_sha256':sha(finish)}
def derive_rows(mapping):
    rows=[]
    for p,t,c in itertools.product((False,True),repeat=3):
        mismatch=(not p or not t) if mapping['mismatch_guard']=='||' else (not p and not t)
        tag='reject' if mismatch else 'accepted_dirty' if c else 'accepted_clean'
        returned=False if mismatch else c
        outcome='followup' if returned else 'saved'
        # Specification is independent of producer branch:
        # reject mismatched identity, even if a mutated producer says accepted.
        desired='reject' if not (p and t) else 'followup' if c else 'saved'
        rows.append({'photoMatches':p,'pathMatches':t,'snapshotChanged':c,
                     'tag':tag,'returned':returned,'accepted':not mismatch,
                     'prefix':['mismatch'] if mismatch else [],
                     'caller':outcome,'required':desired})
    return rows

def oracle_rows():
    # Independent direct conditional source specification, not producer model.
    return [{'p':p,'t':t,'c':c,'allowed':'reject' if not p or not t else 'followup' if c else 'saved'}
            for p,t,c in itertools.product((False,True),repeat=3)]

def cert_for(apply,finish,original_apply,original_finish):
    m=lower_apply(apply,original_apply)|lower_finish(finish,original_finish)
    return {'apply_sha256':sha(apply),'finish_sha256':sha(finish),'mapping':m,'rows':derive_rows(m)}

def check_mapping_certificate(c,apply,finish,original_apply,original_finish):
    assert c['apply_sha256']==sha(apply) and c['finish_sha256']==sha(finish)
    m=lower_apply(apply,original_apply)|lower_finish(finish,original_finish)
    assert c['mapping']==m
    # Case-by-case independent expected relation, no reuse derive_rows.
    got={(r['photoMatches'],r['pathMatches'],r['snapshotChanged']):r for r in c['rows']}
    assert len(got)==len(c['rows'])==8
    assert set(got)=={(p,t,c) for p,t,c in itertools.product((False,True),repeat=3)}
    for x in oracle_rows():
        key=x['p'],x['t'],x['c']; p,t,changed=key;r=got[key]
        bad= (p==False or t==False) if m['mismatch_guard']=='||' else (p==False and t==False)
        assert r['required']==x['allowed']
        if bad:
            assert (r['tag'],r['returned'],r['accepted'],r['prefix'])==('reject',False,False,['mismatch'])
        else:
            assert r['tag']==('accepted_dirty' if changed else 'accepted_clean')
            assert r['returned']==changed and r['accepted'] is True and r['prefix']==[]
        assert r['caller']==('followup' if r['returned'] else 'saved')
    return True

def check_archive(cert,archive):
    # Existing empirical scope: no newer draft, same gen, active, no pending,
    # no subscribers/reentrancy, helper stubs and termination. Backend write
    # count is an external observation, not inferred by this control slice.
    rows={(r['photoMatches'],r['pathMatches'],r['snapshotChanged']):r for r in cert['rows']}
    compared=[];violations=[]
    for observed in archive['rows']:
        r=rows[observed['photoMatches'],observed['pathMatches'],False]
        if not observed['errorEmpty']:
            expected={'accepted':False,'needsFollowUp':False,'dirty':True,'requested':True,'statuses':['returned-error']}
        else:
            expected={'accepted':r['accepted'],'needsFollowUp':r['returned'],'dirty':not r['accepted'],
                      'requested':not r['accepted'],'statuses':r['prefix']+[r['caller']]}
        assert all(observed[k]==v for k,v in expected.items()),observed['id']
        if 'saved' in observed['statuses'] and not observed['accepted']:violations.append(observed['id'])
        compared.append(observed['id'])
    return compared,violations

def reject(f):
    try:f()
    except (AssertionError,KeyError,TypeError,ValueError):return True
    raise AssertionError('forgery accepted')

def main():
    plan=json.loads(PLAN.read_text());evidence=json.loads(EVID.read_text())
    assert plan['revision']==REV and evidence['plan']==plan['seal']
    for artifact in (plan,evidence):
        body={k:v for k,v in artifact.items() if k!='seal'}
        assert sha(json.dumps(body,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode())==artifact['seal']
    # Bind all archived source files at fixed Git revision. No compile or
    # assertion of unchanged current dependencies; only the selected method
    # bodies below receive fixed/HEAD/live equality.
    for record in plan['sources']:
        assert sha(git('show',REV+':'+record['file']))==record['sha256']
        assert git('rev-parse',REV+':'+record['file']).decode().strip()==record['blob']
    for file,digest in plan['program'].items():
        assert sha((SBS/file).read_bytes())==digest
    data={f:git('show',REV+':'+f) for f in (CONTROL,WORKER)}
    head=git('rev-parse','HEAD').decode().strip()
    provenance=[]
    for f,b in data.items():
        source=next(r for r in plan['sources'] if r['file']==f)
        assert sha(b)==source['sha256']
        assert git('rev-parse',REV+':'+f).decode().strip()==source['blob']
        provenance.append({'file':f,'fixed_sha256':sha(b),'head_sha256':sha(git('show','HEAD:'+f)),
                           'live_sha256':sha((SH/f).read_bytes())})
    # All archived cut byte hashes checked before using extraction.
    cuts={k:verified_slice(data[v['file']],v) for k,v in plan['extraction']['slices'].items()}
    control=data[CONTROL]
    apply=func(control,'bool EditController::applyAutosavedState(BackendPhotoEditState state) {','void EditController::setVersionDraft(')
    finish=func(control,'void EditController::finishStateTask() {','bool EditController::openPendingPhoto() {')
    worker=func(data[WORKER],'EditStateTaskResult autosaveState(','EditStateTaskResult loadVersionDraftState(')
    for actual,source_file,signature,end_signature in [
      (apply,CONTROL,'bool EditController::applyAutosavedState(BackendPhotoEditState state) {','void EditController::setVersionDraft('),
      (finish,CONTROL,'void EditController::finishStateTask() {','bool EditController::openPendingPhoto() {'),
      (worker,WORKER,'EditStateTaskResult autosaveState(','EditStateTaskResult loadVersionDraftState(')]:
        assert actual==func(git('show','HEAD:'+source_file),signature,end_signature)==func((SH/source_file).read_bytes(),signature,end_signature)
    assert cuts['apply']==apply.strip() and cuts['worker']==worker.strip()
    # Additional facts: worker exception path copies error.what() to string;
    # no proof of production exception, so use only archived controlled injection.
    assert 'catch (const std::exception& error) {\n        result.error = QString::fromUtf8(error.what());' in text(worker)
    cert=cert_for(apply,finish,apply,finish)
    assert check_mapping_certificate(cert,apply,finish,apply,finish)
    compared,violations=check_archive(cert,evidence)
    assert len(compared)==5 and set(violations)=={'std-empty','wrong-photo','wrong-path'}
    # No-newer scope direct error gate truth table: exact controller prefix
    # iff empty error then actual producer branch; archived inputs are 5/8.
    complete_control=[]
    for e,p,t in itertools.product((False,True),repeat=3):
        if not e:
            got='returned-error';accepted=False;saved=False
        else:
            r=next(r for r in cert['rows'] if r['photoMatches']==p and r['pathMatches']==t and not r['snapshotChanged'])
            got=r['prefix']+[r['caller']];accepted=r['accepted'];saved=r['caller']=='saved'
        complete_control.append({'errorEmpty':e,'photoMatches':p,'pathMatches':t,'accepted':accepted,'status':got,'violation':saved and (not accepted or not(p and t))})
    # Exact projection fibers of producer: a single bool is sufficient for
    # *actual continuation* but insufficient for independently required action.
    fibers={}
    for r in cert['rows']:
        fibers.setdefault(str(r['returned']),set()).add(r['required'])
    assert fibers=={'False':{'reject','saved'},'True':{'followup'}}
    # Candidate tagged output preserves all three desired actions, no claim
    # it has been implemented. Required deterministic 3 distinct actions => >=3 tags.
    tag_fibers={}
    for r in cert['rows']:tag_fibers.setdefault(r['tag'],set()).add(r['required'])
    assert len(tag_fibers)==3 and all(len(v)==1 for v in tag_fibers.values())
    # Private mutated source: switch || to && and independently re-lower.
    mutated=apply.replace(b'state.photo_id != photo_id_ || state.source_path != source_path_',b'state.photo_id != photo_id_ && state.source_path != source_path_',1)
    assert mutated!=apply
    new=cert_for(mutated,finish,apply,finish);assert check_mapping_certificate(new,mutated,finish,apply,finish)
    stale=json.loads(json.dumps(cert));stale['apply_sha256']=sha(mutated)
    assert reject(lambda:check_mapping_certificate(stale,mutated,finish,apply,finish))
    forged=json.loads(json.dumps(cert));forged['rows'][0]['accepted']=True
    assert reject(lambda:check_mapping_certificate(forged,apply,finish,apply,finish))
    missing=json.loads(json.dumps(cert));missing['rows'].pop()
    assert reject(lambda:check_mapping_certificate(missing,apply,finish,apply,finish))
    # Recomputed mutated mapping accepts one mismatched identity; independent
    # source contract remains unchanged and exposes this additional error.
    newly_accepted=[r for r in new['rows'] if r['accepted'] and not(r['photoMatches'] and r['pathMatches'])]
    assert len(newly_accepted)==4
    return {'revision':REV,'head':head,'provenance':provenance,
        'exact_target_methods_fixed_head_live':{'apply':sha(apply),'finish':sha(finish),'worker':sha(worker)},
        'archived_slice_hashes_checked':len(cuts),'archived_source_files_checked':len(plan['sources']),'archived_program_files_checked':len(plan['program']),'archive_seals_verified':True,'archive_plan_sha256':sha(PLAN.read_bytes()),'archive_evidence_sha256':sha(EVID.read_bytes()),
        'scope':'exact frozen control slice, same generation, autosave, no newer draft for 5 archived rows, stable identity/revision, no pending actions/subscribers/reentry, relevant helpers terminate as specified; stop at status call; accepted path marker not durable proof',
        'conditional_producer_rows':cert['rows'],'conditional_no_newer_controller_rows':complete_control,
        'archived_native_fixture_matches':compared,'archived_violations':violations,
        'projection_fibers':{k:sorted(v) for k,v in fibers.items()},'minimum_return_tags_for_required_actions':3,
        'candidate_tag_fibers':{k:sorted(v) for k,v in tag_fibers.items()},
        'mutation':{'private':'replace || with &&','sha256':sha(mutated),'newly_accepted_wrong_identity_rows':newly_accepted},
        'rejected_forged_certificates':3,'native_rebuild':False,'production_reachability_proved':False,
        'source_mapping_certificate':cert}
if __name__=='__main__':print(json.dumps(main(),ensure_ascii=False,indent=2))
