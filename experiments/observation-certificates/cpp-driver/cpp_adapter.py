"""Actual fresh isolated C++ source lowering capability; reuses Round13 proof checker."""
import hashlib,json,runpy,tempfile,types,subprocess
from pathlib import Path
W=Path(__file__).resolve().parent
BASE=Path.home()/'lab/code-formalization/experiments/observation-certificates/cpp-fresh'
H={'check.py':'98f09bd4dfefb861f25246f6111ff2d9f4cb3c71c2dde0448821c1b6693b2ed5','requirement.json':'162e6e2170edbbf7818be79e2e2e50e563b13c0a5ab2e819d64af514de2a6016','results.json':'2b40593392a510d303c1142ac54a1f6e0d1c8a03d49d1fdc0b85187fc9c058d5'}
sha=lambda b:hashlib.sha256(b).hexdigest()
dig=lambda v:sha(json.dumps(v,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode())
def need(x,m):
    if not x:raise ValueError(m)
def fixed(f):
    b=(BASE/f).read_bytes();need(sha(b)==H[f],'C++ registered prior artifact changed: '+f);return b
def source(id):
    fixed('check.py');r=json.loads(fixed('requirement.json'));prior=json.loads(fixed('results.json'))
    ck=runpy.run_path(str(BASE/'check.py'),run_name='sealed_cpp')
    compiler=subprocess.check_output(['/usr/bin/clang++','--version'],text=True,timeout=5).splitlines()[0]
    need(compiler==prior['compiler'],'C++ compiler identity changed; refresh source/semantic checker evidence')
    # Exact historical immutable binding from the pre-existing read-only source getter.
    rev,fp,repo=ck['REV'],ck['FILE'],ck['REPO'];raw=ck['git']('show',rev+':'+fp)
    need(sha(raw)==ck['FIX'] and ck['git']('rev-parse',rev+':'+fp).decode().strip()==ck['BLOB'],'fixed C++ source pin mismatch')
    src,lines=ck['span'](raw);base_sha=sha(src)
    identity={'facet':'fixed','revision':rev,'blob':ck['BLOB'],'file_sha256':sha(raw),'lines':lines}
    if id=='cpp-shadow-live':
        live=(repo/fp).read_bytes()
        need(sha(live)==ck['LIVE'],'live C++ header drift; new exact source review required')
        src,lines=ck['span'](live)
        # Exact local spelling rechecked independently of the nearby whole-header changes.
        need(sha(src)==base_sha,'live declaration changed outside reviewed scope')
        identity={'facet':'live-isolated','head_revision':ck['git']('rev-parse','HEAD').decode().strip(),'file_sha256':sha(live),'lines':lines}
    elif id!='cpp-shadow-fixed':
        changes={'cpp-shadow-drop-bypass':(b' || raw_ai_denoise_bypassed',b''),
                 'cpp-shadow-demorgan':(b'!raw_ai_denoise_present || !raw_ai_denoise_enabled || raw_ai_denoise_bypassed',b'!(raw_ai_denoise_present && raw_ai_denoise_enabled && !raw_ai_denoise_bypassed)'),
                 'cpp-shadow-unsupported':(b' || ',b' | ')}
        need(id in changes,'unregistered C++ controlled source edit');old,new=changes[id];need(old in src,'mutation source binding failed')
        src=src.replace(old,new);identity={'facet':'controlled-private-edit','parent_source_sha256':base_sha,'edit':id,'parent_revision':rev}
    # Re-lower every query; no reliance on archived IR digest as proof.
    with tempfile.TemporaryDirectory(prefix='sbs-cpp-query-',dir=W) as td:
        ir,tree=ck['lower'](ck['ast_compile'](src,td),src)
    ident={'source_id':id,'language':'C++20','source_sha256':sha(src),'ir_sha256':dig(ir),'accepted_source_artifact_sha256':H['results.json'],
           'source_detail':rev+':'+fp,'source_evidence':'actual freshly lowered isolated declaration; independent constexpr checks over complete bool domain; no full TU/app semantics',
           'domain_sha256':dig({'params':ir['params'],'result':'bool'}),'source_facet':identity,'ast_certificate_sha256':dig(tree),'compiler':compiler,
           'source_checker_sha256':H['check.py'],'standard_requirement_artifact_sha256':H['requirement.json']}
    return {'ir':ir,'family':'cpp-pure-constexpr','source_id':id,'identity':ident,'full_points':8,'src':src,'ast_certificate':tree,'checker':ck,'standard_requirement':r}
def requirement(m,r):
    # Exact previously admitted requirement grammar, compiled afresh.
    return m['checker']['compile_contract'](r)
def check_relation(m,r,ir):
    ck=m['checker'];contract=ck['compile_contract'](r)
    # Bind the sealed check_relation's one explicit independent contract callback
    # in a fresh globals map; no mutation to archived code or concurrent registry.
    f=ck['check_relation'];bound=types.FunctionType(f.__code__,f.__globals__|{'contract':contract},f.__name__,f.__defaults__,f.__closure__)
    with tempfile.TemporaryDirectory(prefix='sbs-cpp-proof-',dir=W) as td:return bound(m['src'],ir,td)
def proof(m,r):
    rel=check_relation(m,r,m['ir'])
    return {'verdict':rel['verdict'],'source_identity_sha256':dig(m['identity']),'requirement_sha256':dig(r),
            'ir':m['ir'],'ast_certificate':m['ast_certificate'],'relation':rel,'counterexample':rel['counterexample']}
def verify(m,r,c,b):
    need(set(c)=={'verdict','source_identity_sha256','requirement_sha256','ir','ast_certificate','relation','counterexample'},'C++ certificate shape')
    need(c['source_identity_sha256']==dig(m['identity']) and c['requirement_sha256']==dig(r),'stale C++ source/contract binding')
    need(c['ir']==m['ir'] and c['ast_certificate']==m['ast_certificate'],'C++ certificate AST/IR differs from fresh source lowering')
    need(b>=8,'C++ exact finite budget exceeded')
    # Independent compiler check is rerun for certificate, including cache hits.
    rel=check_relation(m,r,c['ir'])
    need(c['relation']==rel and c['verdict']==rel['verdict'] and c['counterexample']==rel['counterexample'],'C++ certificate relation/verdict mismatch')
    return {'full_points':8,'checked_representatives':8,'compiler_constexpr_rows':rel['compiler_constexpr_rows'],'paired_classes':rel['paired_classes'],'coverage_kind':'exact isolated source bool product domain, no native executable'}
