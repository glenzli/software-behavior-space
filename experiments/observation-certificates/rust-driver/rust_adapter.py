"""Fresh Rust owned-record frame capability; reuses accepted Round15 MIR/semantic checker."""
import hashlib,json,runpy,tempfile,subprocess
from pathlib import Path
W=Path(__file__).resolve().parent
BASE=Path.home()/'lab/code-formalization/experiments/observation-certificates/rust-fresh'
H={'check.py':'316849ff8a679d7e0cf316896d97bf7f7bb59474bc068194692234e9aa0199bf','requirement.json':'147c6a48d0067515d5a57daccedef3f0623465195ff8e8b6700210bb7bff3916','results.json':'a8814cec619f3228d22ff07b61e0b891049f04ca0a15112196e30488539c5915'}
sha=lambda b:hashlib.sha256(b).hexdigest()
dig=lambda v:sha(json.dumps(v,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode())
def need(x,m):
    if not x:raise ValueError(m)
def fixed(f):
    b=(BASE/f).read_bytes();need(sha(b)==H[f],'Rust registered artifact changed: '+f);return b
def source(id):
    fixed('check.py');req=json.loads(fixed('requirement.json'));prior=json.loads(fixed('results.json'))
    ck=runpy.run_path(str(BASE/'check.py'),run_name='sealed_rust')
    version=subprocess.check_output([ck['RUST'],'--version'],text=True,timeout=5).strip()
    need(version==ck['VERSION']==prior['compiler'],'Rust compiler version changed')
    rev,fp,repo=ck['REV'],ck['FILE'],ck['REPO']
    raw=ck['git']('show',rev+':'+fp)
    need(sha(raw)==ck['PIN'] and ck['git']('rev-parse',rev+':'+fp).decode().strip()==ck['BLOB'],'fixed Rust source pin mismatch')
    facet={'facet':'historical-fixed','revision':rev,'blob':ck['BLOB'],'file_sha256':sha(raw)}
    if id=='rust-shadow-live':
        raw=(repo/fp).read_bytes();need(sha(raw)==ck['PIN'],'live Rust source drift; refresh exact typed scope')
        facet={'facet':'live-isolated','head_revision':ck['git']('rev-parse','HEAD').decode().strip(),'file_sha256':sha(raw)}
    with tempfile.TemporaryDirectory(prefix='sbs-rust-query-',dir=W) as td:
        decl,method,sp=ck['source'](raw,td)
        base=sha(method)
        if id not in ('rust-shadow-fixed','rust-shadow-live'):
            edits={'rust-shadow-reorder':(b'self.bypassed = false;\n            self.enabled = false;',b'self.enabled = false;\n            self.bypassed = false;'),
                   'rust-shadow-drop-enabled':(b'            self.enabled = false;\n',b''),
                   'rust-shadow-unsupported':(b'        self.present = present;',b'        self.amount_percent = 0;\n        self.present = present;')}
            need(id in edits,'unregistered controlled Rust edit')
            a,b=edits[id];need(method.count(a)==1,'controlled source edit binding failed')
            method=method.replace(a,b)
            facet={'facet':'controlled-private-edit','parent_revision':rev,'parent_file_sha256':sha(raw),'parent_method_sha256':base,'edit':id}
        text=ck['mir'](decl,method,td);ir=ck['lower'](text)
    ident={'source_id':id,'language':'Rust1.96','source_sha256':sha(method),'ir_sha256':dig(ir),'accepted_source_artifact_sha256':H['results.json'],
           'source_detail':rev+':'+fp,'source_evidence':'real source storage syn AST + fresh exact isolated method compiler runtime MIR, no full crate/serde/app semantics',
           'domain_sha256':dig({'record':ir['record'],'enum':ir['enum'],'action':ir['action']}),'source_facet':facet,'source_storage':sp,
           'runtime_mir_sha256':sha(text.encode()),'projection_sha256':sha(decl),'compiler':version,'parser_sha256':ck['PARSER_SHA'],
           'source_checker_sha256':H['check.py'],'standard_requirement_artifact_sha256':H['requirement.json']}
    return {'ir':ir,'family':'rust-owned-frame','source_id':id,'identity':ident,'full_points':4096,'decl':decl,'method':method,'runtime_mir':text,'checker':ck,'standard_requirement':req}
def requirement(m,r):
    # Reuse actual checked typed contract grammar, including explicit field frames.
    return m['checker']['compile_req'](r)
def frame_policy(m,r,budget):
    ck=m['checker'];requirement(m,r)
    # Re-derive frame from complete, strictly parsed runtime MIR rather than a
    # list of claimed irrelevant fields. Exact type grammar prevents Boolean
    # requirements from reading non-Boolean fields.
    ir=ck['lower'](m['runtime_mir'])
    need(ir==m['ir'] and ir['frame_fields']==['model','amount_percent'],'wrong frame or typed MIR')
    need(all(r['post'][k]==['pre',k] for k in ir['frame_fields']),'contract does not preserve frame')
    need(budget['representatives']>=16,'Rust frame representative budget exceeded')
    need(budget['finite_points']>=4096,'Rust full IR validation budget exceeded')
    return {'full_points':4096,'estimated_representatives':16,'frame_multiplicity':256,'frame_fields':ir['frame_fields'],
            'selection_rule':'strict typed owned frame, exact support multiplicity, complete finite IR comparator required by current acceptance scope'}
def relation(m,r,ir):
    with tempfile.TemporaryDirectory(prefix='sbs-rust-proof-',dir=W) as td:
        return m['checker']['check_relation'](m['decl'],m['method'],ir,r,td)
def proof(m,r):
    rel=relation(m,r,m['ir'])
    return {'verdict':rel['verdict'],'source_identity_sha256':dig(m['identity']),'requirement_sha256':dig(r),
            'runtime_mir':m['runtime_mir'],'ir':m['ir'],'relation':rel,'counterexample':rel['counterexample']}
def verify(m,r,c,budget):
    need(set(c)=={'verdict','source_identity_sha256','requirement_sha256','runtime_mir','ir','relation','counterexample'},'Rust certificate shape')
    need(c['source_identity_sha256']==dig(m['identity']) and c['requirement_sha256']==dig(r),'stale Rust source/contract binding')
    need(c['runtime_mir']==m['runtime_mir'] and c['ir']==m['ir'],'Rust certificate MIR/IR differs from fresh compiler source')
    policy=frame_policy(m,r,budget)
    rel=relation(m,r,c['ir']) # full independent comparer + compiler assertions each cache hit
    need(rel==c['relation'] and c['verdict']==rel['verdict'] and c['counterexample']==rel['counterexample'],'Rust certificate count/frame/verdict/witness mismatch')
    need(rel['checked_support_representatives']==policy['estimated_representatives'] and rel['full_structural_points']==policy['full_points'] and rel['frame_points_per_representative']==policy['frame_multiplicity'],'Rust frame coverage mismatch')
    return {'full_points':rel['full_structural_points'],'checked_representatives':rel['checked_support_representatives'],'points_per_representative':rel['frame_points_per_representative'],
            'direct_ir_validation_points':rel['direct_ir_enumeration'],'compiler_constexpr_rows':rel['compiler_constexpr_rows'],'counts':rel['counts'],
            'coverage_kind':'exact owned record frame quotient plus full IR comparator and bounded Rust constexpr check'}
