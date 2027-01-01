"""Actual Rust compiler-MIR lowering of one isolated owned-value state transition."""
import hashlib,itertools,json,re,subprocess,tempfile,os
from pathlib import Path
W=Path(__file__).resolve().parent;REPO=Path.home()/'lab/shadow';FILE='crates/shadow-domain/src/recipe/raw_foundation_denoise.rs'
REV='cbc18af56eeef1a584e92fabc4081fe6d8af2423';BLOB='c2ebaa6b7906cc84b0dd2370c895733844be75cb';PIN='f151dd4a960c2879a9abb07b1143e15372155014611c97a929c8a645a8017177'
PARSER=Path.home()/'lab/code-formalization/runs/compile/rust/syntax-6VpxuZ/target/debug/sbs-syn-front-end'
PARSER_SHA='4020d50cd1b4ee1ab078bfcfbbc1c0b82a897cbe499efc67d5fe764719982fc7'
RUST=Path.home()/'.rustup/toolchains/1.96.0-aarch64-apple-darwin/bin/rustc';VERSION='rustc 1.96.0 (ac68faa20 2026-05-25)'
REC='RawFoundationDenoise';MODEL='RawFoundationDenoiseModel';VAR='RawNindPublicBayerRelease5_6_0'
FIELDS=['present','bypassed','enabled','model','amount_percent'];TYPES=['bool','bool','bool',MODEL,'u8']
sha=lambda b:hashlib.sha256(b).hexdigest()
dig=lambda v:sha(json.dumps(v,sort_keys=True,separators=(',',':')).encode())
class Unknown(ValueError):pass
def need(x,msg):
    if not x:raise Unknown(msg)
def git(*args):return subprocess.check_output(['git','--no-replace-objects','-C',str(REPO),*args],env={**os.environ,'GIT_NO_LAZY_FETCH':'1','GIT_OPTIONAL_LOCKS':'0','GIT_TERMINAL_PROMPT':'0'},timeout=5)
def run(args,td):
    cp=subprocess.run(['nice','-n','12',*map(str,args)],cwd=td,capture_output=True,timeout=15,env={**os.environ,'TMPDIR':str(td)})
    need(cp.returncode==0,'isolated Rust parser/compiler refused source/semantic assertion')
    return cp.stdout
def source(raw,td):
    need(sha(PARSER.read_bytes())==PARSER_SHA,'installed local syn parser identity mismatch')
    f=Path(td)/'exact-source.rs';f.write_bytes(raw)
    ast=json.loads(run([PARSER,f,'with_present'],td))
    storage={s['name']:s for s in ast['storage']}
    rec=storage[REC];model=storage[MODEL]
    need(rec['kind']=='struct' and [(x['name'],x['type']) for x in rec['fields']]==list(zip(FIELDS,TYPES)),'unsupported record fields/type/order')
    need(model['kind']=='enum' and len(model['variants'])==1 and model['variants'][0]['name']==VAR and not model['variants'][0]['fields'],'unsupported model enum shape')
    # Original method is uniquely located within exact source; compiler parses/types
    # its byte-exact body. Syn's prior adapter cannot emit impl-method assignments;
    # do not call this method AST. Only storage comes from syn output.
    ms=list(re.finditer(rb'^    #\[must_use\]\n    pub const fn with_present\(mut self, present: bool\) -> Self \{.*?^    \}',raw,re.M|re.S))
    need(len(ms)==1,'cannot isolate unique exact method')
    m=ms[0];method=m.group();need(method.count(b'{')==method.count(b'}') and b'impl RawFoundationDenoise {' in raw[:m.start()],'method scope unsupported')
    need(not any(x in method for x in (b'//',b'/*',b'"',b"'",b'unsafe',b'await')),'unsupported isolated method token')
    # Keep actual field and variant identities. Serialization derives/attrs and
    # unrelated methods are deliberately not part of this owned-value projection.
    decl=('pub enum '+MODEL+' { '+VAR+' }\n'+'pub struct '+REC+' {\n'+''.join(f'    {k}: {t},\n' for k,t in zip(FIELDS,TYPES))+'}\n')
    # Copy derived for single pure scalar record/enum, matching actual source.
    need(b'#[derive(Debug, Copy, Clone, Eq, PartialEq, Hash, Serialize, Deserialize)]\npub struct '+REC.encode() in raw and b'#[derive(Debug, Default, Copy, Clone, Eq, PartialEq, Hash, Serialize, Deserialize)]' in raw,'source Copy/Clone declaration unsupported')
    decl=decl.replace('pub enum','#[derive(Clone, Copy)]\npub enum').replace('pub struct','#[derive(Clone, Copy)]\npub struct')
    return decl.encode(),method,{'source_sha256':sha(raw),'method_sha256':sha(method),'method_lines':[raw[:m.start()].count(b'\n')+1,raw[:m.end()].count(b'\n')+1],'storage_ast':{'record':rec,'model':model},'syn_projection_sha256':dig({'record':rec,'model':model})}
def isolate(decl,method):return decl+b'impl '+REC.encode()+b' {\n'+method+b'\n}\n'
def mir(decl,method,td):
    p=Path(td)/'probe.rs';p.write_bytes(isolate(decl,method))
    run([RUST,'--crate-name','sbs_probe','--crate-type','lib','--edition=2024','--emit=mir','-C','opt-level=0','-Awarnings','-o','probe.mir',p],td)
    raw=(Path(td)/'probe.mir').read_text()
    # Stable rustc human MIR format, not a public machine format. Pin version,
    # require exact shape, separate runtime function from CTFE duplicate.
    pat=r'(?m)^fn <impl at .*?>::with_present\(_1: RawFoundationDenoise, _2: bool\) -> RawFoundationDenoise \{\n(.*?)^\}'
    ms=list(re.finditer(pat,raw,re.M|re.S));need(len(ms)==2 and '// MIR FOR CTFE' in raw[ms[0].end():ms[1].start()],'runtime/CTFE MIR shape unsupported')
    return ms[0][1]
def lower(raw):
    header,sep,rest=raw.partition('    bb0: {\n');need(sep and header.strip()=='debug self => _1;\n    debug present => _2;\n    let mut _0: RawFoundationDenoise;','unexpected MIR params, locals, or owner effects')
    blocks={};remaining='    bb0: {\n'+rest
    for m in re.finditer(r'(?m)^    (bb\d+): \{\n(.*?)^    \}\n',remaining,re.M|re.S):
        name=m[1];need(name not in blocks,'duplicate block')
        stm=[];term=None
        for line in m[2].splitlines():
            l=line.strip()
            need(term is None,'instruction after terminator')
            f=re.fullmatch(r'\(_1\.([0-2]): bool\) = (copy _2|const true|const false);',l)
            if f:
                k=FIELDS[int(f[1])];v=['action','present'] if f[2]=='copy _2' else ['lit',f[2]=='const true'];stm.append(['set-owned-field',k,v]);continue
            if l=='_0 = copy _1;':stm.append(['return-owned-copy']);continue
            f=re.fullmatch(r'switchInt\(copy _2\) -> \[0: (bb\d+), otherwise: (bb\d+)\];',l)
            if f:term=['branch',['action','present'],f[2],f[1]];continue
            f=re.fullmatch(r'goto -> (bb\d+);',l)
            if f:term=['jump',f[1]];continue
            if l=='return;':term=['return'];continue
            raise Unknown('unsupported runtime MIR instruction: '+l)
        need(term is not None,'missing terminator')
        need(not any(x[0]=='return-owned-copy' for x in stm) or (stm[-1]==['return-owned-copy'] and term==['return'] and sum(x[0]=='return-owned-copy' for x in stm)==1),'invalid returned value path')
        need(term!=['return'] or stm and stm[-1]==['return-owned-copy'],'missing returned record')
        blocks[name]={'steps':stm,'term':term}
    stripped=re.sub(r'(?m)^    bb\d+: \{\n.*?^    \}\n','',remaining,flags=re.M|re.S)
    need(not stripped.strip() and len(blocks)<=8 and 'bb0'in blocks,'unaccounted or excessive MIR')
    visited=set()
    def walk(k,path):
        need(k in blocks and k not in path,'invalid or cyclic CFG');visited.add(k)
        t=blocks[k]['term']
        for v in t[2:] if t[0]=='branch' else t[1:] if t[0]=='jump' else []:walk(v,path|{k})
    walk('bb0',set());need(visited==set(blocks),'unreachable extra block')
    return {'record':dict(zip(FIELDS,TYPES)),'enum':{MODEL:[VAR]},'action':{'present':'bool'},'entry':'bb0','blocks':blocks,'effects':[],'frame_fields':['model','amount_percent']}
def evaluate(ir,pre,a):
    need(set(pre)==set(FIELDS) and all(type(pre[k])is bool for k in FIELDS[:3]) and pre['model']==VAR and type(pre['amount_percent'])is int and 0<=pre['amount_percent']<=255 and type(a)is bool,'outside exact typed input domain')
    post=pre.copy();k=ir['entry'];vis=set()
    while True:
        need(k not in vis,'loop');vis.add(k);b=ir['blocks'][k]
        for x in b['steps']:
            if x[0]=='set-owned-field':post[x[1]]=a if x[2][0]=='action' else x[2][1]
            else:need(x==['return-owned-copy'],'bad step')
        t=b['term']
        if t==['return']:return post
        k=t[2] if t[0]=='branch' and a else t[3] if t[0]=='branch' else t[1]
def compile_req(r):
    need(set(r)=={'format','record','fields','action','post','effects','domain'} and r['format']=='sbs-owned-record-action/1' and r['record']==REC and r['fields']==dict(zip(FIELDS,['bool','bool','bool',[VAR],'u8'])) and r['action']=={'present':'bool'} and r['effects']==[] and r['domain']=='all structural values of projected record and action, not only valid/deserializable Recipes' and set(r['post'])==set(FIELDS),'unsupported requirements domain/schema')
    def check(e):
        need(isinstance(e,list) and e,'contract expression')
        op,*x=e
        if op=='pre':need(len(x)==1 and x[0]in FIELDS,'pre field');return TYPES[FIELDS.index(x[0])]
        if op=='action':need(x==['present'],'action field');return 'bool'
        if op=='and':need(len(x)==2 and all(check(y)=='bool' for y in x),'and type');return 'bool'
        if op=='lit':need(len(x)==1 and type(x[0])is bool,'literal');return 'bool'
        raise Unknown('unsupported contract operator')
    need(all(check(r['post'][k])==t for k,t in zip(FIELDS,TYPES)),'post field type mismatch')
    need(all(r['post'][k]==['pre',k] for k in ('model','amount_percent')),'frame contract unsupported')
    def ev(e,p,a):
        op,*x=e
        if op=='pre':return p[x[0]]
        if op=='action':return a
        if op=='lit':return x[0]
        return ev(x[0],p,a) and ev(x[1],p,a)
    return lambda p,a:{k:ev(e,p,a) for k,e in r['post'].items()}
REQ=json.loads((W/'requirement.json').read_bytes())
def rust_val(v):return 'true' if v is True else 'false' if v is False else str(v)
def rows(amounts):
    for vs in itertools.product((False,True),repeat=4):
        for n in amounts:yield dict(zip(FIELDS,(*vs[:3],VAR,n))),vs[3]
def check_relation(decl,method,ir,r,td):
    contract=compile_req(r);bad=[];counts={'equal':0,'different':0};reps=[]
    # The lowered MIR grammar never reads/writes model or amount. The contract
    # has the same explicit frames, and bool-typed post expressions cannot read
    # those nonbool fields. Thus comparison truth factors through the 4 bools.
    reduced={'equal':0,'different':0}
    for p,a in rows([0]):
        ok=evaluate(ir,p,a)==contract(p,a);reduced['equal' if ok else 'different']+=256
    canonical_pre=dict(zip(FIELDS,[True,False,True,VAR,100]))
    actual,expected=evaluate(ir,canonical_pre,False),contract(canonical_pre,False)
    if actual!=expected:bad=[{'pre':canonical_pre,'action':False,'actual':actual,'required':expected}]
    for p,a in rows(range(256)):
        x=evaluate(ir,p,a);y=contract(p,a);ok=x==y;counts['equal' if ok else 'different']+=1
        if not ok and not bad:bad=[{'pre':p,'action':a,'actual':x,'required':y}]
    need(counts==reduced,'full direct enumeration disagrees with frame quotient')
    # Structural MIR has no instruction reading/writing non-boolean fields;
    # full finite IR comparison above; independent Rust const assertions check
    # all 16 bool combinations at four amounts (not 4096 compiler executions).
    for p,a in rows([0,1,100,255]):
        v=evaluate(ir,p,a)
        args=', '.join(k+': '+(MODEL+'::'+VAR if k=='model' else rust_val(p[k])) for k in FIELDS)
        check=' && '.join('matches!(o.model, '+MODEL+'::'+VAR+')' if k=='model' else 'o.'+k+' == '+rust_val(v[k]) for k in FIELDS)
        reps.append('const _: () = { let o = '+REC+'{'+args+'}.with_present('+rust_val(a)+'); assert!('+check+'); };')
    p=Path(td)/'truth.rs';p.write_bytes(isolate(decl,method)+('\n'.join(reps)+'\n').encode())
    run([RUST,'--crate-name','sbs_truth','--crate-type','lib','--edition=2024','--emit=metadata','-Awarnings','-o','truth.rmeta',p],td)
    return {'verdict':'REFUTED' if bad else 'PROVED','full_structural_points':4096,'checked_support_representatives':16,'frame_points_per_representative':256,'direct_ir_enumeration':sum(counts.values()),'compiler_constexpr_rows':len(reps),'counts':counts,'frame_quotient_counts':reduced,'counterexample':bad[0] if bad else None}
def pipeline(decl,method,identity,r,td):
    text=mir(decl,method,td);ir=lower(text)
    return {'source_identity':identity,'method_sha256':sha(method),'runtime_mir_sha256':sha(text.encode()),'runtime_mir':text,'ir_sha256':dig(ir),'ir':ir,'requirement_sha256':dig(r),'result':check_relation(decl,method,ir,r,td)}
def verify(d,m,i,r,c,td):
    need(c==pipeline(d,m,i,r,td),'stale or forged source/IR/contract/coverage certificate')
def main():
    need(subprocess.check_output([RUST,'--version'],text=True).strip()==VERSION,'rustc version changed')
    fixed=git('show',REV+':'+FILE);live=(REPO/FILE).read_bytes()
    need(sha(fixed)==PIN and git('rev-parse',REV+':'+FILE).decode().strip()==BLOB,'fixed binding')
    need(sha(live)==PIN,'live source changed; refresh scope')
    with tempfile.TemporaryDirectory(prefix='sbs-rust-mir-',dir=W) as td:
        decl,m,sp=source(fixed,td);dl,ml,sl=source(live,td);need(decl==dl and m==ml,'fixed/live projection')
        id={'facet':'historical-fixed','revision':REV,'blob':BLOB,'file':FILE,**sp}
        li={'facet':'live','file':FILE,**sl}
        variants={'fixed':(m,id,REQ),'live':(ml,li,REQ),
          'equivalent_reorder':(m.replace(b'self.bypassed = false;\n            self.enabled = false;',b'self.enabled = false;\n            self.bypassed = false;'),{'facet':'controlled edit','edit':'reorder independent assignments','parent_method_sha256':sha(m)},REQ),
          'drop_enabled':(m.replace(b'            self.enabled = false;\n',b''),{'facet':'controlled edit','edit':'drop enabled clear','parent_method_sha256':sha(m)},REQ)}
        rr={k:pipeline(decl,v,i,r,td) for k,(v,i,r) in variants.items()}
        need(all(rr[k]['result']['verdict']=='PROVED' for k in ('fixed','live','equivalent_reorder')) and rr['drop_enabled']['result']['verdict']=='REFUTED','variant verdict')
        need(rr['fixed']['ir_sha256']!=rr['equivalent_reorder']['ir_sha256'],'fresh equivalent reorder IR unchanged')
        errs={}
        def reject(name,fn):
            try:fn()
            except Unknown as e:errs[name]=str(e)
            else:raise AssertionError('accepted invalid '+name)
        reject('stale_fixed_as_live',lambda:verify(decl,ml,li,REQ,rr['fixed'],td))
        reject('stale_after_mutation',lambda:verify(decl,*variants['drop_enabled'][:2],REQ,rr['fixed'],td))
        changed=json.loads(json.dumps(REQ));changed['post']['enabled']=['pre','enabled']
        reject('stale_after_contract_change',lambda:verify(decl,m,id,changed,rr['fixed'],td))
        changed_result=pipeline(decl,m,id,changed,td);need(changed_result['result']['verdict']=='REFUTED','changed requirement')
        fake=json.loads(json.dumps(rr['fixed']));fake['ir']['blocks']['bb1']['steps']=[];fake['ir_sha256']=dig(fake['ir'])
        reject('forged_IR',lambda:verify(decl,m,id,REQ,fake,td))
        reject('compiler_rejects_wrong_relation',lambda:check_relation(decl,m,fake['ir'],REQ,td))
        reject('unsupported_amount_write',lambda:pipeline(decl,m.replace(b'        self.present = present;',b'        self.amount_percent = 0;\n        self.present = present;'),id,REQ,td))
        reject('unsupported_call',lambda:pipeline(decl,m.replace(b'        self.present = present;',b'        self.amount_percent = self.amount_percent.wrapping_add(1);\n        self.present = present;'),id,REQ,td))
        reject('unsupported_contract_field',lambda:compile_req(REQ|{'native_commit':'required'}))
        reject('outside_typed_domain',lambda:evaluate(rr['fixed']['ir'],dict(zip(FIELDS,[True,True,True,VAR,256])),False))
    return {'compiler':VERSION,'syn_parser_sha256':PARSER_SHA,'variants':rr,'changed_contract':changed_result,'negative_controls':errs,'limits':'actual source storage syn AST, exact isolated Rust method runtime MIR; no method AST from syn, no full crate/serde validation, no app/native executable, complete structural domain only'}
if __name__=='__main__':print(json.dumps(main(),sort_keys=True,indent=2))
