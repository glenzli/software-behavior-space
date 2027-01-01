"""Independent structural frame theorem/receipt + repeated query proof.
Cold source translation and constexpr validation, warm same-process proof only.
No native executable or app build; offline full IR comparison separate."""
import hashlib,itertools,json,runpy,tempfile,subprocess,copy,os
from pathlib import Path
W=Path(__file__).resolve().parent
BASE=Path.home()/'lab/code-formalization/experiments/observation-certificates/rust-driver'
ADAPTER_SHA='a3eac65d16bdc8a4f23888cd0e4ad30c2e90219a9565cd71887abbcbb6926671'
sha=lambda b:hashlib.sha256(b).hexdigest()
dig=lambda v:sha(json.dumps(v,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode())
class Unknown(ValueError):pass
def need(x,msg):
    if not x:raise Unknown(msg)
def adapter():
    p=BASE/'rust_adapter.py';need(sha(p.read_bytes())==ADAPTER_SHA,'adapter changed');return runpy.run_path(str(p),run_name='sealed_rust_adapter')
A=adapter()
FIELDS=['present','bypassed','enabled','model','amount_percent']
TYPES=dict(zip(FIELDS,['bool','bool','bool','RawFoundationDenoiseModel','u8']))
MODEL='RawNindPublicBayerRelease5_6_0';FRAME=['model','amount_percent'];BOOL=FIELDS[:3]
def get_path(ir,a):
    # Independent symbolic path checker, not the accepted MIR interpreter.
    # Traverse by actual branch condition restricted to action.present.
    p={k:['pre',k] for k in FIELDS};visited=[];k=ir['entry'];writes=[]
    while True:
        need(k in ir['blocks'] and k not in visited,'bad acyclic CFG');visited.append(k)
        b=ir['blocks'][k];need(set(b)=={'steps','term'},'block shape')
        done=False
        for j,s in enumerate(b['steps']):
            need(isinstance(s,list) and s,'step shape')
            if s==['return-owned-copy']:
                need(j==len(b['steps'])-1 and b['term']==['return'],'bad return owner/copy');done=True;continue
            need(len(s)==3 and s[0]=='set-owned-field' and s[1] in BOOL,'non-frame-preserving field write or unsupported action')
            v=s[2];need(v==['action','present'] or (len(v)==2 and v[0]=='lit' and type(v[1])is bool),'unsupported RHS/noninterference')
            p[s[1]]=v;writes.append(s[1])
        t=b['term']
        if t==['return']:
            need(done,'missing returned entire owner');return {'action':a,'path':visited,'writes':writes,'post':p}
        need(not done,'multiple return')
        if len(t)==4 and t[:2]==['branch',['action','present']]:k=t[2] if a else t[3]
        elif len(t)==2 and t[0]=='jump':k=t[1]
        else:raise Unknown('unsupported branch / possible hidden field read')
def source_certificate(m):
    ir=m['ir'];need(set(ir)=={'record','enum','action','entry','blocks','effects','frame_fields'} and ir['record']==TYPES and ir['enum']=={'RawFoundationDenoiseModel':[MODEL]} and ir['action']=={'present':'bool'} and ir['effects']==[] and ir['frame_fields']==FRAME,'source domain/type/effect mismatch')
    need(len(ir['blocks'])<=8,'CFG budget')
    p=[get_path(ir,b) for b in (False,True)]
    need(set(ir['blocks'])==set().union(*(set(t['path']) for t in p)),'unvalidated extra blocks')
    need(all(t['post'][k]==['pre',k] for t in p for k in FRAME),'nonidentity frame')
    # The full returned record includes both frames, not forgetting their values.
    return {'source_identity_sha256':dig(m['identity']),'mir_sha256':sha(m['runtime_mir'].encode()),'ir_sha256':dig(ir),'paths':p,'frame_fields':FRAME,
            'support':['pre.'+k for k in BOOL]+['action.present'],'multiplicity':256,'full_points':4096}
def check_source(m,c):
    # Re-derive metadata via the independently admitted original MIR parser, then
    # independently re-derive paths and exact support certificate.
    need(m['checker']['lower'](m['runtime_mir'])==m['ir'],'MIR to typed IR mismatch')
    need(c==source_certificate(m),'invalid source frame certificate')
def compile_constraint(r):
    # Independent type/dependency checker; cross-check original contract compilation.
    need(set(r)=={'format','record','fields','action','post','effects','domain'} and r['format']=='sbs-owned-record-action/1' and r['record']=='RawFoundationDenoise' and r['fields']==dict(zip(FIELDS,['bool','bool','bool',[MODEL],'u8'])) and r['action']=={'present':'bool'} and r['effects']==[] and set(r['post'])==set(FIELDS) and r['domain']=='all structural values of projected record and action, not only valid/deserializable Recipes','unsupported constraint schema')
    def typed(e):
        need(isinstance(e,list) and len(e)>=2,'constraint expression')
        op,*v=e
        if op=='pre':
            need(len(v)==1 and v[0] in TYPES,'pre field');return TYPES[v[0]],{'pre.'+v[0]}
        if op=='action':
            need(v==['present'],'action field');return 'bool',{'action.present'}
        if op=='lit':
            need(len(v)==1 and type(v[0])is bool,'literal type');return 'bool',set()
        if op=='and':
            need(len(v)==2,'and arity');a,x=typed(v[0]);b,y=typed(v[1]);need(a==b=='bool','nonbool operator');return 'bool',x|y
        raise Unknown('unsupported constraint operator; possible frame read')
    dep={}
    for k,t in TYPES.items():
        u,d=typed(r['post'][k]);need(u==t,'post type mismatch');dep[k]=sorted(d)
    need(all(r['post'][k]==['pre',k] for k in FRAME),'constraint frame not identity')
    need(all(set(dep[k])<=set(['pre.'+v for v in BOOL]+['action.present']) for k in BOOL),'constraint reads hidden fields')
    return {'requirement_sha256':dig(r),'field_dependencies':dep,'frame_fields':FRAME,'same_returned_record_equality':True}
def ev(e,p,a):
    op,*v=e
    if op=='pre':return p[v[0]]
    if op=='action':return a
    if op=='lit':return v[0]
    if op=='and':return ev(v[0],p,a) and ev(v[1],p,a)
    raise Unknown('bad expression')
def input_rows():
    for x in itertools.product((False,True),repeat=4):
        yield dict(zip(FIELDS,(*x[:3],MODEL,0))),x[3]
def produce(m,sc,r):
    qc=compile_constraint(r);counts={'equal':0,'different':0};rows=[];w=None
    for p,a in input_rows():
        symbolic=sc['paths'][int(a)]['post'];post={k:ev(e,p,a) for k,e in symbolic.items()};want={k:ev(e,p,a) for k,e in r['post'].items()}
        ok=post==want;counts['equal' if ok else 'different']+=256
        rows.append({'pre':p,'action':a,'equal':ok})
        if not ok and w is None:w={'pre':p,'action':a,'actual':post,'required':want}
    return {'verdict':'PROVED' if w is None else 'REFUTED','source_certificate_sha256':dig(sc),'constraint_certificate':qc,'rows':rows,'counts':counts,'counterexample':w,'full_points':4096,'representatives':16,'full_enumeration_points':0}
def verify(m,sc,r,c):
    check_source(m,sc);qc=compile_constraint(r)
    need(set(c)=={'verdict','source_certificate_sha256','constraint_certificate','rows','counts','counterexample','full_points','representatives','full_enumeration_points'},'proof shape')
    need(c['source_certificate_sha256']==dig(sc) and c['constraint_certificate']==qc,'stale source/constraint proof identity')
    need(c['full_points']==4096 and c['representatives']==16 and c['full_enumeration_points']==0,'incorrect coverage declaration')
    # Independent accepted evaluator and compiled contract, 16 rows only.
    ck=m['checker'];contract=ck['compile_req'](r);rows=[];counts={'equal':0,'different':0};w=None
    for p,a in input_rows():
        post=ck['evaluate'](m['ir'],p,a);want=contract(p,a);ok=post==want
        rows.append({'pre':p,'action':a,'equal':ok});counts['equal' if ok else 'different']+=sc['multiplicity']
        if not ok and w is None:w={'pre':p,'action':a,'actual':post,'required':want}
    need(c['rows']==rows and c['counts']==counts and c['counterexample']==w and c['verdict']==('PROVED' if w is None else 'REFUTED'),'invalid projected count or concrete counterexample')
    return {'coverage':4096,'checked_representatives':16,'full_enumeration_points':0,'counts':counts,'verdict':c['verdict']}
def compiler_cold_qualify(m):
    # Reuse exact source projection and compiler assertion construction for 64
    # actual source input rows without invoking old combined full comparator.
    ck=m['checker'];rows=[]
    for p,a in ck['rows']([0,1,100,255]):
        v=ck['evaluate'](m['ir'],p,a)
        args=', '.join(k+': '+(ck['MODEL']+'::'+MODEL if k=='model' else ck['rust_val'](p[k])) for k in FIELDS)
        assertion=' && '.join('matches!(o.model, '+ck['MODEL']+'::'+MODEL+')' if k=='model' else 'o.'+k+' == '+ck['rust_val'](v[k]) for k in FIELDS)
        rows.append('const _: () = { let o = '+ck['REC']+'{'+args+'}.with_present('+ck['rust_val'](a)+'); assert!('+assertion+'); };')
    with tempfile.TemporaryDirectory(prefix='sbs-rust-qualify-',dir=W) as td:
        p=Path(td)/'truth.rs';p.write_bytes(ck['isolate'](m['decl'],m['method'])+('\n'.join(rows)+'\n').encode())
        ck['run']([ck['RUST'],'--crate-name','sbs_truth','--crate-type','lib','--edition=2024','--emit=metadata','-Awarnings','-o','truth.rmeta',p],td)
    return {'compiler_constexpr_rows':len(rows),'source_identity_sha256':dig(m['identity']),'ir_sha256':dig(m['ir'])}
def hash_file(p):
    h=hashlib.sha256()
    with open(p,'rb') as f:
        for b in iter(lambda:f.read(1024*1024),b''):h.update(b)
    return h.hexdigest()
def fingerprint(p):
    v=p.stat();return (v.st_dev,v.st_ino,v.st_size,v.st_mtime_ns,v.st_ctime_ns)
def tool_paths(m):
    ck=m['checker'];root=ck['RUST'].parent.parent
    lib=root/'lib';drivers=sorted(lib.glob('librustc_driver-*.dylib'));need(len(drivers)==1,'ambiguous compiler driver')
    target=lib/'rustlib/aarch64-apple-darwin/lib';libs=sorted(p for p in target.iterdir() if p.is_file() and p.suffix in ('.rlib','.rmeta','.dylib'))
    need(libs,'sysroot dependency closure unavailable')
    return [ck['RUST'],ck['PARSER'],*drivers,*libs]
class Session:
    """In-process only: fixed or live exact source identity, tool installation
    trusted against hostile concurrent replacement; stat changes fail closed.
    Strict rehash mode available per warm query. No disk receipt reuse."""
    def __init__(self,id):
        self.id=id
        # Seal installed tool artifacts before cold extraction/qualification,
        # and verify identity afterward. Only normal local filesystem drift
        # is governed by the stat lease; strict mode rehashes every tool byte.
        A['fixed']('check.py');ck=runpy.run_path(str(A['BASE']/'check.py'),run_name='cold_tool_paths')
        self.paths=tool_paths({'checker':ck});self.seals={}
        for p in self.paths:
            before=fingerprint(p);h=hash_file(p);need(before==fingerprint(p),'tool file changed while hashing')
            self.seals[str(p)]={'sha256':h,'fingerprint':before}
        self.seal_digest=dig({p:v['sha256'] for p,v in self.seals.items()})
        self.m=A['source'](id);self.sc=source_certificate(self.m);check_source(self.m,self.sc)
        self.qual=compiler_cold_qualify(self.m)
        self.source_seal=dig(self.m['identity']);self.checker_seal=sha(Path(__file__).read_bytes())
        self.check_pins(False)
    def check_pins(self,strict=False):
        m=self.m;ck=m['checker'];need(sha(Path(__file__).read_bytes())==self.checker_seal,'frame checker changed')
        need(sha((BASE/'rust_adapter.py').read_bytes())==ADAPTER_SHA,'adapter changed');[A['fixed'](f) for f in A['H']]
        need(ck['git']('rev-parse',ck['REV']+':'+ck['FILE']).decode().strip()==ck['BLOB'],'fixed blob changed')
        raw=ck['git']('show',ck['REV']+':'+ck['FILE']);need(sha(raw)==ck['PIN'],'fixed source changed')
        if self.id=='rust-shadow-live':
            need(sha((ck['REPO']/ck['FILE']).read_bytes())==ck['PIN'],'live source drift')
            need(ck['git']('rev-parse','HEAD').decode().strip()==m['identity']['source_facet']['head_revision'],'live HEAD facet changed')
        need(tool_paths(m)==self.paths,'tool dependency set changed')
        for p in self.paths:
            seal=self.seals[str(p)];need(fingerprint(p)==seal['fingerprint'],'tool identity changed')
            if strict:need(hash_file(p)==seal['sha256'] and fingerprint(p)==seal['fingerprint'],'tool bytes changed')
        need(dig(m['identity'])==self.source_seal and self.qual['source_identity_sha256']==self.source_seal and self.qual['ir_sha256']==dig(m['ir']),'warm source identity mismatch')
    def query(self,r,strict=False):
        self.check_pins(strict);c=produce(self.m,self.sc,r);v=verify(self.m,self.sc,r,c)
        return {'source_identity_sha256':self.source_seal,'source_qualification':self.qual,'tool_seal_sha256':self.seal_digest,'certificate':c,'verified':v}
def offline(m,r):
    ck=m['checker'];con=ck['compile_req'](r);counts={'equal':0,'different':0}
    for p,a in ck['rows'](range(256)):counts['equal' if ck['evaluate'](m['ir'],p,a)==con(p,a) else 'different']+=1
    return counts
def main():
    s=Session('rust-shadow-fixed');m=s.m;r=m['standard_requirement'];changed=copy.deepcopy(r);changed['post']['enabled']=['pre','enabled']
    one=s.query(r);two=s.query(changed);need(one['verified']['verdict']=='PROVED' and two['verified']['verdict']=='REFUTED','unexpected verdict')
    off={}
    for id,req in [('fixed',r),('changed',changed)]:
        off[id]=offline(m,req);need(off[id]==(one if id=='fixed' else two)['verified']['counts'],'offline full IR disagreement')
    neg={}
    def reject(id,fn):
        try:fn()
        except (Unknown,ValueError) as e:neg[id]=str(e)
        else:raise AssertionError('accepted invalid '+id)
    reject('stale_constraint_proof',lambda:verify(m,s.sc,changed,one['certificate']))
    bad=copy.deepcopy(s.sc);bad['multiplicity']=255;reject('false_multiplicity',lambda:check_source(m,bad))
    bad=copy.deepcopy(s.sc);bad['paths'][0]['post']['amount_percent']=['lit',False];reject('false_frame',lambda:check_source(m,bad))
    bad=copy.deepcopy(two['certificate']);bad['counterexample']['pre']['amount_percent']=99;reject('false_witness',lambda:verify(m,s.sc,changed,bad))
    bad=copy.deepcopy(r);bad['post']['enabled']=['eq',['pre','amount_percent'],['lit',0]];reject('contract_hidden_read',lambda:compile_constraint(bad))
    bad=copy.deepcopy(r);bad['post']['amount_percent']=['lit',False];reject('contract_hidden_write',lambda:compile_constraint(bad))
    ck=m['checker']
    ctr={}
    with tempfile.TemporaryDirectory(prefix='sbs-frame-negative-',dir=W) as td:
        write=m['method'].replace(b'        self.present = present;',b'        self.amount_percent = 0;\n        self.present = present;')
        read=m['method'].replace(b'if !present {',b'if !present && self.amount_percent == 0 {')
        for k,method in [('source_hidden_write',write),('source_hidden_read',read)]:
            text=ck['mir'](m['decl'],method,td)
            reject(k,lambda text=text:ck['lower'](text));ctr[k]=sha(text.encode())
        # Independently compiler-confirm same four bools, different hidden amount,
        # cause opposite agreement under changed source/contract.
        p0='RawFoundationDenoise{present:true,bypassed:false,enabled:true,model:RawFoundationDenoiseModel::'+MODEL+',amount_percent:0}'
        p1=p0.replace('amount_percent:0','amount_percent:100')
        for k,method,checks in [('source_hidden_write',write,[f'assert!({p0}.with_present(false).amount_percent == 0);',f'assert!({p1}.with_present(false).amount_percent == 0);']),
                               ('source_hidden_read',read,[f'assert!(!{p0}.with_present(false).enabled);',f'assert!({p1}.with_present(false).enabled);'])]:
            p=Path(td)/'counter.rs';p.write_bytes(ck['isolate'](m['decl'],method)+('const _: () = {'+''.join(checks)+'};').encode())
            ck['run']([ck['RUST'],'--crate-name','sbs_counter','--crate-type','lib','--edition=2024','--emit=metadata','-Awarnings','-o','counter.rmeta',p],td)
    # Same exact four-bit state; hypothetical changed contract requires enabled
    # equal to amount==0. Original source clears enabled at both values.
    hidden_contract={'pre_bool':[True,False,True],'action':False,'amounts':[0,100],'actual_enabled':[False,False],'required_enabled':[True,False],'agreement':[False,True]}
    ss=s.seals[str(s.paths[0])]['fingerprint'];s.seals[str(s.paths[0])]['fingerprint']=(-1,)*5
    reject('tool_stat_drift',lambda:s.check_pins());s.seals[str(s.paths[0])]['fingerprint']=ss
    sid=s.source_seal;s.source_seal='0'*64;reject('source_identity_drift',lambda:s.check_pins());s.source_seal=sid
    h=s.seals[str(s.paths[0])]['sha256'];s.seals[str(s.paths[0])]['sha256']='0'*64
    reject('strict_tool_digest_drift',lambda:s.check_pins(strict=True));s.seals[str(s.paths[0])]['sha256']=h
    live=None
    if sha((ck['REPO']/ck['FILE']).read_bytes())==ck['PIN']:
        ls=Session('rust-shadow-live');live=ls.query(r);need(live['verified']==one['verified'] and ls.source_seal!=s.source_seal,'source facet alias')
        # Simulated changed live bytes in a private fixture; identical actual
        # live check code, no source repo modified. Read-only frozen git getter
        # still resolves the original immutable source.
        with tempfile.TemporaryDirectory(prefix='sbs-frame-live-drift-',dir=W) as td:
            lck=ls.m['checker'];rp=lck['REPO'];q=Path(td)/lck['FILE'];q.parent.mkdir(parents=True);q.write_bytes((rp/lck['FILE']).read_bytes()+b' ')
            lck['REPO']=Path(td)
            try:reject('live_source_byte_drift',lambda:ls.check_pins())
            finally:lck['REPO']=rp
    strict=s.query(r,strict=True);need(strict==one,'strict pin proof changed')
    return {'source_certificate':s.sc,'tool_digest':s.seal_digest,'tool_files':sorted({Path(p).name:v['sha256'] for p,v in s.seals.items()}.items()),
            'cold_qualification':s.qual,'live_facet_proof':live,'proof':one,'changed_contract_proof':two,'offline_full_comparator':off,'negative_controls':neg,'negative_source_mir_digest':ctr,
            'checked_hidden_counterexamples':{'source_write':{'amounts':[0,100],'output_amount':[0,0],'identity_frame_agreement':[True,False]},'source_read':{'amounts':[0,100],'output_enabled':[False,True],'clear_requirement_agreement':[True,False]},'contract_read':hidden_contract},
            'limits':'process-local source receipts, exact source/typed scope, installed toolchain trust against hostile concurrent replacement; default stat identity plus cold sha; strict warm rehash available; no full enumeration per checked warm query; prior full IR comparator offline only'}
if __name__=='__main__':print(json.dumps(main(),sort_keys=True,indent=2))
