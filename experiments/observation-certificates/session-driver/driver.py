"""Manifest-driven query orchestration with exact accepted adapter identities.
Private read-only replay of proven adapters. No source acquisition/build/network.
Only registered capabilities execute; unknown/stale evidence cannot become proof."""
import argparse,hashlib,json,runpy,subprocess,sys
from pathlib import Path
sys.dont_write_bytecode=True
W=Path(__file__).parent;LAB=Path.home()/'lab'
BASE=LAB/'code-formalization/experiments/observation-certificates'
sha=lambda b:hashlib.sha256(b).hexdigest()
canon=lambda v:json.dumps(v,sort_keys=True,ensure_ascii=False,separators=(',',':'))
dig=lambda v:sha(canon(v).encode())
H={
 'python':'c6d91cdec09f884984e79ece04a49b456f645a0f0b08fae9397ef1e67ad2566d',
 'js-c':'f4134aa8d4d8b0675c9e4616aba6b40d00f8c733c27651de86e71339206b584d',
 'support-code':'0f85a8f731674b1c6fc72dd9256e2395392dea2d70f6f6a1e1d6a45cfb85c61f',
 'finite-code':'2b4c90603fbc9ecd9bad697a9b8291de370f664f180842b23d06493b6ceb616f',
 'pure-req':'a778dbbd62e1e6b8d70480826becfcf4ed851f148966afe775c04d4ab0a32b2d',
 'paint-code':'f2585e68259adfb5f4d9829e18d5cfe63fcc299b5141cabc4c02f3955418b19b',
 'paint-src':'a90ae7a74796219101137b1a71536f149afb056b6b449b6659a76a7d1e4842d4'
}
H['rust-code']='a3eac65d16bdc8a4f23888cd0e4ad30c2e90219a9565cd71887abbcbb6926671'
H['cpp-code']='c4ce7fef258133db4a4beb813cbfe3470ce3b1767cdd10b6bfd0943608c9ff7b'
H['effect-code']='91101c2fae741021a7e4f674faea866793a4afb7ade3cdfbff9a6e28b9537d6a'
H['wave-code']='a435a952d7bdb14ed8cac969158895d94da2924b5e55d858b12615d6c36fa344'
H['paint-req']='6a9c56beadaf6dc90a7e2f4e2a2ca9fff90d71229098c64ad636bf4f86931d34'
H['paint-domain']='8965322841fe7a5406a9aa56af8138d4841e4e47b5f6e6df64213611ee824029'
H['prior-executor']='9710793af1325c0b77833b87437b2132925e0270728eddd35952fc94b402a325'
class Blocked(ValueError):pass
def require(x,m):
    if not x:raise Blocked(m)
def read_fixed(path,h):
    try:raw=path.read_bytes()
    except OSError as e:raise Blocked('registered artifact unavailable: '+path.name) from e
    require(sha(raw)==h,'artifact digest changed: '+path.name);return raw
def load_json(path,h):return json.loads(read_fixed(path,h))
def load_code(path,h):
    read_fixed(path,h)
    return runpy.run_path(str(path),run_name='verified_'+path.parent.name.replace('-','_'))
CAP={
 'python-original':('local-bool-ordered','Python','native synthetic Python fixture'),
 'js-original':('local-bool-ordered','ordinary JavaScript','native synthetic Node fixture'),
 'js-wrong-guard':('local-bool-ordered','ordinary JavaScript','native synthetic mutation'),
 'c-original':('local-bool-ordered','C17','Clang C AST + bounded source AST oracle; no C executable'),
 'c-wrong-guard':('local-bool-ordered','C17','Clang C AST + bounded synthetic mutation oracle; no C executable'),
 'rust-shadow-fixed':('rust-owned-frame','Rust1.96','actual historical isolated owned record method'),
 'rust-shadow-live':('rust-owned-frame','Rust1.96','current live exact admitted record/method'),
 'rust-shadow-reorder':('rust-owned-frame','Rust1.96','controlled equivalent clear order'),
 'rust-shadow-drop-enabled':('rust-owned-frame','Rust1.96','controlled missing clear'),
 'rust-shadow-unsupported':('rust-owned-frame','Rust1.96','controlled unsupported frame write'),
 'cpp-shadow-fixed':('cpp-pure-constexpr','C++20','actual frozen isolated declaration'),
 'cpp-shadow-live':('cpp-pure-constexpr','C++20','current live isolated declaration exact admitted pin'),
 'cpp-shadow-drop-bypass':('cpp-pure-constexpr','C++20','controlled private mutation'),
 'cpp-shadow-demorgan':('cpp-pure-constexpr','C++20','controlled semantic equivalent'),
 'cpp-shadow-unsupported':('cpp-pure-constexpr','C++20','controlled unsupported mutation'),
 'storybook-effect-fixed':('storybook-first-attempt-effects','TypeScript/Rust','historical reviewed source/fixture'),
 'storybook-effect-live':('storybook-first-attempt-effects','TypeScript/Rust','current live exact-source facet'),
 'wave-guard':('wave-axis-guard','Rust','actual frozen typed Wave helper and archived source evidence'),
 'paint-scales':('plain-placement-record','TypeScript','actual isolated Paint functions, finite synthetic plain-record native Node inputs')
}
class Registry:
    def __init__(self):
        # One missing family artifact must not block unrelated checked queries.
        # Per-method unavailability is explicit, not silently substituted.
        self.unavailable={}
        try:self.rust=load_code(W/'rust_adapter.py',H['rust-code'])
        except (Blocked,AssertionError,ValueError,KeyError,OSError) as e:self.unavailable['rust-owned-frame']=str(e)
        try:self.cpp=load_code(W/'cpp_adapter.py',H['cpp-code'])
        except (Blocked,AssertionError,ValueError,KeyError,OSError) as e:self.unavailable['cpp-pure-constexpr']=str(e)
        try:self.effect=load_code(W/'effect_adapter.py',H['effect-code'])
        except (Blocked,AssertionError,ValueError,KeyError,OSError) as e:self.unavailable['storybook-first-attempt-effects']=str(e)
        try:self.wave=load_code(W/'wave_adapter.py',H['wave-code'])
        except (Blocked,AssertionError,ValueError,KeyError,OSError) as e:self.unavailable['wave-axis-guard']=str(e)
        try:
            self.py=load_json(BASE/'python-auto-lower/results.json',H['python'])
            self.jc=load_json(BASE/'js-c-auto-lower/results.json',H['js-c'])
            self.pure_req=load_json(BASE/'integrated-obligation/requirements.json',H['pure-req'])['requirements']
            self.support=load_code(BASE/'static-support/check.py',H['support-code'])
        except (Blocked,AssertionError,ValueError,KeyError,OSError) as e:self.unavailable['local-bool-ordered']=str(e)
        try:
            self.finite=load_code(BASE/'integrated-obligation/check.py',H['finite-code'])
            # finite proof checker loads prior independently accepted executor.
            _,self.oracle,_,_=self.finite['get_artifacts']()
        except (Blocked,AssertionError,ValueError,KeyError,OSError) as e:self.unavailable['finite-exact']=str(e)
        try:
            self.paint_req=load_json(BASE/'paint-support/requirements.json',H['paint-req'])
            self.paint_domain=load_json(BASE/'paint-support/domain.json',H['paint-domain'])
            self.paint_src=load_json(BASE/'paint-support/source-results.json',H['paint-src'])
            self.paint=load_code(BASE/'paint-support/check.py',H['paint-code'])
        except (Blocked,AssertionError,ValueError,KeyError,OSError) as e:self.unavailable['plain-placement-record']=str(e)
    def model(self,id):
        require(id in CAP,'source adapter not registered: '+id)
        family,language,evidence=CAP[id]
        require(family not in self.unavailable,'source capability unavailable: '+self.unavailable.get(family,''))
        if family=='rust-owned-frame':
            try:return self.rust['source'](id)
            except ValueError as e:raise Blocked(str(e))
        if family=='cpp-pure-constexpr':
            try:return self.cpp['source'](id)
            except ValueError as e:raise Blocked(str(e))
        if family=='storybook-first-attempt-effects':
            try:return self.effect['source'](id)
            except ValueError as e:raise Blocked(str(e))
        if family=='wave-axis-guard':return self.wave['source']()
        if id=='python-original':
            ir=self.py['ordered_ir'];h=H['python']
            source=(LAB/'code-formalization/experiments/compile/projection/flush/source.py').read_bytes()
            source_expected=self.py['source_sha256'];identity_detail='Phase15 synthetic source fixture'
        elif family=='local-bool-ordered':
            lang,variant=id.split('-',1)
            ir=self.jc[lang+'_certificates'][variant];h=H['js-c']
            f=BASE/'js-c-auto-lower'/('flush.js' if lang=='js' else 'flush.c')
            source=f.read_bytes()
            if variant=='wrong-guard':
                source=source.replace(b'if (dirty)',b'if (draft)',1)
            source_expected=ir['source_sha256'];identity_detail='registered synthetic '+variant
        else:
            # Verify actual source identity relative to all three: pinned Git,
            # current HEAD and current live bytes. Read-only git invocation.
            p=self.paint_src;repo=LAB/'paint';f=p['file'];rev=p['revision']
            git=lambda *a:subprocess.check_output(['git','-C',str(repo),*a],timeout=5)
            pinned=git('show',rev+':'+f)
            live=(repo/f).read_bytes();head=git('show','HEAD:'+f)
            require(sha(pinned)==p['source_sha256'] and git('rev-parse',rev+':'+f).decode().strip()==p['blob'],'pinned Paint provenance mismatch')
            require(head==pinned==live,'Paint source changed against accepted fixed/HEAD/live certificate')
            source=live;source_expected=p['source_sha256'];ir=p['ir'];h=H['paint-src'];identity_detail=rev+':'+f
        require(sha(source)==source_expected,'source changed against accepted translation artifact')
        full=8 if family=='local-bool-ordered' else 20736
        return {'ir':ir,'family':family,'source_id':id,'identity':{'source_id':id,'language':language,'source_sha256':sha(source),'ir_sha256':dig(ir),
                'accepted_source_artifact_sha256':h,'source_detail':identity_detail,'source_evidence':evidence,
                'domain_sha256':dig({'draft':'bool','dirty':'bool','parity':'bool'}) if family=='local-bool-ordered' else H['paint-domain']},
                'full_points':full}
    def requirement(self,q,model):
        require(('requirement'in q)^('inline_requirement'in q),'one requirement reference or inline declaration')
        if model['family']=='rust-owned-frame':
            if 'inline_requirement' in q:r=q['inline_requirement'];label='inline'
            else:
                label=q['requirement'];require(label=='recipe-presence','unregistered Rust requirement')
                r=model['standard_requirement']
            try:self.rust['requirement'](model,r)
            except ValueError as e:raise Blocked(str(e))
            return r,label
        if model['family']=='cpp-pure-constexpr':
            if 'inline_requirement' in q:r=q['inline_requirement'];label='inline'
            else:
                label=q['requirement'];require(label=='idle-warmup','unregistered C++ requirement')
                r=model['standard_requirement']
            try:self.cpp['requirement'](model,r)
            except ValueError as e:raise Blocked(str(e))
            return r,label
        if model['family']=='storybook-first-attempt-effects':
            if 'inline_requirement' in q:r=q['inline_requirement'];label='inline'
            else:
                label=q['requirement'];rows={x['id']:x for x in model['manifest']['queries']}
                require(label in rows,'unregistered effect requirement')
                r={k:v for k,v in rows[label].items() if k!='id'}
            try:self.effect['requirement'](r)
            except ValueError as e:raise Blocked(str(e))
            return r,label
        if model['family']=='wave-axis-guard':
            if 'inline_requirement' in q:r=q['inline_requirement'];label='inline'
            else:
                label=q['requirement'];require(label=='dynamics-equivalence','requirement not registered for Wave capability')
                r=model['standard_requirement']
            try:self.wave['requirement'](r)
            except (AssertionError,TypeError,KeyError) as e:raise Blocked(str(e) or 'unsupported Wave requirement')
            return r,label
        if 'inline_requirement'in q:
            r=q['inline_requirement'];label='inline'
        else:
            reqs=self.pure_req if model['family']=='local-bool-ordered' else self.paint_req
            label=q['requirement'];require(label in reqs,'requirement not registered for source capability: '+str(label))
            r=reqs[label]
        pure=model['family']=='local-bool-ordered'
        # Check exact DSL arity/fields before a specialized adapter sees it.
        # Otherwise an ignored extra precondition or duplicate id could yield
        # an unsound refutation (or misleading checked proof).
        require(isinstance(r,dict) and set(r)==({'requires','ensures','observe'} if pure else {'ensures','observe'}),
                'requirement fields unsupported by selected dialect')
        require(isinstance(r['ensures'],list) and bool(r['ensures']),'nonempty obligations required')
        ids=[]
        for e in r['ensures']:
            require(isinstance(e,dict) and set(e)=={'id','expr'} and isinstance(e['id'],str) and bool(e['id']),'invalid obligation schema')
            ids.append(e['id'])
        require(len(ids)==len(set(ids)),'duplicate obligation id')
        o=r['observe'];require(isinstance(o,dict) and set(o)=={'state','outputs'} and isinstance(o['state'],list) and isinstance(o['outputs'],list),'observation schema')
        require(all(isinstance(n,str) for n in o['state']) and len(o['state'])==len(set(o['state'])),'invalid state observation')
        def expr(x,depth=0):
            require(depth<=32 and isinstance(x,list) and x and isinstance(x[0],str),'malformed requirement expression')
            op,*a=x
            if op=='var':require(len(a)==1 and isinstance(a[0],str),'variable arity/type');return
            if op=='lit':
                require(len(a)==1 and (type(a[0]) in (bool,str) if pure else type(a[0])is int or a[0]=='UNDEF'),'literal arity/type');return
            arities={'eq':2,'ite':3}|({'not':1} if pure else {})
            require((op in arities and len(a)==arities[op]) or (pure and op=='list'),'unsupported requirement operator/arity')
            for y in a:expr(y,depth+1)
        if pure:expr(r['requires'])
        for e in r['ensures']:expr(e['expr'])
        for x in o['outputs']:expr(x)
        return r,label
    def preflight(self,q):
        require(isinstance(q,dict) and set(q)<={'id','source','source_sha256','requirement','inline_requirement','solver','budget'},'unsupported manifest field')
        require(isinstance(q['id'],str) and q['id'],'query id')
        m=self.model(q['source'])
        if 'source_sha256'in q:require(q['source_sha256']==m['identity']['source_sha256'],'requested source pin does not match accepted source')
        r,label=self.requirement(q,m);solver=q['solver'];budget=q['budget']
        require(set(budget)=={'representatives','finite_points'} and all(type(v)is int and 1<=v<=4096 for v in budget.values()),'budget outside allowed bounds')
        require(solver in ('auto','static-support','finite-exact','smt-bv','paired-axis','effect-occurrence','cpp-constexpr','rust-owned-frame'),'unregistered solver name')
        p={'query_id':q['id'],'source':m['identity'],'requirement':label,'requirement_sha256':dig(r),'solver_request':solver,
           'budget':budget,'adapter_identity':{'static':H['support-code'],'finite':H['finite-code'],'paint':H['paint-code'],'direct_executor':H['prior-executor'],'wave':H['wave-code'],'effect':H['effect-code'],'cpp':H['cpp-code'],'rust':H['rust-code']}}
        return m,r,p
    def choose(self,m,r,p):
        fam=m['family'];solver=p['solver_request'];bud=p['budget']
        if solver=='smt-bv':raise Blocked('competitive SMT/BV solver not registered in this driver; no substitution')
        if fam=='rust-owned-frame':
            require(solver in ('auto','rust-owned-frame'),'solver not registered for Rust owned frame scope')
            try:selection=self.rust['frame_policy'](m,r,bud)
            except ValueError as e:raise Blocked(str(e))
            return 'rust-owned-frame',selection
        require(solver!='rust-owned-frame','Rust frame solver outside registered scope')
        if fam=='cpp-pure-constexpr':
            require(solver in ('auto','cpp-constexpr'),'solver not registered for C++ scoped constexpr')
            require(min(bud['representatives'],bud['finite_points'])>=8,'C++ complete finite bool budget exceeded')
            return 'cpp-constexpr',{'full_points':8,'estimated_representatives':8,'selection_rule':'fresh AST pure bool declaration; compiler validates each complete-domain row, no structural shrink claimed'}
        require(solver!='cpp-constexpr','C++ constexpr solver outside registered scope')
        if fam=='storybook-first-attempt-effects':
            require(solver in ('auto','effect-occurrence'),'solver not registered for effect scope')
            return 'effect-occurrence',{'finite_domain_unavailable':True,'selection_rule':'registered conditional occurrence proof or same-fixture lower witness; unsupported production identity stays UNKNOWN'}
        require(solver!='effect-occurrence','effect solver outside registered source capability')
        if fam!='wave-axis-guard':require(solver!='paired-axis','paired-axis solver outside registered source capability')
        if fam=='local-bool-ordered':
            # Symbolic applicability stage: no concrete rows evaluated yet.
            try:
                d,inp,ret=self.support['source_symbolic'](m['ir'])
                q=self.support['req_symbolic'](d,inp,ret,r)
                support,_=self.support['required_support'](d.nodes,ret,q)
            except self.support['Unknown'] as e:raise Blocked(str(e))
            reps=2**len(support);full=2**len(inp);assert full==m['full_points']
            if solver=='finite-exact':
                require('finite-exact' not in self.unavailable,'finite checker unavailable: '+self.unavailable.get('finite-exact',''))
                require(full<=bud['finite_points'],'finite exact budget exceeded');method='finite-exact'
            elif solver=='static-support':
                require(reps<=bud['representatives'],'support representative budget exceeded');method='static-support'
            else:
                # Prefer proven structural reduction, not on size-specific hardcoded
                # source names. Direct finite proof when no reduction and affordable.
                if reps<full and reps<=bud['representatives']:method='static-support'
                elif full<=bud['finite_points'] and 'finite-exact' not in self.unavailable:method='finite-exact'
                elif reps<=bud['representatives']:method='static-support'
                else:raise Blocked('no available checked method fits declared budget')
            return method,{'static_support':support,'estimated_representatives':reps,'full_points':full,
                          'finite_checker_available':'finite-exact' not in self.unavailable,
                          'finite_checker_unavailable_reason':self.unavailable.get('finite-exact'),
                          'selection_rule':'prefer checked reduction if strictly fewer reps; otherwise finite exact if affordable, checked support if only available within budget'}
        if fam=='wave-axis-guard':
            require(solver in ('auto','paired-axis'),'solver not registered for Wave axis guard')
            n=sum(len(self.wave['cuts'](r['box'][k],m['source_ranges'][k],r['reference'][k]))-1 for k in self.wave['KEYS'])
            require(n<=bud['representatives'],'Wave local-segment budget exceeded')
            return 'paired-axis',{'estimated_local_segments':n,'full_points':self.wave['length'](r['box']['threshold'])*self.wave['length'](r['box']['attack'])*self.wave['length'](r['box']['release']),'selection_rule':'sealed primitive typed independent axis conjunction, closed product box, final paired result'}
        # Actual Paint specialized record/model capability.
        require(solver!='finite-exact','standalone finite-exact proof adapter not registered for Paint record fragment')
        try:g,inp,post,eff,roots=self.paint['lower_symbolic'](r);support,_=self.paint['closure'](g.nodes,post,roots)
        except (AssertionError,KeyError,TypeError,ValueError) as e:raise Blocked('requirement outside checked Paint record dialect')
        c=self.paint['coverage'](support)
        require(c['checked_points']<=bud['representatives'],'Paint support representative budget exceeded; no certified fallback registered')
        return 'paint-record-support',{'static_support':support,'estimated_representatives':c['checked_points'],'full_points':c['full_points'],
                   'selection_rule':'record-spread support proven under plain data contract; specialized checker only'}
    def produce(self,m,r,p,method):
        h=m['identity']['accepted_source_artifact_sha256'];ir=m['ir']
        if method=='rust-owned-frame':return self.rust['proof'](m,r)
        if method=='cpp-constexpr':return self.cpp['proof'](m,r)
        if method=='effect-occurrence':return self.effect['proof'](m,r)
        if method=='paired-axis':return self.wave['produce'](m,r)
        if method=='static-support':return self.support['produce'](ir,r,h)
        if method=='finite-exact':return self.finite['make_proof'](ir,h,r,p['query_id'])
        if method=='paint-record-support':return self.paint['proof'](r)
        raise Blocked('method unavailable')
    def verify(self,m,r,p,method,c):
        h=m['identity']['accepted_source_artifact_sha256'];ir=m['ir']
        if method=='rust-owned-frame':return self.rust['verify'](m,r,c,p['budget'])
        if method=='cpp-constexpr':return self.cpp['verify'](m,r,c,min(p['budget']['finite_points'],p['budget']['representatives']))
        if method=='effect-occurrence':return self.effect['verify'](m,r,c,p['budget']['representatives'])
        if method=='paired-axis':return self.wave['verify'](m,r,c,p['budget']['representatives'])
        if method=='static-support':
            require(c['verdict'] in ('PROVED','REFUTED'),'support certificate unknown; no proof')
            self.support['check'](ir,r,h,c);cov=c['coverage']
            require(cov['representatives']<=p['budget']['representatives'],'support budget stale')
            return {'full_points':cov['full_states'],'checked_representatives':cov['representatives'],'points_per_representative':cov['each_represents']}
        if method=='finite-exact':
            self.finite['check_proof'](ir,h,r,p['query_id'],c,self.oracle)
            if c['verdict']=='UNKNOWN':return None
            full=len(c['relation']);require(full<=p['budget']['finite_points'],'finite budget stale')
            return {'full_points':full,'checked_representatives':full,'exact_quotient_classes':len(c['partition_trace'][-1])}
        if method=='paint-record-support':
            self.paint['check'](r,c);cov=c['coverage'];require(cov['checked_points']<=p['budget']['representatives'],'Paint budget stale')
            return {'full_points':cov['full_points'],'checked_representatives':cov['checked_points'],'points_per_representative':cov['points_per_rep']}
        raise Blocked('unregistered checker')

def cache_reason(old,p,method,query_key):
    if old['query_key']==query_key:return 'same exact dependency key'
    prior=old['descriptor']
    if prior['source']!=p['source']:return 'source identity or IR changed'
    if prior['requirement_sha256']!=p['requirement_sha256']:return 'requirement/observation hash changed'
    if prior['solver_request']!=p['solver_request'] or prior['budget']!=p['budget']:return 'solver request or coverage budget changed'
    if prior['adapter_identity']!=p['adapter_identity']:return 'adapter/checker identity changed'
    if old.get('selected_method')!=method:return 'selected proof method changed'
    return 'query descriptor changed'

def run_query(reg,q,old=None):
    id=q.get('id','invalid')
    record={'query_id':id,'source_requested':q.get('source'),'solver_requested':q.get('solver'),'verdict':'UNKNOWN'}
    if old:record['cache']={'status':'not-reused','reason':'preflight pending'}
    else:record['cache']={'status':'new'}
    try:
        m,r,p=reg.preflight(q);record['descriptor']=p
        record['premises']={'source_bytes_match_accepted_certificate':True,'source_translation_scope':m['identity']['source_evidence'],
                            'finite_domain_bound':m['full_points'],'source_proof_not_reproved':True,'application_general_reachability_not_claimed':True}
        if m['family']=='rust-owned-frame':record['premises']|={'fresh_storage_syn_ast':True,'fresh_exact_method_runtime_mir':True,'source_proof_not_reproved':False,'scope_isolated_owned_projection_only':True,'full_crate_serde_native_runtime_unproved':True}
        if m['family']=='cpp-pure-constexpr':record['premises']|={'fresh_source_ast_lowered':True,'source_proof_not_reproved':False,'scope_isolated_declaration_only':True,'full_tu_or_native_runtime_unproved':True}
        if m['family']=='storybook-first-attempt-effects':
            record['premises']|={'declared_effect_scope':r['scope'],'declared_observation_cut':r['cut'],'assumed_not_proven':{x:m['manifest']['premises'][x] for x in r['premises']},'live_drift_files':m['live_drift_files'],'live_matches':m['live_matches'],'production_identity_receipts_present':False}
        method,selection=reg.choose(m,r,p);record['selected_method']=method;record['selection']=selection
        key=dig({'descriptor':p,'selected_method':method});record['query_key']=key
        cache_ok=False;c=None
        if old and 'query_key'in old and 'certificate'in old:
            if old['query_key']!=key:record['cache']={'status':'invalidated','reason':cache_reason(old,p,method,key)}
            else:
                # Digest validates integrity; checker validates proof. Even a
                # forged cache with updated digest and key must pass checker.
                try:
                    require(old.get('descriptor')==p and old.get('selected_method')==method,'cached dependency descriptor mismatch')
                    require(dig(old['certificate'])==old['certificate_sha256'],'cached certificate digest mismatch')
                    cov=reg.verify(m,r,p,method,old['certificate']);require(cov is not None,'cached unknown not reused')
                    c=old['certificate'];cache_ok=True
                    record['cache']={'status':'reused-after-check','reason':'same key and independent certificate replay passed'}
                except (AssertionError,Blocked,ValueError,KeyError,TypeError,IndexError):
                    record['cache']={'status':'rejected-stale-certificate','reason':'digest or independent checker did not validate cached proof'}
        elif old:record['cache']={'status':'not-reused','reason':'previous outcome has no verified certificate'}
        if not cache_ok:
            c=reg.produce(m,r,p,method)
            if c['verdict']=='UNKNOWN':
                record['reason']=c.get('reason','unknown')
                if 'effect_result'in c:record['effect_result']=c['effect_result']
                return record
            cov=reg.verify(m,r,p,method,c)
        require(cov is not None and c['verdict'] in ('PROVED','REFUTED','PROVED_CONDITIONAL','REFUTED_FIXTURE'),'no accepted proof or counterexample')
        record|={'verdict':c['verdict'],'coverage':cov,'certificate':c,'certificate_sha256':dig(c),
                 'counterexample':c.get('counterexample'),'independent_checker':'passed'}
        if 'effect_result'in c:record['effect_result']=c['effect_result']
        return record
    except Blocked as e:
        record['reason']=str(e)
        if old and record['cache']['status']=='not-reused':record['cache']={'status':'invalidated-or-unavailable','reason':'current source/contract/capability preflight failed'}
        return record
    except (AssertionError,ValueError,KeyError,TypeError,IndexError,OSError,subprocess.SubprocessError) as e:
        # Conservative boundary: cannot claim a proof on unhandled input,
        # failed artifact verification or invalid generated certificate.
        record['reason']='checker/capability failed: '+(str(e) or type(e).__name__)
        return record

def run_manifest(reg,manifest,cache=None):
    require(manifest.get('format')=='sbs-query-manifest/1' and set(manifest)=={'format','queries'},'bad manifest')
    ids=[q['id'] for q in manifest['queries']];require(len(ids)==len(set(ids)) and len(ids)<=40,'duplicate or excessive queries')
    olds={r['query_id']:r for r in (cache or {}).get('records',[])}
    rows=[run_query(reg,q,olds.get(q['id'])) for q in manifest['queries']]
    return {'format':'sbs-query-result/1','manifest_sha256':dig(manifest),'records':rows,
            'summary':{v:sum(r['verdict']==v for r in rows) for v in ('PROVED','REFUTED','UNKNOWN','PROVED_CONDITIONAL','REFUTED_FIXTURE') if v in ('PROVED','REFUTED','UNKNOWN') or any(r['verdict']==v for r in rows)},
            'limitations':'accepted bounded source fragments only; source translation evidence and constraint proof separate; no app/general native C/SMT/timing claims'}

def tests(reg,baseline):
    full_manifest=baseline
    baseline={'format':baseline['format'],'queries':baseline['queries'][:9]}
    result=run_manifest(reg,baseline);by={r['query_id']:r for r in result['records']}
    assert result['summary']=={'PROVED':3,'REFUTED':2,'UNKNOWN':4}
    assert by['python-basic']['selected_method']=='static-support' and by['c-parity']['selected_method']=='finite-exact'
    assert by['paint-scale']['coverage']['checked_representatives']==9
    # Changed observation only, fresh contract hash; original guarantee
    # remains unchanged. Paint changed requirement asks position projection.
    changed=clone_json(baseline)
    a=changed['queries'][0];inline=clone_json(reg.pure_req['R1-basic'])
    inline['observe']['outputs'].append(['var','returned_log']);a.pop('requirement');a['inline_requirement']=inline
    next(x for x in changed['queries'] if x['id']=='paint-scale')['requirement']='position-turn'
    changed_result=run_manifest(reg,changed,result);c={r['query_id']:r for r in changed_result['records']}
    assert c['python-basic']['cache']['status']=='invalidated' and c['python-basic']['coverage']['checked_representatives']==4
    assert c['paint-scale']['cache']['status']=='invalidated' and c['paint-scale']['coverage']['checked_representatives']==144
    assert c['js-journal']['cache']['status']==c['c-parity']['cache']['status']=='reused-after-check'
    # Stale cache even after an attacker rebinds dependency key/digest to
    # current request. Checker must see old R1 proof fails new observation.
    forged=clone_json(changed_result);f=next(x for x in forged['records'] if x['query_id']=='python-basic')
    f['certificate']=by['python-basic']['certificate'];f['certificate_sha256']=dig(f['certificate'])
    replay=run_manifest(reg,changed,forged);re={r['query_id']:r for r in replay['records']}
    assert re['python-basic']['cache']['status']=='rejected-stale-certificate' and re['python-basic']['verdict']=='PROVED'
    # Source pin changes but old cache/IR not silently reused.
    stale=clone_json(baseline);stale['queries'][0]['source_sha256']='0'*64
    stale_result=run_manifest(reg,stale,result);z=stale_result['records'][0]
    assert z['verdict']=='UNKNOWN' and 'source pin' in z['reason'] and 'certificate' not in z
    # Simulate only capability unavailability in private registry metadata;
    # independent pure queries unaffected by missing specialized Paint adapter.
    reg.unavailable['plain-placement-record']='simulated absent archive'
    unavailable=run_manifest(reg,baseline)
    assert unavailable['records'][0]['verdict']=='PROVED' and unavailable['records'][3]['verdict']=='UNKNOWN'
    del reg.unavailable['plain-placement-record']
    reg.unavailable['finite-exact']='simulated absent exact checker'
    fallback=run_query(reg,baseline['queries'][2])
    assert fallback['verdict']=='PROVED' and fallback['selected_method']=='static-support'
    del reg.unavailable['finite-exact']
    # Rejected incompatible manifest semantics, not silently ignored by adapter.
    bad=clone_json(baseline['queries'][3]);bad.pop('requirement');bad['inline_requirement']=clone_json(reg.paint_req['scale-only']);bad['inline_requirement']['requires']=['lit',False]
    assert run_query(reg,bad)['verdict']=='UNKNOWN'
    bad=clone_json(baseline['queries'][0]);bad.pop('requirement');bad['inline_requirement']=clone_json(reg.pure_req['R1-basic']);bad['inline_requirement']['ensures'].append(bad['inline_requirement']['ensures'][0])
    assert run_query(reg,bad)['verdict']=='UNKNOWN'
    bad=clone_json(baseline['queries'][0]);bad.pop('requirement');bad['inline_requirement']=clone_json(reg.pure_req['R1-basic']);bad['inline_requirement']['ensures'][0]['expr'][1].append('extra')
    assert run_query(reg,bad)['verdict']=='UNKNOWN'
    wave_results=wave_tests(reg,full_manifest)
    effect_results=effect_tests(reg,full_manifest)
    cpp_results=cpp_tests(reg,full_manifest)
    rust_results=rust_tests(reg,full_manifest)
    return {'rust':rust_results,'cpp':cpp_results,'effect':effect_results,'wave':wave_results,'baseline':result,'changed':changed_result,'forged_cache':replay,'stale_source_pin':z,
            'malformed_requirements_rejected':3,

            'capability_unavailable':{'pure_status':unavailable['records'][0]['verdict'],'paint_status':unavailable['records'][3]['verdict'],'finite_checker_absent_fallback':fallback['selected_method']},

            'tests':{'changed_observation_invalidates':True,'changed_requirement_invalidates':True,'unchanged_proof_checked_on_reuse':True,'forged_resealed_cache_rejected':True,'stale_source_pin_unknown':True,'unavailable_family_isolated':True,'absent_finite_checker_explicit_support_fallback':True}}
def wave_tests(reg,manifest):
    queries=manifest['queries'][9:17];f={'format':manifest['format'],'queries':queries}
    got=run_manifest(reg,f);rows={r['query_id']:r for r in got['records']}
    assert got['summary']=={'PROVED':3,'REFUTED':2,'UNKNOWN':3}
    assert rows['wave-full']['coverage']['full_points']==2**48
    assert rows['wave-full']['coverage']['joint_counts']=={'00':281472599114456,'01':0,'10':0,'11':2377596200}
    assert rows['wave-stricter']['counterexample']=={'threshold':-6000,'attack':200,'release':20}
    assert rows['wave-stricter']['coverage']['counterexample_points']==11887981
    # Changed contract, same query ID/source; stale proof rejection independent of cache key/digest.
    edit=clone_json(f);edit['queries'][0].pop('requirement');edit['queries'][0]['inline_requirement']=clone_json(queries[1]['inline_requirement'])
    changed=run_manifest(reg,edit,got);r=changed['records'][0];assert r['verdict']=='REFUTED' and r['cache']['status']=='invalidated'
    forged=clone_json(changed);z=forged['records'][0];z['certificate']=rows['wave-full']['certificate'];z['certificate_sha256']=dig(z['certificate'])
    re=run_manifest(reg,edit,forged)['records'][0];assert re['cache']['status']=='rejected-stale-certificate' and re['verdict']=='REFUTED'
    stale=clone_json(queries[0]);stale['source_sha256']='0'*64
    st=run_query(reg,stale,rows['wave-full']);assert st['verdict']=='UNKNOWN' and 'source pin' in st['reason']
    m=reg.model('wave-guard')
    # Simulate altered source bytes without touching repo; same binding checker used by actual model.
    b=next(v for v in m['identity']['source_bindings'].values() if 'sha256' in v)
    p=next(p for p,v in m['identity']['source_bindings'].items() if v==b);raw=reg.wave['git']('show',m['identity']['revision']+':'+p)
    try:reg.wave['check_bytes'](b,raw,raw,raw+b' ',b['blob']);assert False,'source change accepted'
    except AssertionError as e:assert 'source changed' in str(e)
    bounded={}
    for q in queries:
        if q['id'] in ('wave-small','wave-small-bad'):
            _,req,_=reg.preflight(q);n,counts=reg.wave['enumerate_bounded'](m,req,q['budget']['finite_points'])
            assert counts==rows[q['id']]['coverage']['joint_counts'];bounded[q['id']]={'points':n,'joint_counts':counts}
    bad=clone_json(rows['wave-stricter']['certificate']);bad['counterexample']['attack']=199
    _,req,p=reg.preflight(queries[1])
    try:reg.verify(m,req,p,'paired-axis',bad);assert False,'bad witness accepted'
    except AssertionError as e:assert 'bad witness accepted' not in str(e)
    bad=clone_json(rows['wave-full']['certificate']);bad['joint_counts']['01']=1
    _,req,p=reg.preflight(queries[0])
    try:reg.verify(m,req,p,'paired-axis',bad);assert False,'bad count accepted'
    except AssertionError as e:assert 'bad count accepted' not in str(e)
    return {'manifest_result':got,'bounded_direct_enumeration':bounded,'changed_contract':r,'forged_cache':re,'stale_source_pin':st,'negative_tests':{'changed_actual_binding_bytes_rejected':True,'bad_witness_rejected':True,'bad_count_rejected':True}}
def effect_tests(reg,manifest):
    queries=manifest['queries'][17:26];fm={'format':manifest['format'],'queries':queries}
    got=run_manifest(reg,fm);b={r['query_id']:r for r in got['records']}
    assert got['summary']=={'PROVED':0,'REFUTED':0,'UNKNOWN':6,'PROVED_CONDITIONAL':1,'REFUTED_FIXTURE':2}
    assert b['effect-Q1']['coverage']['negative_cycle_edges']==4 and b['effect-Q1']['coverage']['relative_order_branches']==2
    assert set(b['effect-Q1']['effect_result']['cycle_weights'].values())=={-1}
    assert len(b['effect-Q1']['premises']['assumed_not_proven'])==5
    assert b['effect-Q2']['effect_result']['missing']==['P1','P2','P3','P4','P5']
    assert b['effect-Q4']['effect_result']['durable_effect']=='UNKNOWN'
    assert b['effect-live']['verdict']=='UNKNOWN' and 'live source drift'in b['effect-live']['reason']
    assert b['effect-missing-premise']['verdict']=='UNKNOWN' and 'premises'in b['effect-missing-premise']['reason']
    assert b['effect-extra-field']['verdict']=='UNKNOWN' and 'field'in b['effect-extra-field']['reason']
    # Honest cached replay, then query promotion across distinct scope and observation cut.
    same=run_manifest(reg,fm,got);assert all(same['records'][i]['cache']['status']=='reused-after-check' for i in (0,2,3))
    e=clone_json(queries[2]);e.pop('requirement');e['inline_requirement']={'scope':'controlled_ts_fixture','cut':'full_operation_terminal','claim':'no_success_mid_winner','premises':[]}
    cut=run_query(reg,e,b['effect-Q3']);assert cut['verdict']=='UNKNOWN' and cut['cache']['status']=='invalidated'
    e['inline_requirement']|={'scope':'native_production','cut':'first_attempt'}
    scope=run_query(reg,e,b['effect-Q3']);assert scope['verdict']=='UNKNOWN' and scope['cache']['status']=='invalidated'
    # Attack reseals old proof under current request (same scope/cut but false edge).
    forged=clone_json(b['effect-Q1']);forged['certificate']['candidate']['branch_certificates'][0]['negative_cycle'][0][2]=-2;forged['certificate_sha256']=dig(forged['certificate'])
    re=run_query(reg,queries[0],forged);assert re['cache']['status']=='rejected-stale-certificate' and re['verdict']=='PROVED_CONDITIONAL'
    # Rebind Q3 fixture refutation to Q4 terminal cut, including digest and descriptor.
    forged=clone_json(b['effect-Q4']);forged['certificate']=clone_json(b['effect-Q3']['certificate']);forged['certificate']['source_identity_sha256']=dig(forged['descriptor']['source']);forged['certificate']['requirement_sha256']=forged['descriptor']['requirement_sha256'];forged['certificate']['cut']='actual_terminal_error';forged['certificate_sha256']=dig(forged['certificate'])
    re2=run_query(reg,queries[3],forged);assert re2['cache']['status']=='rejected-stale-certificate' and re2['verdict']=='REFUTED_FIXTURE'
    # Fixed cache cannot be used for a live source facet.
    live=clone_json(queries[0]);live['source']='storybook-effect-live';l=run_query(reg,live,b['effect-Q1']);assert l['verdict']=='UNKNOWN' and 'live source drift'in l['reason']
    return {'manifest_result':got,'same_cached_replay':same,'cut_promotion':cut,'scope_promotion':scope,'forged_cycle':re,'forged_cross_cut':re2,'live_from_fixed_cache':l}
def cpp_tests(reg,manifest):
    queries=manifest['queries'][26:32];f={'format':manifest['format'],'queries':queries}
    got=run_manifest(reg,f);rows={r['query_id']:r for r in got['records']}
    live=rows['cpp-live'];live_ok=live['verdict']=='PROVED'
    assert live_ok or (live['verdict']=='UNKNOWN' and 'live C++ header drift'in live['reason'])
    assert got['summary']==({'PROVED':3,'REFUTED':2,'UNKNOWN':1} if live_ok else {'PROVED':2,'REFUTED':2,'UNKNOWN':2})
    fixed=rows['cpp-fixed'];drop=rows['cpp-drop'];eq=rows['cpp-demorgan'];r=rows['cpp-changed-contract']
    assert fixed['coverage']['compiler_constexpr_rows']==8 and fixed['coverage']['paired_classes']=={'00':1,'11':7}
    assert drop['counterexample']['input']==dict.fromkeys(reg.cpp['source']('cpp-shadow-fixed')['ir']['params'],True)
    assert fixed['descriptor']['source']['ir_sha256']!=eq['descriptor']['source']['ir_sha256']
    if live_ok:assert fixed['descriptor']['source']['ir_sha256']==live['descriptor']['source']['ir_sha256'] and fixed['descriptor']['source']!=live['descriptor']['source']
    assert r['coverage']['paired_classes']=={'01':1,'10':1,'11':6}
    assert rows['cpp-unsupported']['verdict']=='UNKNOWN'
    # Same proof checked (and source freshly re-lowered) before cache reuse.
    same=run_query(reg,queries[0],fixed);assert same['cache']['status']=='reused-after-check'
    changed=clone_json(queries[-1]);changed['id']=queries[0]['id']
    ch=run_query(reg,changed,fixed);assert ch['verdict']=='REFUTED' and ch['cache']['status']=='invalidated'
    # Same ID moved to a controlled changed-source facet.
    edit=clone_json(queries[3]);edit['id']=queries[0]['id'];cr=run_query(reg,edit,fixed)
    assert cr['verdict']=='REFUTED' and cr['cache']['status']=='invalidated'
    fake=clone_json(cr);fake['certificate']=clone_json(fixed['certificate'])
    fake['certificate']['source_identity_sha256']=dig(fake['descriptor']['source']);fake['certificate']['requirement_sha256']=fake['descriptor']['requirement_sha256'];fake['certificate_sha256']=dig(fake['certificate'])
    fr=run_query(reg,edit,fake);assert fr['cache']['status']=='rejected-stale-certificate' and fr['verdict']=='REFUTED'
    fake=clone_json(ch);fake['certificate']=clone_json(fixed['certificate']);fake['certificate']['requirement_sha256']=fake['descriptor']['requirement_sha256'];fake['certificate_sha256']=dig(fake['certificate'])
    fc=run_query(reg,changed,fake);assert fc['cache']['status']=='rejected-stale-certificate' and fc['verdict']=='REFUTED'
    pin=clone_json(queries[0]);pin['source_sha256']='0'*64;pr=run_query(reg,pin,fixed);assert pr['verdict']=='UNKNOWN'
    budget=clone_json(queries[0]);budget['budget']['finite_points']=7;br=run_query(reg,budget);assert br['verdict']=='UNKNOWN'
    bad=clone_json(queries[-1]);bad['inline_requirement']['external_effect']='unknown';ur=run_query(reg,bad);assert ur['verdict']=='UNKNOWN'
    return {'manifest_result':got,'cache_replay':same,'changed_contract':ch,'changed_source':cr,'forged_stale_source':fr,'forged_stale_contract':fc,'stale_pin':pr,'budget':br,'unsupported_requirement':ur}
def rust_tests(reg,manifest):
    qs=manifest['queries'][32:];f={'format':manifest['format'],'queries':qs}
    got=run_manifest(reg,f);b={r['query_id']:r for r in got['records']}
    fixed=b['rust-fixed'];live=b['rust-live'];eq=b['rust-reorder'];drop=b['rust-drop'];ch=b['rust-changed-contract']
    live_ok=live['verdict']=='PROVED';assert live_ok or (live['verdict']=='UNKNOWN' and 'live Rust source drift'in live['reason'])
    assert got['summary']==({'PROVED':3,'REFUTED':2,'UNKNOWN':1} if live_ok else {'PROVED':2,'REFUTED':2,'UNKNOWN':2})
    assert fixed['coverage']['checked_representatives']==16 and fixed['coverage']['full_points']==4096 and fixed['coverage']['direct_ir_validation_points']==4096 and fixed['coverage']['compiler_constexpr_rows']==64
    assert fixed['coverage']['counts']==eq['coverage']['counts']=={'equal':4096,'different':0}
    assert drop['coverage']['counts']==ch['coverage']['counts']=={'equal':3072,'different':1024}
    assert drop['counterexample']['pre']['present'] is True and drop['counterexample']['pre']['amount_percent']==100
    assert fixed['descriptor']['source']['ir_sha256']!=eq['descriptor']['source']['ir_sha256']
    assert b['rust-unsupported']['verdict']=='UNKNOWN'
    # Same-source proof can reuse only with full checker; same-IR different
    # source facet must not collide even with identical query ID.
    reused=run_query(reg,qs[0],fixed);assert reused['cache']['status']=='reused-after-check'
    same_id=clone_json(qs[1]);same_id['id']=qs[0]['id'];facet=run_query(reg,same_id,fixed)
    if live_ok:
        assert facet['verdict']=='PROVED' and facet['cache']['status']=='invalidated'
        assert facet['descriptor']['source']['ir_sha256']==fixed['descriptor']['source']['ir_sha256'] and facet['query_key']!=fixed['query_key']
    else:assert facet['verdict']=='UNKNOWN'
    edited=clone_json(qs[3]);edited['id']=qs[0]['id'];edit=run_query(reg,edited,fixed)
    assert edit['verdict']=='REFUTED' and edit['cache']['status']=='invalidated'
    changed=clone_json(qs[-1]);changed['id']=qs[0]['id'];change=run_query(reg,changed,fixed)
    assert change['verdict']=='REFUTED' and change['cache']['status']=='invalidated'
    fake=clone_json(edit);fake['certificate']=clone_json(fixed['certificate']);fake['certificate']['source_identity_sha256']=dig(fake['descriptor']['source']);fake['certificate']['requirement_sha256']=fake['descriptor']['requirement_sha256'];fake['certificate_sha256']=dig(fake['certificate'])
    fr=run_query(reg,edited,fake);assert fr['cache']['status']=='rejected-stale-certificate' and fr['verdict']=='REFUTED'
    fake=clone_json(change);fake['certificate']=clone_json(fixed['certificate']);fake['certificate']['requirement_sha256']=fake['descriptor']['requirement_sha256'];fake['certificate_sha256']=dig(fake['certificate'])
    fc=run_query(reg,changed,fake);assert fc['cache']['status']=='rejected-stale-certificate' and fc['verdict']=='REFUTED'
    fake=clone_json(fixed);fake['certificate']['ir']['frame_fields']=['amount_percent'];fake['certificate_sha256']=dig(fake['certificate'])
    ff=run_query(reg,qs[0],fake);assert ff['cache']['status']=='rejected-stale-certificate'
    fake=clone_json(drop);fake['certificate']['relation']['frame_points_per_representative']=255;fake['certificate_sha256']=dig(fake['certificate'])
    fm=run_query(reg,qs[3],fake);assert fm['cache']['status']=='rejected-stale-certificate' and fm['verdict']=='REFUTED'
    fake=clone_json(drop);fake['certificate']['counterexample']['pre']['amount_percent']=99;fake['certificate_sha256']=dig(fake['certificate'])
    fw=run_query(reg,qs[3],fake);assert fw['cache']['status']=='rejected-stale-certificate' and fw['verdict']=='REFUTED'
    # Query budget and frame policy guards never silently shrink comparison domain.
    under=clone_json(qs[0]);under['budget']['representatives']=15;u=run_query(reg,under);assert u['verdict']=='UNKNOWN'
    under['budget']={'representatives':16,'finite_points':4095};funder=run_query(reg,under);assert funder['verdict']=='UNKNOWN'
    wrong=clone_json(qs[-1]);wrong['inline_requirement']['post']['amount_percent']=['lit',False];w=run_query(reg,wrong);assert w['verdict']=='UNKNOWN'
    pin=clone_json(qs[0]);pin['source_sha256']='0'*64;s=run_query(reg,pin,fixed);assert s['verdict']=='UNKNOWN'
    try:run_manifest(reg,{'format':manifest['format'],'queries':[qs[0],qs[0]]});raise AssertionError('duplicate IDs accepted')
    except Blocked:pass
    # A malicious stale certificate can't replace the registered adapter identity
    # or a different method name even with copied query key.
    fake=clone_json(fixed);fake['descriptor']['adapter_identity']['rust']='0'*64
    ca=run_query(reg,qs[0],fake);assert ca['cache']['status']=='rejected-stale-certificate'
    return {'manifest_result':got,'cache_replay':reused,'same_ir_source_facet':facet,'changed_source':edit,'changed_contract':change,'forged_stale_source':fr,'forged_stale_contract':fc,'forged_frame':ff,'forged_multiplicity':fm,'forged_witness':fw,'under_rep_budget':u,'under_full_budget':funder,'wrong_frame_contract':w,'wrong_source_pin':s,'duplicate_id_rejected':True,'adapter_identity_collision':ca}
def clone_json(x):return json.loads(json.dumps(x))
def brief(result):
    if 'baseline'in result:
        return {'rust':brief(result['rust']['manifest_result']),'cpp':brief(result['cpp']['manifest_result']),'effect':brief(result['effect']['manifest_result']),'wave':brief(result['wave']['manifest_result']),'bounded_direct_enumeration':result['wave']['bounded_direct_enumeration'],'baseline':brief(result['baseline']),'changed':brief(result['changed']),'tests':result['tests'],
                'malformed_requirements_rejected':result['malformed_requirements_rejected']}
    return {'summary':result['summary'],'queries':[{
        'id':r['query_id'],'verdict':r['verdict'],'method':r.get('selected_method'),'coverage':r.get('coverage'),
        'source_sha':r.get('descriptor',{}).get('source',{}).get('source_sha256'),
        'requirement_sha':r.get('descriptor',{}).get('requirement_sha256'),'cache':r['cache']['status'],'reason':r.get('reason'),'effect_scope':r.get('effect_result',{}).get('scope'),'effect_cut':r.get('premises',{}).get('declared_observation_cut')
        } for r in result['records']]}
if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--manifest',default=str(W/'manifest.json'));ap.add_argument('--cache');ap.add_argument('--self-test',action='store_true');ap.add_argument('--summary',action='store_true');ap.add_argument('--session-manifest');ap.add_argument('--session-self-test',action='store_true');args=ap.parse_args()
    reg=Registry()
    if args.session_manifest or args.session_self_test:
        require(not args.cache and not args.self_test,'session is in-process; no persisted cache or mixed self-test')
        session=load_code(W/'session_api.py','8f8694bd7e432a74c55b2e7fb44d331a095ab0cc465719c0232cf1fa97686b57')
        api=session['API'](reg,run_query);manifest=json.loads(Path(args.session_manifest or W/'session-manifest.json').read_text())
        result=session['tests'](api,manifest) if args.session_self_test else session['run'](api,manifest)
        print(json.dumps(session['brief'](result) if args.summary else result,ensure_ascii=False,indent=2));sys.exit(0)
    manifest=json.loads(Path(args.manifest).read_text())
    cache=json.loads(Path(args.cache).read_text()) if args.cache else None
    result=tests(reg,manifest) if args.self_test else run_manifest(reg,manifest,cache)
    print(json.dumps(brief(result) if args.summary else result,ensure_ascii=False,indent=2))
