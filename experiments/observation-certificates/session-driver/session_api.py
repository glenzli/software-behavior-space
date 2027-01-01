"""Explicit process-local qualification -> receipt -> query protocol over legacy registry."""
import hashlib,json,runpy,copy,tempfile,subprocess
from pathlib import Path
W=Path(__file__).resolve().parent
FRAME=Path.home()/'lab/code-formalization/experiments/observation-certificates/rust-frame-proof/check.py'
FRAME_SHA='744a6bbc7cb830441e07185ce9a06fdd529e7d19cffec6182859b4ef0dbb2861'
sha=lambda b:hashlib.sha256(b).hexdigest()
dig=lambda v:sha(json.dumps(v,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode())
class Refused(ValueError):pass
def need(x,m):
    if not x:raise Refused(m)
def load_frame():
    need(sha(FRAME.read_bytes())==FRAME_SHA,'frame checker artifact changed')
    f=runpy.run_path(str(FRAME),run_name='accepted_frame_session')
    # Relocate temporary compiler artifacts only. All pinned reads still point
    # to accepted archives; no temporary files/directories in shared repo.
    f['compiler_cold_qualify'].__globals__['W']=W
    a=f['A'];a['source'].__globals__['W']=W
    return f
ERRORS=(AssertionError,ValueError,KeyError,TypeError,IndexError,OSError,subprocess.SubprocessError)
class API:
    def __init__(self,registry,legacy):
        self.registry=registry;self.legacy=legacy;self.frame=load_frame();self.handles={};self.issued=set()
    def descriptor(self,name,s):
        return {'schema':'rust-owned-frame-receipt/1','handle':name,'source_identity':s.m['identity'],
                'source_identity_sha256':s.source_seal,'source_certificate_sha256':dig(s.sc),'qualification':s.qual,
                'tool_seal_sha256':s.seal_digest,'frame_checker_sha256':FRAME_SHA,
                'session_adapter_sha256':sha(Path(__file__).read_bytes()),
                'policy':'process-local qualified frame, default tool metadata lease or strict rehash; no persisted reuse'}
    def qualify(self,handle,source):
        need(isinstance(handle,str) and handle and len(handle)<=64 and handle not in self.issued,'receipt handle duplicate or invalid')
        self.issued.add(handle)
        need(source in ('rust-shadow-fixed','rust-shadow-live','rust-shadow-reorder','rust-shadow-drop-enabled','rust-shadow-unsupported'),'not a registered Rust session source')
        try:
            s=self.frame['Session'](source);d=self.descriptor(handle,s);token=dig(d)
            self.handles[handle]={'session':s,'descriptor':copy.deepcopy(d),'receipt':token,'retired':False}
            return {'status':'QUALIFIED','handle':handle,'receipt':token,'descriptor':d}
        except ERRORS as e:return {'status':'UNKNOWN','handle':handle,'source':source,'reason':str(e),'receipt':None}
    def receipt(self,handle):
        need(handle in self.handles,'no active qualified receipt')
        return self.handles[handle]['receipt']
    def _active(self,handle,receipt,strict):
        need(handle in self.handles,'no active qualified receipt')
        h=self.handles[handle];need(not h['retired'],'receipt retired; qualify a new handle')
        need(h['receipt']==receipt,'wrong receipt token for handle')
        try:
            s=h['session'];need(h['descriptor']==self.descriptor(handle,s) and dig(h['descriptor'])==receipt,'qualified receipt contents changed')
            s.check_pins(strict);self.frame['check_source'](s.m,s.sc)
        except ERRORS as e:
            h['retired']=True;raise Refused('receipt invalidated: '+str(e)) from e
        return h
    def query(self,handle,receipt,req,mode,budget,strict=False,id='query'):
        record={'query_id':id,'handle':handle,'receipt':receipt,'mode':mode,'strict_tool_rehash':strict,'verdict':'UNKNOWN'}
        try:
            need(mode in ('frame','strict-full'),'unsupported policy mode')
            need(type(strict)is bool,'strict tool switch must be bool')
            need(isinstance(budget,dict) and set(budget)=={'representatives','finite_points'} and all(type(x)is int and 1<=x<=4096 for x in budget.values()),'invalid budget')
            h=self._active(handle,receipt,strict);s=h['session'];m=s.m
            # Explicit compiler stage; no requirement field ignored.
            if req=='recipe-presence':r=m['standard_requirement']
            else:need(isinstance(req,dict),'unregistered requirement');r=req
            qc=self.frame['compile_constraint'](r);record['requirement_sha256']=dig(r);record['constraint_certificate']=qc
            need(budget['representatives']>=16,'frame representative budget exceeded')
            if mode=='frame':
                # Pins checked once above; only symbolic producer and independent
                # support verifier now run. No full comparator or compiler invocation.
                c=self.frame['produce'](m,s.sc,r);v=self.frame['verify'](m,s.sc,r,c)
                record|={'selected_method':'rust-owned-frame-checked-session','source_identity_sha256':s.source_seal,
                         'verdict':v['verdict'],'coverage':v,'certificate':c,'certificate_sha256':dig(c),
                         'independent_checker':'passed','source_qualification_reused':True,'full_ir_validation_points':0,
                         'counterexample':c['counterexample']}
            else:
                need(budget['finite_points']>=4096,'strict full validation budget exceeded')
                # Explicit conservative baseline, not automatic fallback. Fresh
                # source goes through exactly the existing registered driver.
                q={'id':id,'source':m['source_id'],'inline_requirement':r,'solver':'rust-owned-frame','budget':budget}
                x=self.legacy(self.registry,q)
                need(x['verdict'] in ('PROVED','REFUTED'),'strict full mode unavailable: '+str(x.get('reason','unknown')))
                need(dig(x['descriptor']['source'])==s.source_seal,'fresh full source identity differs from qualified source')
                cov=x['coverage']
                record|={'selected_method':'rust-owned-frame-strict-full','source_identity_sha256':s.source_seal,
                         'verdict':x['verdict'],'coverage':cov,'full_ir_validation_points':cov['direct_ir_validation_points'],
                         'certificate':x['certificate'],'certificate_sha256':x['certificate_sha256'],'independent_checker':'passed',
                         'source_qualification_reused':False,'counterexample':x['counterexample']}
            return record
        except ERRORS as e:
            # No partial proof, no stale result, no implicit full fallback.
            record['reason']=str(e) or type(e).__name__;record['receipt_retired']=self.handles.get(handle,{}).get('retired',False)
            return record
    def retire(self,handle):
        need(handle in self.handles,'no receipt to retire')
        self.handles[handle]['retired']=True
        return {'status':'RETIRED','handle':handle}
def run(api,manifest):
    need(isinstance(manifest,dict) and set(manifest)=={'format','operations'} and manifest['format']=='sbs-qualification-session/1','invalid session manifest')
    ops=manifest['operations'];need(isinstance(ops,list) and len(ops)<=40,'session operation budget')
    ids=[x['id'] for x in ops];need(all(isinstance(x,str) and x for x in ids) and len(set(ids))==len(ids),'duplicate operation IDs')
    result=[]
    for o in ops:
        try:
            op=o['op']
            if op=='qualify':
                need(set(o)=={'id','op','handle','source'},'bad qualification fields');d=api.qualify(o['handle'],o['source'])
            elif op=='query':
                need(set(o) in ({'id','op','handle','requirement','mode','budget','strict'},{'id','op','handle','requirement','mode','budget','strict','receipt'}),'bad query fields')
                token=o['receipt'] if 'receipt'in o else api.receipt(o['handle'])
                d=api.query(o['handle'],token,o['requirement'],o['mode'],o['budget'],o['strict'],o['id'])
            elif op=='legacy':
                need(set(o)=={'id','op','query'} and o['query']['id']==o['id'],'bad legacy query fields');d=api.legacy(api.registry,o['query'])
            elif op=='retire':
                need(set(o)=={'id','op','handle'},'bad retire fields');d=api.retire(o['handle'])
            else:raise Refused('unknown operation')
        except ERRORS as e:d={'status':'UNKNOWN' if o.get('op')!='query' else 'QUERY_REJECTED','verdict':'UNKNOWN' if o.get('op')=='query' else None,'reason':str(e)}
        result.append({'id':o['id'],'operation':o.get('op'),'result':d})
    return {'format':'sbs-qualification-session-result/1','manifest_sha256':dig(manifest),'operations':result}
def tests(api,manifest):
    out=run(api,manifest);b={x['id']:x['result'] for x in out['operations']}
    for k in ('original','preserve-enabled','clear-bypass','enable-false'):
        f=b[k+'-frame'];full=b[k+'-full']
        need(f['verdict']==full['verdict'] and f['coverage']['counts']==full['coverage']['counts'],'same objective strict/full comparator mismatch')
        need(f['full_ir_validation_points']==0 and full['full_ir_validation_points']==4096,'coverage boundary')
    need(b['original-frame']['verdict']=='PROVED' and b['preserve-enabled-frame']['verdict']=='REFUTED','expected reference statuses')
    need(b['drop-frame']['verdict']=='REFUTED' and b['drop-full']['verdict']=='REFUTED','controlled source comparison')
    need(b['reorder-frame']['verdict']=='PROVED','equivalent edit rejected')
    need(b['bad-receipt']['verdict']=='UNKNOWN' and b['under-budget']['verdict']=='UNKNOWN' and b['under-full-budget']['verdict']=='UNKNOWN','negative accepted')
    need(b['retired-query']['verdict']=='UNKNOWN' and b['unsupported-qualification']['status']=='UNKNOWN','retired/unsupported source accepted')
    need(b['legacy-python']['verdict']=='PROVED' and b['legacy-paint']['verdict']=='PROVED' and b['legacy-wave']['verdict']=='PROVED' and b['legacy-effect']['verdict']=='PROVED_CONDITIONAL','legacy route regression')
    # Internal controls exercise exact API, no repository/compiler file edits.
    s=api.handles['fixed']['session'];q=s.m['standard_requirement'];token=api.receipt('fixed');budget={'representatives':16,'finite_points':4096}
    other=api.receipt('drop')
    invalid=api.query('fixed',other,q,'strict-full',budget,id='cross-handle');need(invalid['verdict']=='UNKNOWN','cross-handle issued receipt accepted')
    # Changed constraint cannot reuse old certificate even with live receipt.
    changed=copy.deepcopy(q);changed['post']['enabled']=['pre','enabled']
    try:api.frame['verify'](s.m,s.sc,changed,b['original-frame']['certificate']);raise AssertionError('stale proof accepted')
    except ValueError:pass
    # Forge stored certificate metadata while preserving old token. Retirement
    # must prevent later recovery of stale lease even after content restored.
    h=api.handles['reorder'];t=h['receipt'];saved=copy.deepcopy(h['descriptor']);h['descriptor']['source_certificate_sha256']='0'*64
    bad=api.query('reorder',t,q,'frame',budget,id='forged-internal-receipt');need(bad['verdict']=='UNKNOWN' and bad['receipt_retired'],'forged receipt not retired')
    h['descriptor']=saved;ret=api.query('reorder',t,q,'strict-full',budget,id='retired-after-forge');need(ret['verdict']=='UNKNOWN','retired lease accepted')
    # Simulated actual stat drift, exact real warm check and no tool mutation.
    p=str(s.paths[0]);old=s.seals[p]['fingerprint'];s.seals[p]['fingerprint']=(-1,)*5
    try:drift=api.query('fixed',token,q,'frame',budget,id='tool-drift');need(drift['verdict']=='UNKNOWN' and drift['receipt_retired'],'drift not retired')
    finally:s.seals[p]['fingerprint']=old
    retry=api.query('fixed',token,q,'frame',budget,id='drift-retry');need(retry['verdict']=='UNKNOWN','stale warm state reused')
    fresh=api.qualify('new-fixed','rust-shadow-fixed');need(fresh['status']=='QUALIFIED' and fresh['receipt']!=token,'new receipt failed or token collision')
    recovered=api.query('new-fixed',fresh['receipt'],q,'frame',budget,id='new-receipt');need(recovered['verdict']=='PROVED','fresh qualification failed')
    live=api.qualify('live-check','rust-shadow-live');live_drift=None;live_retry=None
    if live['status']=='QUALIFIED':
        l=api.handles['live-check']['session'];lck=l.m['checker'];rp=lck['REPO']
        with tempfile.TemporaryDirectory(prefix='sbs-session-live-drift-',dir=W) as td:
            f=Path(td)/lck['FILE'];f.parent.mkdir(parents=True);f.write_bytes((rp/lck['FILE']).read_bytes()+b' ')
            lck['REPO']=Path(td)
            try:
                live_drift=api.query('live-check',live['receipt'],q,'frame',budget,id='live-byte-drift')
                need(live_drift['verdict']=='UNKNOWN' and live_drift['receipt_retired'],'changed live bytes retained receipt')
            finally:lck['REPO']=rp
        live_retry=api.query('live-check',live['receipt'],q,'frame',budget,id='live-retry');need(live_retry['verdict']=='UNKNOWN','retired live receipt reused')
    return {'live_qualification':live,'live_byte_drift':live_drift,'live_retired_retry':live_retry,'session_result':out,'cross_handle_receipt':invalid,'stale_changed_constraint_rejected':True,'forged_internal_receipt':bad,'retired_after_forgery':ret,
            'actual_pin_check_simulated_drift':drift,'retired_retry':retry,'new_qualification':fresh,'new_receipt_query':recovered}
def brief(x):
    if 'session_result'in x:return {'session_result':brief(x['session_result']),'controls':{k:v.get('verdict',v.get('status')) if isinstance(v,dict) else v for k,v in x.items() if k!='session_result'}}
    return {'operations':[{'id':a['id'],'operation':a['operation'],'status':a['result'].get('status',a['result'].get('verdict')),'reason':a['result'].get('reason'),'coverage':a['result'].get('coverage'),'method':a['result'].get('selected_method')} for a in x['operations']]}
