"""Automatic lowering and independent proof-object checker for finite Python subset.
Only exact Boolean parameters, fresh local list of bools, pure Boolean expressions,
acyclic statements, tuple return. No arbitrary dynamic behavior or app claims."""
import ast,hashlib,itertools,json,symtable
from pathlib import Path
ROOT=Path.home()/'lab/code-formalization'
DIR=ROOT/'experiments/compile/projection/flush'
sha=lambda b:hashlib.sha256(b).hexdigest()
def digest(o):return sha(json.dumps(o,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode())
class Unsupported(ValueError):pass
def need(x,msg):
    if not x:raise Unsupported(msg)
def location(source,node):
    # CPython AST column offsets are UTF8 byte offsets, not character offsets.
    raw=source.encode();rows=raw.splitlines(keepends=True)
    a=sum(map(len,rows[:node.lineno-1]))+node.col_offset
    b=sum(map(len,rows[:node.end_lineno-1]))+node.end_col_offset
    return {'bytes':[a,b],'position':[node.lineno,node.col_offset,node.end_lineno,node.end_col_offset],
            'sha256':sha(raw[a:b]),'ast':type(node).__name__}

def parse(source):
    need(len(source.encode())<=8192,'source cap')
    mod=ast.parse(source);sy=symtable.symtable(source,'fixture.py','exec')
    need(len(mod.body)==1 and isinstance(mod.body[0],ast.FunctionDef),'one synchronous function only')
    fn=mod.body[0];args=fn.args
    need(not(fn.decorator_list or getattr(fn,'type_params',[]) or fn.returns or fn.type_comment),'unsupported function signature')
    need(not(args.defaults or args.kw_defaults or args.kwonlyargs or args.vararg or args.kwarg or args.posonlyargs),'simple positional parameters only')
    need(1<=len(args.args)<=4,'bounded parameter count')
    need(all(isinstance(x.annotation,ast.Name) and x.annotation.id=='bool' for x in args.args),'exact bool contract')
    names=[x.arg for x in args.args]
    need(len(names)==len(set(names)),'unique parameters')
    need(len(list(ast.walk(mod)))<=256,'AST cap')
    children=sy.get_children()
    functions=[t for t in children if t.get_type()=='function']
    need(len(functions)==1 and functions[0].get_name()==fn.name and not functions[0].get_children(),'nested scope unsupported')
    # Python 3.14 deferred annotations create a separate synthetic annotation
    # scope. Exact bool annotation syntax was inspected above; allow only
    # compiler-generated .format and builtin bool, no nested code.
    for t in children:
        if t is functions[0]:continue
        need(t.get_type()=='annotation' and t.get_name()=='__annotate__' and not t.get_children()
             and set(t.get_identifiers())<={'.format','bool'},'unexpected annotation scope')
    table=functions[0];facts={}
    for symbol in table.get_symbols():
        flags={'parameter':symbol.is_parameter(),'local':symbol.is_local(),'free':symbol.is_free(),
               'global':symbol.is_global(),'nonlocal':symbol.is_nonlocal(),'imported':symbol.is_imported(),
               'assigned':symbol.is_assigned(),'referenced':symbol.is_referenced()}
        need(flags['local'] and not any(flags[k] for k in ('free','global','nonlocal','imported')),'external or captured symbol '+symbol.get_name())
        facts[symbol.get_name()]=flags
    need(set(names)=={n for n,f in facts.items() if f['parameter']},'symtable parameter mismatch')
    return fn,names,facts

# Producer compiler: generate structured typed IR directly from nodes. No
# recognition by function name, line numbers, or prescribed write sequence.
def lower(source):
    fn,params,symbols=parse(source);journal=None
    def expr(n,env):
        a=location(source,n)
        if isinstance(n,ast.Name):
            need(env.get(n.id)=='bool' and isinstance(n.ctx,ast.Load),'not definitely assigned bool')
            return {'op':'read','name':n.id,'type':'bool','source':a}
        if isinstance(n,ast.Constant) and type(n.value) is bool:
            return {'op':'literal','value':n.value,'type':'bool','source':a}
        if isinstance(n,ast.UnaryOp) and isinstance(n.op,ast.Not):
            return {'op':'not','arg':expr(n.operand,env),'type':'bool','source':a}
        if isinstance(n,ast.BoolOp) and isinstance(n.op,(ast.And,ast.Or)):
            return {'op':'and' if isinstance(n.op,ast.And) else 'or','args':[expr(x,env) for x in n.values],'type':'bool','source':a}
        raise Unsupported('unsupported expression '+type(n).__name__)
    def block(nodes,initial,top=False):
        nonlocal journal
        env=dict(initial);code=[]
        for i,n in enumerate(nodes):
            z={'source':location(source,n)}
            if isinstance(n,ast.Assign):
                need(len(n.targets)==1 and isinstance(n.targets[0],ast.Name),'assignment target')
                k=n.targets[0].id;need(k in symbols and isinstance(n.targets[0].ctx,ast.Store),'local assignment')
                if isinstance(n.value,ast.List):
                    need(top and not n.value.elts and journal is None and k not in env and k not in params,'one top-level fresh journal')
                    journal=k;env[k]='list_bool';code.append(z|{'op':'fresh_list','name':k,'type':'list_bool','rhs_source':location(source,n.value)})
                else:
                    need(k!=journal and env.get(k,'bool')=='bool','no alias/rebind of journal')
                    v=expr(n.value,env);env[k]='bool';code.append(z|{'op':'assign','name':k,'type':'bool','value':v})
            elif isinstance(n,ast.If):
                test=expr(n.test,env)
                yes,e1=block(n.body,env);no,e2=block(n.orelse,env)
                env={k:t for k,t in e1.items() if e2.get(k)==t}
                code.append(z|{'op':'if','test':test,'then':yes,'else':no})
            elif isinstance(n,ast.Expr):
                c=n.value
                need(isinstance(c,ast.Call) and isinstance(c.func,ast.Attribute) and c.func.attr=='append'
                    and isinstance(c.func.value,ast.Name) and c.func.value.id==journal and env.get(journal)=='list_bool'
                    and len(c.args)==1 and not c.keywords,'only fresh builtin journal.append(bool)')
                code.append(z|{'op':'append_local','name':journal,'value':expr(c.args[0],env),'call_source':location(source,c),'effect':'local-returned-data'})
            elif isinstance(n,ast.Pass):
                code.append(z|{'op':'pass'})
            elif isinstance(n,ast.Return):
                need(top and i==len(nodes)-1,'one terminal return at top level')
                ret=n.value;need(isinstance(ret,ast.Tuple) and len(ret.elts)==3,'typed tuple return')
                name,fields,log=ret.elts
                need(isinstance(name,ast.Constant) and type(name.value) is str,'literal result tag')
                need(isinstance(fields,ast.Tuple) and all(isinstance(x,ast.Name) and env.get(x.id)=='bool' for x in fields.elts),'bool tuple projection')
                need([x.id for x in fields.elts]==params,'return tuple projects parameters in signature order')
                need(isinstance(log,ast.Name) and log.id==journal and env.get(journal)=='list_bool','return fresh journal')
                code.append(z|{'op':'return','tag':name.value,'fields':[expr(x,env) for x in fields.elts],
                               'journal':journal,'type':['atom',['tuple_bool',len(params)],'list_bool'],'return_value_source':location(source,ret)})
            else:raise Unsupported('unsupported statement '+type(n).__name__)
        return code,env
    code,_=block(fn.body,{k:'bool' for k in params},True)
    need(code and code[-1]['op']=='return','missing final return')
    return {'format':'typed-python-edge-cert/1','source_sha256':sha(source.encode()),'function':fn.name,
            'function_source':location(source,fn),'params':[{ 'name':k,'type':'bool'} for k in params],
            'symbols':symbols,'code':code,'premises':['exact builtin bool parameters','ordinary builtin list created fresh',
             'no tracing/reentry/async/global calls or resource exhaustion','observation at function return only']}

# Independent structural checker walks source AST and *claimed* IR in lockstep.
# Does not call lower(), does not reconstruct an output digest as its proof.
# Checks all instructions incl unexecuted branches, reads at exact source
# evaluation point, definite assignment and local journal nonescape.
def check_certificate(source,cert):
    fn,params,symbols=parse(source)
    assert set(cert)=={'format','source_sha256','function','function_source','params','symbols','code','premises'}
    assert cert['format']=='typed-python-edge-cert/1' and cert['source_sha256']==sha(source.encode())
    assert cert['function']==fn.name and cert['function_source']==location(source,fn)
    assert cert['params']==[{'name':k,'type':'bool'} for k in params] and cert['symbols']==symbols
    assert cert['premises']==['exact builtin bool parameters','ordinary builtin list created fresh',
             'no tracing/reentry/async/global calls or resource exhaustion','observation at function return only']
    listname=None
    def anchored(n,c):assert c['source']==location(source,n)
    def E(n,c,scope):
        anchored(n,c);assert c['type']=='bool'
        fields={'read':{'name'},'literal':{'value'},'not':{'arg'},'and':{'args'},'or':{'args'}}
        assert set(c)=={'op','type','source'}|fields[c['op']]
        if c['op']=='read':
            assert isinstance(n,ast.Name) and isinstance(n.ctx,ast.Load) and n.id==c['name'] and scope.get(n.id)=='bool'
        elif c['op']=='literal':
            assert isinstance(n,ast.Constant) and type(n.value) is bool and c['value'] is n.value
        elif c['op']=='not':
            assert isinstance(n,ast.UnaryOp) and isinstance(n.op,ast.Not);E(n.operand,c['arg'],scope)
        elif c['op'] in ('and','or'):
            assert isinstance(n,ast.BoolOp) and isinstance(n.op,ast.And if c['op']=='and' else ast.Or)
            assert len(n.values)==len(c['args'])
            for x,y in zip(n.values,c['args']):E(x,y,scope)
        else:raise AssertionError('forged expression')
    def B(nodes,code,scope,top=False):
        nonlocal listname
        scope=dict(scope);assert len(nodes)==len(code)
        for i,(n,c) in enumerate(zip(nodes,code)):
            anchored(n,c);op=c['op']
            fields={'fresh_list':{'name','type','rhs_source'},'assign':{'name','type','value'},
                    'if':{'test','then','else'},'append_local':{'name','value','call_source','effect'},
                    'pass':set(),'return':{'tag','fields','journal','type','return_value_source'}}
            assert set(c)=={'op','source'}|fields[op]
            if op in ('fresh_list','assign'):
                assert isinstance(n,ast.Assign) and len(n.targets)==1 and isinstance(n.targets[0],ast.Name)
                k=n.targets[0].id;assert k==c['name'] and k in symbols
                if op=='fresh_list':
                    assert c['type']=='list_bool' and top and listname is None and k not in scope
                    assert isinstance(n.value,ast.List) and not n.value.elts and c['rhs_source']==location(source,n.value)
                    listname=k;scope[k]='list_bool'
                else:
                    assert c['type']=='bool' and k!=listname and scope.get(k,'bool')=='bool';E(n.value,c['value'],scope);scope[k]='bool'
            elif op=='if':
                assert isinstance(n,ast.If);E(n.test,c['test'],scope)
                a=B(n.body,c['then'],scope);b=B(n.orelse,c['else'],scope)
                scope={k:v for k,v in a.items() if b.get(k)==v}
            elif op=='append_local':
                assert isinstance(n,ast.Expr) and isinstance(n.value,ast.Call)
                call=n.value;assert c['call_source']==location(source,call)
                assert isinstance(call.func,ast.Attribute) and call.func.attr=='append' and isinstance(call.func.value,ast.Name)
                assert call.func.value.id==c['name']==listname and scope.get(listname)=='list_bool'
                assert len(call.args)==1 and not call.keywords and c['effect']=='local-returned-data'
                E(call.args[0],c['value'],scope)
            elif op=='pass':assert isinstance(n,ast.Pass)
            elif op=='return':
                assert top and i==len(nodes)-1 and isinstance(n,ast.Return) and isinstance(n.value,ast.Tuple) and len(n.value.elts)==3
                status,after,j=n.value.elts
                assert c['return_value_source']==location(source,n.value) and isinstance(status,ast.Constant) and type(status.value) is str and status.value==c['tag']
                assert isinstance(after,ast.Tuple) and len(after.elts)==len(params)==len(c['fields'])
                assert all(isinstance(x,ast.Name) and x.id==k for x,k in zip(after.elts,params))
                for x,y in zip(after.elts,c['fields']):E(x,y,scope)
                assert isinstance(j,ast.Name) and j.id==listname==c['journal'] and scope[j.id]=='list_bool'
                assert c['type']==['atom',['tuple_bool',len(params)],'list_bool']
            else:raise AssertionError('forged instruction')
        return scope
    B(fn.body,cert['code'],{k:'bool' for k in params},True)
    assert cert['code'][-1]['op']=='return'
    return True

# One ordered typed effect interpreter. Inputs validated exact dynamic types,
# not relying on Python annotations. Journal is an ordered local write to
# returned data, never marked external publication.
def execute(ir,initial):
    names=[p['name'] for p in ir['params']]
    need(set(initial)==set(names) and all(type(x) is bool for x in initial.values()),'runtime exact-bool gate')
    env=dict(initial);writes=[];exit=None
    def expr(c):
        op=c['op']
        if op=='read':v=env[c['name']]
        elif op=='literal':v=c['value']
        elif op=='not':v=not expr(c['arg'])
        elif op=='and':v=all(expr(a) for a in c['args'])
        elif op=='or':v=any(expr(a) for a in c['args'])
        else:raise AssertionError(op)
        assert type(v) is bool;return v
    def block(code):
        nonlocal exit
        for c in code:
            assert exit is None
            op=c['op']
            if op=='fresh_list':env[c['name']]=[]
            elif op=='assign':
                v=expr(c['value']);writes.append({'op':'assign','name':c['name'],'value':v,'source':c['source']});env[c['name']]=v
            elif op=='if':block(c['then'] if expr(c['test']) else c['else'])
            elif op=='append_local':
                v=expr(c['value']);assert type(env[c['name']]) is list
                env[c['name']].append(v);writes.append({'op':'append_local','name':c['name'],'value':v,'source':c['source']})
            elif op=='pass':pass
            elif op=='return':exit={'initial':initial,'result':c['tag'],'state':dict(zip(names,[expr(x) for x in c['fields']])), 'journal':list(env[c['journal']])}
            else:raise AssertionError(op)
    block(ir['code']);assert exit is not None
    return exit,writes

def inputs(ir):
    names=[p['name'] for p in ir['params']]
    return [dict(zip(names,x)) for x in itertools.product((False,True),repeat=len(names))]

def compare_python(source,ir):
    # Executing only the exact known fixture and our own accepted synthetic
    # mutations, after both compiler and checker exclude external calls.
    # Restricted globals and exact bool inputs; no unsupported source executed.
    assert check_certificate(source,ir)
    env={'__builtins__':{'bool':bool}}
    exec(compile(ast.parse(source),'private-known-fixture.py','exec',dont_inherit=True),env)
    rows=[];journals=[]
    for initial in inputs(ir):
        row,trace=execute(ir,initial)
        status,after,journal=env[ir['function']](*initial.values())
        assert row=={'initial':initial,'result':status,'state':dict(zip(initial,after)),'journal':journal}
        rows.append(row);journals.append(trace)
    return rows,journals
def reject(f):
    try:f()
    except (AssertionError,Unsupported,KeyError,TypeError,ValueError,SyntaxError):return True
    raise AssertionError('unsupported or forged case accepted')

def congruence(rows,keys,observe):
    # Exact finite deterministic quotient check; repeated action feeds its
    # returned projected state into next invocation, fresh journal each time.
    def q(s):return tuple(s[k] for k in keys)
    pairs=0
    for a,b in itertools.product(rows,repeat=2):
        if q(a['initial'])!=q(b['initial']):continue
        assert observe(a)==observe(b) and q(a['state'])==q(b['state'])
        pairs+=1
    return {'classes':len({q(r['initial']) for r in rows}),'pairs_checked':pairs}
def main():
    source=(DIR/'source.py').read_text();archive=json.loads((DIR/'evidence.json').read_text())
    assert sha(source.encode())==archive['sourceSha256']
    ir=lower(source);assert check_certificate(source,ir);rows,traces=compare_python(source,ir)
    assert rows==archive['rows'] and len(rows)==8
    variants={
      'omit-append':source.replace('journal.append(draft)','pass'),
      'wrong-guard':source.replace('if dirty:', 'if draft:'),
      'sequential-read-after-write':source.replace('parity = not parity','parity = dirty'),
      'two-appends-order':source.replace('journal.append(draft)','journal.append(draft)\n        journal.append(not draft)'),
      'branch-local-merge':source.replace('    if dirty:\n        journal.append(draft)','    selected = False\n    if dirty:\n        selected = draft\n    else:\n        selected = not draft\n    journal.append(selected)'),
    }
    mutations={}
    for name,s in variants.items():
        c=lower(s);assert c!=ir
        rr,jj=compare_python(s,c);diff=[r['initial'] for r,old in zip(rr,rows) if r!=old]
        assert diff
        # First two actual archived controls already report counterexample;
        # compare the witness where the contract's returned token differs.
        if name in ('omit-append','wrong-guard'):
            a=next(x for x in archive['controls'] if x['id']==name)
            assert a['verdict']=='model-counterexample'
        mutations[name]={'source_sha256':sha(s.encode()),'ir_sha256':digest(c),'rows_checked':len(rr),'changed_rows':len(diff),
                         'example':next(r for r in rr if r['initial']==diff[0])}
    bad_sources={
      'list-alias':source.replace('    if dirty:', '    alias = journal\n    if dirty:'),
      'dynamic-lookup':source.replace('journal.append(draft)','journal.append(draft[0])'),
      'overloaded-truth':source.replace('if dirty:', 'if dirty.__bool__():'),
      'unexpected-call':source.replace('journal.append(draft)','unknown(draft)'),
      'exception-handler':source.replace('    journal.append(draft)','    try:\n            journal.append(draft)\n        except Exception:\n            pass'),
      'global-write':source.replace('    journal = []','    global external\n    external = True\n    journal = []'),
      'uninitialized-branch-local':source.replace('    parity = not parity','    if dirty:\n        extra = True\n    parity = extra'),
      'journal-rebind':source.replace('    dirty = False','    journal = []\n    dirty = False'),
      'attribute-write':source.replace('dirty = False','dirty.foo = False'),
    }
    rejected=[]
    for name,s in bad_sources.items():
        assert reject(lambda:lower(s)),name;rejected.append(name)
    # Exact type gate rejects annotation-only assumptions incl custom boolish
    # object and int; no execution of their dynamic operations.
    class Trap:
        def __bool__(self):raise RuntimeError('must not execute')
    assert reject(lambda:execute(ir,{'draft':Trap(),'dirty':True,'parity':False}))
    assert reject(lambda:execute(ir,{'draft':1,'dirty':True,'parity':False}))
    clone=lambda x:json.loads(json.dumps(x))
    forged=clone(ir);forged['code'][1]['then']=[]
    assert reject(lambda:check_certificate(source,forged))
    forged=clone(ir);forged['code'][2],forged['code'][3]=forged['code'][3],forged['code'][2]
    assert reject(lambda:check_certificate(source,forged))
    forged=clone(ir);forged['code'][1]['test']['name']='draft'
    assert reject(lambda:check_certificate(source,forged))
    forged=clone(ir);forged['code'][1]['source']['sha256']='0'*64
    assert reject(lambda:check_certificate(source,forged))
    forged=clone(ir);forged['code'][1]['then'][0]['effect']='external-publication'
    assert reject(lambda:check_certificate(source,forged))
    forged=clone(ir);forged['source_sha256']=sha(variants['wrong-guard'].encode())
    assert reject(lambda:check_certificate(variants['wrong-guard'],forged))
    q0=congruence(rows,['draft'],lambda r:(r['result'],r['state']['draft']))
    q1=congruence(rows,['draft','dirty'],lambda r:(r['result'],r['state']['draft'],tuple(r['journal'])))
    assert (q0['classes'],q1['classes'])==(2,4)
    witnesses=[(a,b) for a,b in itertools.product(rows,repeat=2) if a['initial']['draft']==b['initial']['draft'] and a['journal']!=b['journal']]
    assert witnesses
    return {'source_sha256':sha(source.encode()),'archive_sha256':sha((DIR/'evidence.json').read_bytes()),
      'archive_kind':archive['kind'],'source_native_rows_matched':len(rows),'ordered_ir':ir,'ir_sha256':digest(ir),
      'rows':rows,'ordered_local_writes':traces,'mutations':mutations,
      'unsupported_rejected':rejected,'runtime_type_rejections':2,'forged_certificates_rejected':6,
      'quotient':{'ignore_journal':q0,'observe_journal':q1,'spurious_merge_witness':witnesses[0]},
      'phase15_frontend_sha256':sha((DIR/'frontend.py').read_bytes()),'phase15_checker_sha256':sha((DIR/'check.mjs').read_bytes()),
      'scope':'exact declared finite Python subset, synthetic fixture, no production app or generic JS/C/Python frontend claim; no external effect from returned local journal'}
if __name__=='__main__':print(json.dumps(main(),ensure_ascii=False,indent=2))
