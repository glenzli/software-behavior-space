"""Common finite bool/list IR for ordinary JS and C17. No C executable.
Tiny C syntax-only AST dump; independent concrete AST oracle for C."""
import ast,hashlib,itertools,json,re,subprocess
from pathlib import Path
W=Path(__file__).parent
sha=lambda b:hashlib.sha256(b).hexdigest()
class Unsupported(ValueError):pass
def need(x,m):
    if not x:raise Unsupported(m)
def kids(n):return n.get('inner',[])
def qt(n):return n.get('type',{}).get('qualType')
def kind(n):return n.get('kind')
def exact(n,k):need(kind(n)==k,'expected '+k);return n
def one(n):need(len(kids(n))==1,'one child');return kids(n)[0]
def kspan(src,n):
    r=n['range'];a=r['begin']['offset'];b=r['end']['offset']+r['end']['tokLen']
    return {'bytes':[a,b],'sha256':sha(src.encode()[a:b]),'ast':kind(n)}
def clean(src,n):a,b=kspan(src,n)['bytes'];return re.sub(r'\s+','',src.encode()[a:b].decode())
def cast(n,what):
    exact(n,'ImplicitCastExpr');need(n.get('castKind')==what,'bad cast');return one(n)

def cparse(src):
    need(len(src.encode())<4096 and '#' not in src,'synthetic no macro/include cap')
    # Independent tiny C parse, no executable generation. Use stdin -x c.
    p=subprocess.run(['clang','-x','c','-std=c17','-pedantic-errors','-Werror','-fsyntax-only','-Xclang','-ast-dump=json','-'],
                    input=src,text=True,capture_output=True,timeout=5)
    need(p.returncode==0,'C parse rejected')
    unit=json.loads(p.stdout)
    tops=[n for n in kids(unit) if not n.get('isImplicit')]
    need([kind(n) for n in tops]==['RecordDecl','TypedefDecl','FunctionDecl'],'only record, typedef, function')
    rec,td,fn=tops
    fields=kids(rec);need(rec.get('completeDefinition') and rec.get('tagUsed')=='struct','complete structure')
    expected=[('draft','_Bool'),('dirty','_Bool'),('parity','_Bool'),('count','unsigned int'),('journal','_Bool[2]')]
    need(all(kind(f)=='FieldDecl' for f in fields) and [(f['name'],qt(f)) for f in fields]==expected,'fixed local record/array schema')
    need(td.get('name')=='Result' and qt(td)=='struct Result','typedef identity')
    el=exact(one(td),'ElaboratedType');need(el.get('ownedTagDecl',{}).get('id')==rec['id'] and one(el).get('decl',{}).get('id')==rec['id'],'typedef binds exact record')
    need(all(not kids(f) for f in fields),'no field attributes/bitfield expressions')
    need(qt(fn)=='Result (_Bool, _Bool, _Bool)' and fn.get('name')=='flush','exact C function signature')
    *params,body=kids(fn)
    need([kind(p) for p in params]==['ParmVarDecl']*3 and [p['name'] for p in params]==['draft','dirty','parity'] and all(qt(p)=='_Bool' for p in params),'bool positional C ABI')
    exact(body,'CompoundStmt')
    return {'fn':fn,'params':{p['id']:p['name'] for p in params},'fields':{f['id']:f['name'] for f in fields},'body':body,'src':src}
def direct_ref(n,ctx):
    exact(n,'DeclRefExpr');ref=n['referencedDecl'];need(ref['id'] in ctx['params'] or ref['id']==ctx.get('outid'),'known local/parameter')
    return ctx['params'].get(ref['id'],ctx.get('out'))
def member(n,ctx):
    exact(n,'MemberExpr');need(not n.get('isArrow') and n['referencedMemberDecl'] in ctx['fields'],'known direct member')
    need(direct_ref(one(n),ctx)==ctx.get('out'),'member receiver is exact local result')
    return ctx['fields'][n['referencedMemberDecl']]
def init(n,ctx):
    exact(n,'DeclStmt');d=exact(one(n),'VarDecl')
    need(qt(d)=='Result' and d['name'] not in ctx['params'].values() and 'outid' not in ctx,'fresh unique local result')
    value=exact(one(d),'InitListExpr');need(clean(ctx['src'],value)=='{0}','aggregate zero init')
    need(len(kids(value))==5 and all(kind(x)=='ImplicitValueInitExpr' for x in kids(value)[1:]),'complete zero fields')
    ctx['outid']=d['id'];ctx['out']=d['name']
    return value

def bool_expr(n,ctx):
    a=kspan(ctx['src'],n)
    if kind(n)=='ImplicitCastExpr':
        if n.get('castKind')=='LValueToRValue' and qt(n)=='_Bool':
            ref=one(n);name=direct_ref(ref,ctx);need(name in ctx['params'].values(),'read exact bool parameter')
            return {'op':'read','name':name,'type':'bool','source':a}
        need(n.get('castKind')=='IntegralToBoolean' and qt(n)=='_Bool','only bool cast')
        v=one(n)
        if kind(v)=='IntegerLiteral':
            need(v.get('value') in ('0','1'),'bool literal only')
            return {'op':'literal','value':v['value']=='1','type':'bool','source':a}
        need(kind(v)=='UnaryOperator' and v.get('opcode')=='!' and qt(v)=='int','C logical not only')
        return {'op':'not','arg':bool_expr(one(v),ctx),'type':'bool','source':a}
    if kind(n)=='UnaryOperator' and n.get('opcode')=='!' and qt(n)=='int':
        return {'op':'not','arg':bool_expr(one(n),ctx),'type':'bool','source':a}
    if kind(n)=='IntegerLiteral' and n.get('value') in ('0','1'):
        return {'op':'literal','value':n['value']=='1','type':'bool','source':a}
    raise Unsupported('unsupported C bool expression '+kind(n))
def is_journal_store(n):
    return kind(n)=='BinaryOperator' and n.get('opcode')=='=' and len(kids(n))==2 and kind(kids(n)[0])=='ArraySubscriptExpr'
def append_pair(n,b,ctx):
    need(is_journal_store(n),'array store')
    lhs,rhs=kids(n);need(qt(lhs)=='_Bool','bool buffer')
    ar,ix=kids(lhs)
    need(member(cast(ar,'ArrayToPointerDecay'),ctx)=='journal','local array')
    need(member(cast(ix,'LValueToRValue'),ctx)=='count','index is same count')
    exact(b,'CompoundAssignOperator');need(b.get('opcode')=='+=' and qt(b)=='unsigned int','count increment')
    k,v=kids(b);need(member(k,ctx)=='count','same count field')
    val=cast(v,'IntegralCast');need(kind(val)=='IntegerLiteral' and val.get('value')=='1','increment exactly one')
    return {'op':'append_local','name':ctx['out']+'.journal','value':bool_expr(rhs,ctx),'effect':'local-returned-data',
            'source':kspan(ctx['src'],n),'count_source':kspan(ctx['src'],b)}

def lower_c(src):
    ctx=cparse(src);body=ctx['body']
    def block(nodes,top=False):
        code=[];i=0
        while i<len(nodes):
            n=nodes[i];a=kspan(src,n)
            if kind(n)=='DeclStmt':
                need(top and i==0,'one fresh result at start')
                value=init(n,ctx);out=ctx['out']
                code.append({'op':'fresh_list','name':out+'.journal','type':'list_bool','source':a,'rhs_source':kspan(src,value)})
                for f in ('draft','dirty','parity'):
                    code.append({'op':'assign','name':out+'.'+f,'type':'bool','value':{'op':'literal','type':'bool','value':False,'source':kspan(src,value)},'source':a})
            elif kind(n)=='IfStmt':
                parts=kids(n);need(len(parts) in (2,3),'simple conditional')
                cond,yes,*no=parts;exact(yes,'CompoundStmt')
                if no:exact(no[0],'CompoundStmt')
                code.append({'op':'if','test':bool_expr(cond,ctx),'then':block(kids(yes)),'else':block(kids(no[0])) if no else [],'source':a})
            elif is_journal_store(n):
                need(i+1<len(nodes),'array store not paired');code.append(append_pair(n,nodes[i+1],ctx));i+=1
            elif kind(n)=='BinaryOperator' and n.get('opcode')=='=' and qt(n)=='_Bool':
                lhs,rhs=kids(n)
                if kind(lhs)=='DeclRefExpr':
                    name=direct_ref(lhs,ctx);need(name in ctx['params'].values(),'bool parameter assignment')
                else:
                    f=member(lhs,ctx);need(f in ('draft','dirty','parity'),'only bool output field')
                    name=ctx['out']+'.'+f
                code.append({'op':'assign','name':name,'type':'bool','value':bool_expr(rhs,ctx),'source':a})
            elif kind(n)=='NullStmt':code.append({'op':'pass','source':a})
            elif kind(n)=='ReturnStmt':
                need(top and i==len(nodes)-1 and direct_ref(cast(one(n),'LValueToRValue'),ctx)==ctx.get('out'),'terminal local struct return')
                code.append({'op':'return','tag':'OK','fields':[{'op':'read','type':'bool','name':ctx['out']+'.'+f,'source':a} for f in ('draft','dirty','parity')],
                            'journal':ctx['out']+'.journal','type':['atom',['tuple_bool',3],'list_bool'],'source':a})
            else:raise Unsupported('unsupported C statement '+kind(n))
            i+=1
        return code
    code=block(kids(body),True);need(ctx.get('outid') is not None and code[-1]['op']=='return','missing struct/return')
    def max_appends(code):
        return sum(1 if c['op']=='append_local' else max(max_appends(c['then']),max_appends(c['else'])) if c['op']=='if' else 0 for c in code)
    bound=max_appends(code);need(bound<=2,'array bounds proof fails')
    return {'language':'C17','source_sha256':sha(src.encode()),'function':'flush','params':[{'name':k,'type':'bool'} for k in ctx['params'].values()],
            'code':code,'capacity_certificate':{'capacity':2,'max_appends':bound,'invariant':'count == journal length, 0 <= count <= 2'},
            'parser':{'mode':'clang -x c -std=c17 -fsyntax-only','version':subprocess.check_output(['clang','--version'],text=True).splitlines()[0]}}

# Independent C checker, walks parsed AST and claimed source proof. Shared
# low-level identity/cast recognizers trusted, but no use of compiler output.
def check_c(src,ir):
    ctx=cparse(src)
    assert set(ir)=={'language','source_sha256','function','params','code','capacity_certificate','parser'}
    assert ir['parser']=={'mode':'clang -x c -std=c17 -fsyntax-only','version':subprocess.check_output(['clang','--version'],text=True).splitlines()[0]}
    assert ir['language']=='C17' and ir['source_sha256']==sha(src.encode()) and ir['function']=='flush'
    assert ir['params']==[{'name':k,'type':'bool'} for k in ctx['params'].values()]
    def E(n,c):
        assert c['type']=='bool' and c['source']==kspan(src,n)
        if c['op']=='read':
            assert kind(n)=='ImplicitCastExpr' and n['castKind']=='LValueToRValue' and qt(n)=='_Bool'
            assert direct_ref(one(n),ctx)==c['name'] and c['name'] in ctx['params'].values()
        elif c['op']=='literal':
            v=cast(n,'IntegralToBoolean') if kind(n)=='ImplicitCastExpr' else n
            assert kind(v)=='IntegerLiteral' and v['value'] in ('0','1') and c['value']==(v['value']=='1')
        elif c['op']=='not':
            v=cast(n,'IntegralToBoolean') if kind(n)=='ImplicitCastExpr' else n
            assert kind(v)=='UnaryOperator' and v['opcode']=='!';E(one(v),c['arg'])
        else:raise AssertionError('forged C expression')
    def B(nodes,code,top=False):
        i=j=0;max_count=0
        while i<len(nodes):
            n=nodes[i];c=code[j];assert c['source']==kspan(src,n)
            if c['op']=='fresh_list':
                assert top and i==0
                v=init(n,ctx);assert c['name']==ctx['out']+'.journal' and c['type']=='list_bool' and c['rhs_source']==kspan(src,v)
                for f in ('draft','dirty','parity'):
                    j+=1;x=code[j];assert x=={'op':'assign','name':ctx['out']+'.'+f,'type':'bool','value':{'op':'literal','type':'bool','value':False,'source':kspan(src,v)},'source':kspan(src,n)}
            elif c['op']=='if':
                exact(n,'IfStmt');cond,yes,*no=kids(n);E(cond,c['test']);exact(yes,'CompoundStmt')
                if no:exact(no[0],'CompoundStmt')
                max_count+=max(B(kids(yes),c['then']),B(kids(no[0]) if no else [],c['else']))
            elif c['op']=='append_local':
                assert is_journal_store(n) and i+1<len(nodes)
                l,r=kids(n);a,x=kids(l)
                assert member(cast(a,'ArrayToPointerDecay'),ctx)=='journal' and member(cast(x,'LValueToRValue'),ctx)=='count'
                inc=nodes[i+1];assert kind(inc)=='CompoundAssignOperator' and inc['opcode']=='+=' and qt(inc)=='unsigned int'
                m,z=kids(inc);assert member(m,ctx)=='count' and exact(cast(z,'IntegralCast'),'IntegerLiteral')['value']=='1'
                assert c['source']==kspan(src,n) and c['count_source']==kspan(src,inc) and c['name']==ctx['out']+'.journal' and c['effect']=='local-returned-data'
                E(r,c['value']);max_count+=1;i+=1
            elif c['op']=='assign':
                assert kind(n)=='BinaryOperator' and n['opcode']=='=' and qt(n)=='_Bool' and c['type']=='bool'
                lhs,rhs=kids(n)
                if kind(lhs)=='DeclRefExpr':
                    assert c['name']==direct_ref(lhs,ctx) and c['name'] in ctx['params'].values()
                else:assert member(lhs,ctx) in ('draft','dirty','parity') and c['name']==ctx['out']+'.'+member(lhs,ctx)
                E(rhs,c['value'])
            elif c['op']=='pass':exact(n,'NullStmt')
            elif c['op']=='return':
                assert top and i==len(nodes)-1 and kind(n)=='ReturnStmt' and direct_ref(cast(one(n),'LValueToRValue'),ctx)==ctx['out']
                assert c['tag']=='OK' and c['journal']==ctx['out']+'.journal' and c['type']==['atom',['tuple_bool',3],'list_bool']
                assert c['fields']==[{'op':'read','type':'bool','name':ctx['out']+'.'+f,'source':kspan(src,n)} for f in ('draft','dirty','parity')]
            else:raise AssertionError('forged C edge')
            i+=1;j+=1
        assert j==len(code);return max_count
    count=B(kids(ctx['body']),ir['code'],True)
    assert ir['code'][-1]['op']=='return' and ir['capacity_certificate']=={'capacity':2,'max_appends':count,'invariant':'count == journal length, 0 <= count <= 2'} and count<=2
    return True

# Independent concrete C AST oracle. It explicitly models individual array
# store and unsigned count increment, not the grouped append IR; bounded exact
# concrete field/array updates only. No actual C executable run.
def c_oracle(ctx,point):
    env=dict(zip(ctx['params'].values(),point));local=None;outname=None;returned=None
    def ref(n):
        exact(n,'DeclRefExpr');return n['referencedDecl']['name']
    def E(n):
        k=kind(n)
        if k=='DeclRefExpr':return env[ref(n)]
        if k=='IntegerLiteral':return int(n['value'])
        if k=='ImplicitCastExpr':
            v=E(one(n));c=n['castKind']
            if c=='IntegralToBoolean':return bool(v)
            if c=='IntegralCast':return int(v)
            need(c in ('LValueToRValue','ArrayToPointerDecay'),'unknown oracle cast');return v
        if k=='UnaryOperator' and n['opcode']=='!':return int(not E(one(n)))
        if k=='MemberExpr':return E(one(n))[n['name']]
        if k=='ArraySubscriptExpr':
            a,b=kids(n);arr=E(a);ix=E(b);assert 0<=ix<len(arr);return arr[ix]
        raise AssertionError('unsupported oracle expression '+k)
    def store(n,v):
        k=kind(n)
        if k=='DeclRefExpr':env[ref(n)]=bool(v);return
        if k=='MemberExpr':E(one(n))[n['name']]=bool(v) if qt(n)=='_Bool' else int(v);return
        if k=='ArraySubscriptExpr':
            a,b=kids(n);arr=E(a);ix=E(b);assert 0<=ix<len(arr);arr[ix]=bool(v);return
        raise AssertionError(k)
    def B(nodes):
        nonlocal local,outname,returned
        for n in nodes:
            k=kind(n)
            if k=='DeclStmt':
                d=one(n);assert clean(ctx['src'],one(d))=='{0}' and local is None
                outname=d['name'];local={'draft':False,'dirty':False,'parity':False,'count':0,'journal':[False,False]};env[outname]=local
            elif k=='IfStmt':
                cond,yes,*no=kids(n)
                if E(cond):B(kids(yes))
                elif no:B(kids(no[0]))
            elif k=='BinaryOperator':
                l,r=kids(n);assert n['opcode']=='=';store(l,E(r))
            elif k=='CompoundAssignOperator':
                l,r=kids(n);assert n['opcode']=='+=';v=E(l)+E(r);assert 0<=v<2**32;store(l,v)
            elif k=='NullStmt':pass
            elif k=='ReturnStmt':
                returned=E(one(n))
            else:raise AssertionError(k)
    B(kids(ctx['body']))
    assert returned is local and 0<=returned['count']<=2
    return ['OK',[returned[x] for x in ('draft','dirty','parity')],returned['journal'][:returned['count']]]

# Identical semantic core consumes both JS and C neutral IR.
def execute(ir,point):
    need(len(point)==3 and all(type(x) is bool for x in point),'exact bool input contract')
    env=dict(zip([x['name'] for x in ir['params']],point));ret=None
    def E(e):
        op=e['op']
        if op=='read':x=env[e['name']]
        elif op=='literal':x=e['value']
        elif op=='not':x=not E(e['arg'])
        elif op=='and':x=all(E(a) for a in e['args'])
        elif op=='or':x=any(E(a) for a in e['args'])
        else:raise AssertionError(op)
        assert type(x) is bool;return x
    def B(code):
        nonlocal ret
        for c in code:
            op=c['op'];assert ret is None
            if op=='fresh_list':env[c['name']]=[]
            elif op=='assign':env[c['name']]=E(c['value'])
            elif op=='if':B(c['then'] if E(c['test']) else c['else'])
            elif op=='append_local':assert type(env[c['name']]) is list;env[c['name']].append(E(c['value']))
            elif op=='pass':pass
            elif op=='return':ret=[c['tag'],[E(x) for x in c['fields']],list(env[c['journal']])]
            else:raise AssertionError(op)
    B(ir['code']);assert ret is not None
    return ret

def reject(f):
    try:f()
    except (AssertionError,Unsupported,KeyError,ValueError,TypeError,IndexError,subprocess.TimeoutExpired):return True
    raise AssertionError('forged or unsupported accepted')

def main():
    js=json.loads((W/'js-results.json').read_text())
    src=(W/'flush.c').read_text()
    pair='out.journal[out.count] = draft;\n        out.count += 1;'
    negpair='out.journal[out.count] = !draft;\n        out.count += 1;'
    variants={'original':src,'omit-append':src.replace(pair,';'),
              'wrong-guard':src.replace('if (dirty)','if (draft)'),
              'sequential-read-after-write':src.replace('parity = !parity;','parity = dirty;'),
              'two-appends-order':src.replace(pair,pair+'\n        '+negpair)}
    points=list(itertools.product((False,True),repeat=3))
    assert js['inputs']==[list(p) for p in points]
    archive=json.loads((Path.home()/'lab/code-formalization/experiments/compile/projection/flush/evidence.json').read_text())
    py=[['OK',[r['state'][k] for k in ('draft','dirty','parity')],r['journal']] for r in archive['rows']]
    previous=Path.home()/'lab/code-formalization/experiments/observation-certificates/python-auto-lower/results.json'
    assert sha(previous.read_bytes())=='c6d91cdec09f884984e79ece04a49b456f645a0f0b08fae9397ef1e67ad2566d'
    py_ir=json.loads(previous.read_text())['ordered_ir']
    assert [execute(py_ir,p) for p in points]==py
    results={};certs={}
    for name,s in variants.items():
        ir=lower_c(s);assert check_c(s,ir)
        certs[name]=ir
        cr=[execute(ir,p) for p in points];ctx=cparse(s)
        actual=[c_oracle(ctx,p) for p in points];assert actual==cr
        jr=js['records'][name];assert [execute(jr['ir'],p) for p in points]==jr['rows']==cr
        if name=='original':assert cr==py
        results[name]={'c_source_sha256':sha(s.encode()),'c_ir_sha256':sha(json.dumps(ir,sort_keys=True,separators=(',',':')).encode()),
                       'js_source_sha256':jr['ir']['source_sha256'],'rows_checked':len(cr),'capacity_proved':ir['capacity_certificate'],'rows':cr}
    bad={
      'array-bound':src.replace(pair,pair+'\n        '+negpair+'\n        '+pair),
      'wrong-increment':src.replace('out.count += 1','out.count += 2'),
      'unpaired-count':src.replace('out.count += 1;',';'),
      'wrong-index':src.replace('out.journal[out.count]','out.journal[0]'),
      'pointer-alias':src.replace('if (dirty)', 'Result *alias = &out;\n    if (dirty)'),
      'non-bool-param':src.replace('_Bool dirty, _Bool parity)', 'unsigned dirty, _Bool parity)'),
      'unexpected-call':src.replace('dirty = 0;','__builtin_trap();\n    dirty = 0;'),
    }
    for name,s in bad.items():assert reject(lambda:lower_c(s)),name
    clone=lambda x:json.loads(json.dumps(x))
    f=clone(certs['original']);f['code'][4]['then']=[];assert reject(lambda:check_c(src,f))
    f=clone(certs['two-appends-order']);f['capacity_certificate']['max_appends']=1;assert reject(lambda:check_c(variants['two-appends-order'],f))
    f=clone(certs['original']);f['source_sha256']=sha(variants['wrong-guard'].encode());assert reject(lambda:check_c(variants['wrong-guard'],f))
    for ir in (certs['original'],js['records']['original']['ir']):
        assert reject(lambda:execute(ir,(1,False,True)))
    return {'results':results,'c_certificates':certs,'js_certificates':{k:v['ir'] for k,v in js['records'].items()},
            'c_unsupported_rejected':list(bad),'c_forged_rejected':3,'js_unsupported_rejected':js['unsupported'],'js_forged_rejected':js['forged_rejected'],
            'typed_input_rejections':2,'python_archive_original_match':True,'prior_automatic_python_ir_same_executor':True,'prior_python_artifact_sha256':sha(previous.read_bytes()),
            'scope':'ordinary JS actual native VM for self-created synthetic source; C17 Clang AST syntax-only and independent bounded concrete AST oracle, NO C binary/runtime parity. Same finite typed relation; no generic language or app claim'}
if __name__=='__main__':print(json.dumps(main(),ensure_ascii=False,indent=2))
