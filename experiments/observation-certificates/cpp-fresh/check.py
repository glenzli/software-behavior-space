"""Fresh automatic Clang C++20 lowering of one exact Shadow primitive helper.
No application compile, no executable, no network; only private tiny syntax/constant evaluation."""
import hashlib,itertools,json,re,subprocess,tempfile,os
from pathlib import Path
W=Path(__file__).resolve().parent;REPO=Path.home()/'lab/shadow';FILE='apps/desktop/src/edit_preview_contract.hpp'
REV='cbc18af56eeef1a584e92fabc4081fe6d8af2423';BLOB='040a12300b347fe250294b89470108d8cfe5692e'
FIX='bf8d6265254477addb88256493fe02b4b53f9e7dc760f86c05394a2839f194a2';LIVE='6838e1cf54a05c396ec044a948f6ead1ec4604b9a5c537905e8f2848867e4b7b'
ENTRY='edit_detail_admits_idle_warmup';PARAMS=['raw_ai_denoise_present','raw_ai_denoise_enabled','raw_ai_denoise_bypassed']
sha=lambda b:hashlib.sha256(b).hexdigest()
dig=lambda v:sha(json.dumps(v,sort_keys=True,separators=(',',':')).encode())
class Unknown(ValueError):pass
def need(x,msg):
    if not x:raise Unknown(msg)
def git(*args):return subprocess.check_output(['git','--no-replace-objects','-C',str(REPO),*args],env={**os.environ,'GIT_NO_LAZY_FETCH':'1','GIT_OPTIONAL_LOCKS':'0','GIT_TERMINAL_PROMPT':'0'},timeout=5)
def span(raw):
    # Deliberately tiny extraction boundary: exact uniquely named header declaration
    # from frozen bytes, containing one compound body and no preprocessor tokens.
    ms=list(re.finditer(rb'^\[\[nodiscard\]\] constexpr bool '+ENTRY.encode()+rb'\([^{}#]*\) noexcept \{[^{}#]*\n\}',raw,re.M))
    need(len(ms)==1,'cannot isolate unique restricted declaration')
    m=ms[0];return m.group(),[raw[:m.start()].count(b'\n')+1,raw[:m.end()].count(b'\n')+1]
def ast_compile(src,td,dump=True):
    p=Path(td)/'helper.cpp';p.write_bytes(src+b'\n')
    args=['/usr/bin/clang++','-std=c++20','-pedantic-errors','-fsyntax-only','-fno-color-diagnostics','-ferror-limit=2']
    if dump:args+=['-Xclang','-ast-dump=json']
    r=subprocess.run(args+[str(p)],capture_output=True,timeout=8,env={**os.environ,'TMPDIR':str(td)})
    need(r.returncode==0,'Clang isolated syntax/constant evaluation rejected source')
    return json.loads(r.stdout) if dump else None
def source_range(n,src):
    r=n['range'];a,b=r['begin'],r['end']
    need('offset'in a and 'offset'in b and 'tokLen'in b and not any(x in a or x in b for x in ('spellingLoc','expansionLoc','includedFrom')),'nonlocal or macro source span')
    lo,hi=a['offset'],b['offset']+b['tokLen'];need(0<=lo<hi<=len(src),'AST span outside exact source')
    return [lo,hi]
def lower(ast,src):
    fns=[x for x in ast['inner'] if x.get('kind')=='FunctionDecl']
    need(len(fns)==1,'multiple function candidates');f=fns[0]
    need(f['name']==ENTRY and f.get('constexpr') is True and f['type']['qualType']=='bool (const bool, const bool, const bool) noexcept','unsupported function type')
    a=f['inner'];need([x['kind'] for x in a]==['ParmVarDecl']*3+['CompoundStmt','WarnUnusedResultAttr'],'unsupported declaration children')
    need([x['name'] for x in a[:3]]==PARAMS and all(x['type']['qualType']=='const bool' and not x.get('inner') for x in a[:3]),'parameter binding')
    ids={x['id']:x['name'] for x in a[:3]};body=a[3]['inner']
    need(len(body)==1 and body[0]['kind']=='ReturnStmt' and len(body[0]['inner'])==1,'not single side-effect-free return')
    def go(n):
        k=n['kind'];ch=n.get('inner',[]);t=n['type']['qualType'];sp=source_range(n,src)
        if k=='DeclRefExpr':
            d=n['referencedDecl'];need(d['id']in ids and d['kind']=='ParmVarDecl' and ids[d['id']]==d['name'] and t=='const bool' and not ch,'non-parameter reference')
            need(src[sp[0]:sp[1]].decode()==d['name'],'source reference span')
            return ['var',d['name']],{'kind':k,'span':sp,'name':d['name'],'type':t,'children':[]}
        need(t=='bool','non-bool conversion/operator')
        if k=='ImplicitCastExpr':need(n['castKind']=='LValueToRValue' and len(ch)==1 and ch[0]['kind']=='DeclRefExpr','unsupported cast');e,c=go(ch[0]);return e,{'kind':k,'span':sp,'type':t,'children':[c]}
        if k=='ParenExpr':need(len(ch)==1,'parenthesis arity');e,c=go(ch[0]);return e,{'kind':k,'span':sp,'type':t,'children':[c]}
        if k=='CXXBoolLiteralExpr':need(not ch and type(n['value'])is bool,'literal');return ['lit',n['value']],{'kind':k,'span':sp,'type':t,'value':n['value'],'children':[]}
        if k=='UnaryOperator':need(n['opcode']=='!' and len(ch)==1 and not n.get('isPostfix'),'unsupported unary');op='not'
        elif k=='BinaryOperator':need(n['opcode'] in ('&&','||','==','!=') and len(ch)==2,'unsupported binary');op={'&&':'and','||':'or','==':'eq','!=':'ne'}[n['opcode']]
        else:raise Unknown('unsupported AST node '+k)
        children=[go(x) for x in ch]
        return [op,*[x[0] for x in children]],{'kind':k,'span':sp,'type':t,'opcode':n['opcode'],'children':[x[1] for x in children]}
    expr,cert=go(body[0]['inner'][0]);return {'params':{k:'bool' for k in PARAMS},'result':'bool','effects':[],'expr':expr},cert
def evaluate(e,x):
    op,*a=e
    if op=='var':return x[a[0]]
    if op=='lit':return a[0]
    if op=='not':return not evaluate(a[0],x)
    if op=='and':return evaluate(a[0],x) and evaluate(a[1],x)
    if op=='or':return evaluate(a[0],x) or evaluate(a[1],x)
    if op=='eq':return evaluate(a[0],x)==evaluate(a[1],x)
    if op=='ne':return evaluate(a[0],x)!=evaluate(a[1],x)
    raise Unknown('unsupported neutral expression')
def compile_contract(r):
    need(set(r)=={'format','params','requires','deny_when','otherwise','observe'} and r['format']=='sbs.boolean-deny-pattern/1' and r['params']==PARAMS and r['requires']=='all exact bool assignments' and r['otherwise'] is True and r['observe']=='return','unsupported contract schema')
    need(isinstance(r['deny_when'],dict) and set(r['deny_when'])==set(PARAMS) and all(type(v)is bool for v in r['deny_when'].values()),'deny pattern must cover exact typed parameters')
    return lambda x:not all(x[k] is v for k,v in r['deny_when'].items())
REQ=json.loads((W/'requirement.json').read_bytes())
contract=compile_contract(REQ)
def check_relation(src,ir,td):
    rows=[];asserts=[]
    for v in itertools.product((False,True),repeat=3):
        x=dict(zip(PARAMS,v));a=evaluate(ir['expr'],x);c=contract(x)
        need(type(a)is bool,'nonbool output')
        rows.append({'input':x,'actual':a,'allowed':c})
        args=','.join('true' if y else 'false' for y in v)
        asserts.append('static_assert('+ENTRY+'('+args+') == '+('true' if a else 'false')+');')
    # Independent semantic validation: original isolated C++ source compiled
    # in constant-evaluation context at every exact typed input, not executing
    # lowered code or native application. Mismatched lowering fails compilation.
    ast_compile(src+b'\n'+('\n'.join(asserts)).encode(),td,False)
    bad=[r for r in rows if r['actual']!=r['allowed']]
    pairs={str(int(r['actual']))+str(int(r['allowed'])):0 for r in rows}
    for r in rows:pairs[str(int(r['actual']))+str(int(r['allowed']))]+=1
    return {'verdict':'REFUTED' if bad else 'PROVED','coverage':8,'compiler_constexpr_rows':8,'relation':rows,'paired_classes':pairs,'counterexample':bad[0] if bad else None}
def pipeline(src,identity,td):
    ir,tree=lower(ast_compile(src,td),src)
    return {'source_identity':identity,'source_sha256':sha(src),'ir':ir,'ir_sha256':dig(ir),'ast_certificate':tree,'ast_certificate_sha256':dig(tree),'contract_sha256':dig(REQ),'result':check_relation(src,ir,td)}
def verify(src,identity,cert,td):
    need(cert==pipeline(src,identity,td),'stale/forged certificate or changed source/IR/contract')
def main():
    need(git('rev-parse',REV+':'+FILE).decode().strip()==BLOB,'wrong fixed blob')
    fixed=git('show',REV+':'+FILE);live=(REPO/FILE).read_bytes();head=git('show','HEAD:'+FILE)
    need(sha(fixed)==FIX and head==fixed,'fixed/head source binding changed')
    need(sha(live)==LIVE,'live source pin changed; refresh explicit source identity')
    original,fl=span(fixed);fresh,ll=span(live);need(original==fresh,'fresh live function differs unexpectedly in this experiment')
    fi={'facet':'fixed','revision':REV,'blob':BLOB,'file_sha256':sha(fixed),'lines':fl};li={'facet':'live-isolated','head_revision':git('rev-parse','HEAD').decode().strip(),'file_sha256':sha(live),'lines':ll}
    variants={'original':original,'fresh_live':fresh,'drop_bypass':original.replace(b' || raw_ai_denoise_bypassed',b''),'demorgan':original.replace(b'!raw_ai_denoise_present || !raw_ai_denoise_enabled || raw_ai_denoise_bypassed',b'!(raw_ai_denoise_present && raw_ai_denoise_enabled && !raw_ai_denoise_bypassed)')}
    rr={}
    with tempfile.TemporaryDirectory(prefix='sbs-cpp-syntax-',dir=W) as td:
        for k,s in variants.items():
            ident=fi if k=='original' else li if k=='fresh_live' else {'facet':'controlled private edit','parent_source_sha256':sha(original),'edit':k}
            rr[k]=pipeline(s,ident,td)
        need(rr['original']['result']['verdict']==rr['fresh_live']['result']['verdict']==rr['demorgan']['result']['verdict']=='PROVED','original/semantic equivalent unexpectedly failed')
        need(rr['drop_bypass']['result']['verdict']=='REFUTED','mutation not detected')
        need(rr['original']['ir_sha256']==rr['fresh_live']['ir_sha256'] and rr['original']['source_identity']!=rr['fresh_live']['source_identity'],'fresh source proof not distinguished')
        need(rr['original']['ir_sha256']!=rr['demorgan']['ir_sha256'],'semantic equivalent edit not independently relowered')
        errors={}
        def reject(name,fn):
            try:fn()
            except Unknown as e:errors[name]=str(e)
            else:raise AssertionError('accepted invalid '+name)
        reject('stale_fixed_as_live',lambda:verify(fresh,li,rr['original'],td))
        reject('stale_original_after_mutation',lambda:verify(variants['drop_bypass'],rr['drop_bypass']['source_identity'],rr['original'],td))
        fake=json.loads(json.dumps(rr['original']));fake['ir']['expr']=['lit',True];fake['ir_sha256']=dig(fake['ir'])
        reject('forged_ir',lambda:verify(original,fi,fake,td))
        fake_ir={'expr':['lit',True]};reject('compiler_rejects_wrong_truth_table',lambda:check_relation(original,fake_ir,td))
        reject('unsupported_contract',lambda:compile_contract(REQ|{'external_effect':'unknown'}))
        for k,s in {'bitwise':original.replace(b' || ',b' | '),'integer_cast':original.replace(b'!raw_ai_denoise_present',b'static_cast<int>(raw_ai_denoise_present) != 1'),'recursive_call':original.replace(b'!raw_ai_denoise_present',ENTRY.encode()+b'(false, false, false)'),'multiple_statements':original.replace(b'    return',b'    bool tmp = true;\n    return')}.items():
            reject(k,lambda s=s:pipeline(s,{'facet':'unsupported control'},td))
    return {'compiler':subprocess.check_output(['/usr/bin/clang++','--version'],text=True).splitlines()[0],'file':FILE,'fixed_live_source_changed':sha(fixed)!=sha(live),'isolated_source_unchanged':original==fresh,'variants':rr,'negative_controls':errors,'limitations':'exact isolated source fragment only, no full TU preprocessing or app runtime; compiler syntax/constexpr only; declared bool parameter domain'}
if __name__=='__main__':print(json.dumps(main(),indent=2,sort_keys=True))
