"""Generic finite Python lifecycle source-to-ordered IR. No application imports.
External capability manifests define qualified capsules, not source transitions."""
import ast,hashlib,json,symtable,importlib.util,pathlib,sys,copy
D=pathlib.Path(__file__).parent
spec=importlib.util.spec_from_file_location('legacy_lifecycle',D/'lifecycle-frontend.py');legacy=importlib.util.module_from_spec(spec);sys.modules[spec.name]=legacy;spec.loader.exec_module(legacy)
def canonical(o):return json.dumps(o,sort_keys=True,separators=(',',':'),ensure_ascii=False)
def sha(b):return hashlib.sha256(b).hexdigest()
def digest(o):return sha(canonical(o).encode())
def anchor(source,n):
 return {'kind':type(n).__name__,'line':n.lineno,'column':n.col_offset,'endline':n.end_lineno,'endcolumn':n.end_col_offset,'sha256':sha(ast.get_source_segment(source,n).encode())}
class Unsupported(ValueError):
 def __init__(self,reason,where=None):super().__init__(reason);self.where=where
def need(b,m,n=None):
 if not b:raise Unsupported(m,n)
def nodefields(x):return {k:v for k,v in ast.iter_fields(x) if k!='ctx'}
def pattern_match(pattern,node):
 """Exact structural AST match except declared pure arguments __argN."""
 found={}
 def match(a,b):
  if isinstance(a,ast.Name) and a.id.startswith('__arg') and a.id[5:].isdigit():
   ix=int(a.id[5:])
   if not isinstance(b,ast.expr) or ix in found:return False
   found[ix]=b;return True
  if type(a)!=type(b):return False
  if isinstance(a,ast.AST):
   aa,bb=nodefields(a),nodefields(b)
   return aa.keys()==bb.keys() and all(match(v,bb[k]) for k,v in aa.items())
  if type(a)is list:return len(a)==len(b) and all(match(x,y) for x,y in zip(a,b))
  return a==b
 if not match(pattern,node):return None
 need(set(found)==set(range(len(found))),'noncontiguous/repeated capability arguments')
 return [found[i] for i in range(len(found))]
def optional(t):return t.startswith('opt[')
def core(t):return t[4:-1] if optional(t) else t
def fits(actual,wanted):return actual==wanted or optional(wanted) and actual in ('none',core(wanted))
def type_of(v):
 if v is None:return 'none'
 if type(v)is bool:return 'bool'
 if type(v)is str:return 'str'
 if type(v)is int and -2**53<v<2**53:return 'int'
 if type(v)is dict and set(v)=={'ref','id'} and type(v['ref'])is str and type(v['id'])is list and all(type(x)is str for x in v['id']):return 'ref:'+v['ref']
 if type(v)is dict and set(v)=={'tuple'} and type(v['tuple'])is list:return 'tuple['+','.join(type_of(x) for x in v['tuple'])+']'
 raise Unsupported('unqualified runtime value')
def tup(x):return {'tuple':x}
def ref(k,*ids):return {'ref':k,'id':list(ids)}
def equality_type(a,b):
 if 'ref:' in a or 'ref:' in b:return False
 return core(a)==core(b) or a=='none' and optional(b) or b=='none' and optional(a)
def join_env(a,b):return {k:v for k,v in a.items() if b.get(k)==v}
def function(source,entry):
 mod=ast.parse(source);matches=[n for n in mod.body if isinstance(n,ast.FunctionDef) and n.name==entry]
 need(len(matches)==1,'missing or ambiguous ordinary function');return mod,matches[0]
def prepare(source,manifest):
 mod,fn=function(source,manifest['entry']);g=manifest['globals'];params=manifest['params'];args=fn.args
 need(not fn.decorator_list and not args.posonlyargs and not args.kwonlyargs and not args.defaults and not args.vararg and not args.kwarg and not fn.type_params,'unsupported signature',fn)
 need([x.arg for x in args.args]==list(params),'parameter binding mismatch',fn)
 need(all(x.annotation is not None and ast.unparse(x.annotation)==typ for x,typ in zip(args.args,params.values())),'type premise differs from source parameter syntax',fn)
 need(len(list(ast.walk(fn)))<=300,'AST bound')
 decl=[n for n in ast.walk(fn) if isinstance(n,ast.Global)]
 need(len(decl)==1 and set(decl[0].names)==set(g),'explicit global declaration mismatch',fn)
 owners={}
 for k in g:
  matches=[]
  for n in mod.body:
   if isinstance(n,ast.Assign) and len(n.targets)==1 and isinstance(n.targets[0],ast.Name) and n.targets[0].id==k:matches.append(n)
   if isinstance(n,ast.AnnAssign) and isinstance(n.target,ast.Name) and n.target.id==k:matches.append(n)
  need(len(matches)==1 and isinstance(matches[0].value,ast.Constant) and matches[0].value.value is None and optional(g[k]),'global initial owner not qualified: '+k)
  owners[k]=anchor(source,matches[0])
 table=next(t for t in symtable.symtable(source,'source.py','exec').get_children() if t.get_name()==fn.name and t.get_type()=='function')
 facts={s.get_name():{'global':s.is_global(),'declaredGlobal':s.is_declared_global(),'local':s.is_local(),'imported':s.is_imported(),'parameter':s.is_parameter(),'free':s.is_free(),'nonlocal':s.is_nonlocal()} for s in table.get_symbols()}
 need(not any(v['free'] or v['nonlocal'] for v in facts.values()),'free/nonlocal binding')
 need(set(k for k,v in facts.items() if v['declaredGlobal'])==set(g),'declared global symbol mismatch')
 need(set(k for k,v in facts.items() if v['global'])<=set(g)|set(manifest['allowedGlobals']),'unqualified external global')
 # Every named module-level dependency binding is explicitly pinned by exact
 # AST shape. Builtins listed separately and admitted only in isolated env.
 bindings={}
 for k,shape in manifest['bindings'].items():
  matched=[n for n in mod.body if ast.unparse(n)==shape] if shape not in ('function','builtin') else [n for n in mod.body if isinstance(n,ast.FunctionDef) and n.name==k] if shape=='function' else []
  if shape=='builtin':
   need(not any((isinstance(n,ast.FunctionDef) and n.name==k) or (isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id==k for t in n.targets)) for n in mod.body),'shadowed builtin '+k)
   bindings[k]='trusted builtin';continue
  need(len(matched)==1,'source binding mismatch '+k)
  bindings[k]=anchor(source,matched[0])
 caps=manifest['capabilities'];need(len(set(c['id'] for c in caps))==len(caps),'duplicate capabilities')
 pats=[(c,ast.parse(c['pattern'],mode='eval').body) for c in caps]
 need(all(isinstance(p,ast.Call) for _,p in pats),'external pattern must be call')
 imports={x['syntax']:x['id'] for x in manifest['imports']};need(len(imports)==len(manifest['imports']),'duplicate imports')
 localdeps={}
 for syntax,i in imports.items():
  n=ast.parse(syntax).body[0];need(isinstance(n,(ast.Import,ast.ImportFrom)),'manifest import form')
  for x in n.names:
   k=x.asname or x.name.split('.')[0];need(k not in localdeps and k!='*','duplicate/unqualified local import binding');localdeps[k]=i
 protected=set(manifest['allowedGlobals'])|set(localdeps)|set(manifest['raises'])
 for c,p in pats:
  names={n.id for n in ast.walk(p) if isinstance(n,ast.Name) and not n.id.startswith('__arg')};need(names<=protected,'unqualified manifest dependency binding')
  for k in names-set(localdeps):need(k in manifest['bindings'] and facts.get(k,{}).get('global',True),'external root shadowed: '+k)
 need(not any(k in g or k in params for k in protected),'external dependency shadows state/input binding')
 header={'language':'python','format':'sbs.python-lifecycle-source/1','sourceSHA':sha(source.encode()),'entry':fn.name,'slice':anchor(source,fn),'owners':owners,'symbols':facts,'dependencyBindings':bindings,'localDependencyBindings':localdeps,'protectedSymbols':sorted(protected),'typedSlots':g,'typedParams':params,'manifestDigest':digest(manifest),'frontendSHA':sha((D/'lifecycle-frontend.py').read_bytes()),'scope':manifest['scope']}
 return fn,pats,imports,header
def cap_match(n,pats,want):
 matches=[]
 for c,p in pats:
  if c['kind']!=want:continue
  a=pattern_match(p,n)
  if a is not None:matches.append((c,a))
 need(len(matches)==1,'unqualified or ambiguous '+want+' call',n);c,args=matches[0]
 need(len(args)==len(c['argTypes']),'capability parameter count',n)
 need(all(not any(isinstance(z,(ast.Call,ast.Await,ast.Yield,ast.NamedExpr,ast.Attribute,ast.Subscript)) for z in ast.walk(x)) for x in args),'effectful or unqualified captured operand',n)
 return c,args
def capability_bindings(c,env,header,n):
 names={x.id for x in ast.walk(ast.parse(c['pattern'],mode='eval')) if isinstance(x,ast.Name) and not x.id.startswith('__arg')}
 for k in names:
  if k in header['localDependencyBindings']:need(env.get(k)=='dep:'+header['localDependencyBindings'][k],'external dependency not definitely imported: '+k,n)
def apply_import(i,env,header):
 for k,v in header['localDependencyBindings'].items():
  if v==i:env[k]='dep:'+i
class Compiler(legacy.Compiler):
 def __init__(self,source,manifest):super().__init__({},source);self.m=manifest;self.fn,self.pats,self.imports,self.header=prepare(source,manifest)
 def loc(self,n):self.anchor(n);return anchor(self.source,n)
 def expr(self,n,env):
  a=self.loc(n)
  if isinstance(n,(ast.Name,ast.Constant)):
   if isinstance(n,ast.Name):need(n.id in env,'not definitely bound '+n.id,n);typ=env[n.id]
   else:typ=type_of(n.value)
   # Reuse legacy typed read/lit substrate for supported bool/string/None/name.
   if typ!='int' or isinstance(n,ast.Name):v,_,_=super().exp(n,{k:(t,None) for k,t in env.items()});v=list(v)
   else:v=['lit',n.value]
   return {'op':'base','value':v,'type':typ,'at':a}
  if isinstance(n,ast.Tuple):
   xs=[self.expr(x,env) for x in n.elts];return {'op':'tuple','args':xs,'type':'tuple['+','.join(x['type'] for x in xs)+']','at':a}
  if isinstance(n,ast.Compare):
   need(len(n.ops)==1 and len(n.comparators)==1,'chained compare',n);l=self.expr(n.left,env);r=self.expr(n.comparators[0],env);op=n.ops[0]
   if isinstance(op,(ast.Is,ast.IsNot)):need(r['type']=='none' and optional(l['type']),'only optional is/is not None',n);k='is' if isinstance(op,ast.Is) else 'is-not'
   else:need(isinstance(op,(ast.Eq,ast.NotEq)) and equality_type(l['type'],r['type']),'unqualified equality',n);k='eq' if isinstance(op,ast.Eq) else 'ne'
   return {'op':'compare','name':k,'left':l,'right':r,'type':'bool','at':a}
  if isinstance(n,ast.BoolOp):
   need(isinstance(n.op,(ast.And,ast.Or)),'boolean op',n);xs=[self.expr(x,env) for x in n.values];need(all(x['type']=='bool' for x in xs),'custom bool unsupported',n)
   return {'op':'bool','name':'and' if isinstance(n.op,ast.And) else 'or','args':xs,'type':'bool','at':a}
  if isinstance(n,ast.UnaryOp) and isinstance(n.op,ast.Not):
   x=self.expr(n.operand,env);need(x['type']=='bool','custom truth',n);return {'op':'not','arg':x,'type':'bool','at':a}
  if isinstance(n,ast.Call):
   c,args=cap_match(n,self.pats,'call');capability_bindings(c,env,self.header,n);xs=[self.expr(x,env) for x in args];need(all(fits(x['type'],t) for x,t in zip(xs,c['argTypes'])),'external argument type',n)
   return {'op':'call','id':c['id'],'args':xs,'type':c['result'],'at':a}
  raise Unsupported('unqualified expression '+type(n).__name__,n)
 def block(self,nodes,env):
  out=[]
  for n in nodes:
   z={'at':self.loc(n)}
   if isinstance(n,ast.Global):out.append(z|{'op':'global','names':n.names})
   elif isinstance(n,ast.Assign):
    need(len(n.targets)==1 and isinstance(n.targets[0],ast.Name),'assignment not plain slot',n);k=n.targets[0].id;need(k not in self.header['protectedSymbols'],'external binding overwrite: '+k,n);v=self.expr(n.value,env);glob=k in self.m['globals']
    if glob:need(fits(v['type'],self.m['globals'][k]),'global type mismatch '+k,n)
    else:env[k]=v['type']
    out.append(z|{'op':'assign','slot':k,'storage':'global' if glob else 'local','value':v})
   elif isinstance(n,ast.If):
    test=self.expr(n.test,env);need(test['type']=='bool','non-bool guard',n);e1,e2=dict(env),dict(env);yes,no=self.block(n.body,e1),self.block(n.orelse,e2);env.clear();env.update(join_env(e1,e2));out.append(z|{'op':'if','test':test,'then':yes,'else':no})
   elif isinstance(n,ast.Raise):
    need(n.cause is None and isinstance(n.exc,ast.Call) and isinstance(n.exc.func,ast.Name) and n.exc.func.id in self.m['raises'] and len(n.exc.args)==1 and not n.exc.keywords and isinstance(n.exc.args[0],ast.Constant) and type(n.exc.args[0].value)is str,'unqualified raise',n)
    out.append(z|{'op':'raise','class':n.exc.func.id,'reason':n.exc.args[0].value,'exprAt':self.loc(n.exc)})
   elif isinstance(n,ast.Return):
    v=self.expr(n.value,env);out.append(z|{'op':'return','value':v})
   elif isinstance(n,(ast.Import,ast.ImportFrom)):
    k=ast.unparse(n);need(k in self.imports,'unqualified import',n);apply_import(self.imports[k],env,self.header);out.append(z|{'op':'import','id':self.imports[k]})
   elif isinstance(n,ast.Expr):
    v=self.expr(n.value,env);need(v['op']=='call','discarded expression unqualified',n);out.append(z|{'op':'evaluate','value':v})
   elif isinstance(n,ast.With):
    scopes=[]
    for item in n.items:
     need(item.optional_vars is None,'with as binding unsupported',n);c,args=cap_match(item.context_expr,self.pats,'scope');capability_bindings(c,env,self.header,item.context_expr);xs=[self.expr(x,env) for x in args];need(all(fits(x['type'],t) for x,t in zip(xs,c['argTypes'])),'scope argument type',n);scopes.append({'id':c['id'],'args':xs,'at':self.loc(item.context_expr)})
    out.append(z|{'op':'scope','scopes':scopes,'body':self.block(n.body,env)})
   elif isinstance(n,ast.Pass):out.append(z|{'op':'pass'})
   else:raise Unsupported('unqualified statement '+type(n).__name__,n)
  return out
 def compile(self):
  env={**self.m['globals'],**self.m['params']};body=self.block(self.fn.body,env)
  return {'format':'sbs.python-lifecycle-ir/1','sourceReceipt':self.header,'body':body}
def compile_source(source,manifest):
 try:return {'status':'QUALIFIED','ir':Compiler(source,manifest).compile()}
 except Unsupported as e:return {'status':'UNKNOWN','reason':str(e),'at':anchor(source,e.where) if isinstance(e.where,ast.AST) else None}
 except (SyntaxError,ValueError) as e:return {'status':'UNKNOWN','reason':str(e),'at':None}
class Unqualified(Exception):pass
class Caught(Exception):
 def __init__(self,kind,reason):self.kind=kind;self.reason=reason
class Returned(Exception):
 def __init__(self,v):self.value=v
def execute(ir,manifest,state,action):
 s=copy.deepcopy(state);env=copy.deepcopy(action['params']);journal=[];used={}
 try:
  need(set(s)==set(manifest['globals']) and all(fits(type_of(v),manifest['globals'][k]) for k,v in s.items()),'state qualification')
  need(set(env)==set(manifest['params']) and all(type_of(v)==manifest['params'][k] for k,v in env.items()),'parameter qualification')
 except Unsupported as e:return {'sourceOutcome':'unknown','outcome':{'kind':'unknown','reason':'admission: '+str(e)},'afterPrefix':None,'journal':[]}
 caps={c['id']:c for c in manifest['capabilities']}
 def choose(k,args,typ,at):
  i=used.get(k,0);used[k]=i+1;xs=action['choices'].get(k,[]);choice=xs[i] if i<len(xs) else {'kind':'unknown','reason':'missing qualified external outcome'}
  journal.append({'kind':'external','id':k,'args':args,'outcome':choice,'at':at})
  kind=choice['kind']
  if kind=='unknown':raise Unqualified(choice.get('reason','unqualified external outcome'))
  if kind=='throw':raise Caught('external-throw',choice['reason'])
  try:need(kind=='ok' and 'value' in choice and fits(type_of(choice['value']),typ),'effect result type')
  except Unsupported as e:raise Unqualified(str(e))
  return copy.deepcopy(choice['value'])
 def exp(x):
  op=x['op']
  if op=='base':
   k,v=x['value'];return v if k=='lit' else s[v] if v in s else env[v]
  if op=='tuple':return tup([exp(z) for z in x['args']])
  if op=='compare':
   l,r=exp(x['left']),exp(x['right']);return {'is':l is None,'is-not':l is not None,'eq':l==r,'ne':l!=r}[x['name']]
  if op=='bool':return all(exp(y) for y in x['args']) if x['name']=='and' else any(exp(y) for y in x['args'])
  if op=='not':return not exp(x['arg'])
  if op=='call':return choose(x['id'],[exp(y) for y in x['args']],x['type'],x['at'])
  raise AssertionError(op)
 def scopes(xs,body,i=0):
  if i==len(xs):block(body);return
  x=xs[i];args=[exp(y) for y in x['args']];choose(x['id']+'.enter',args,'none',x['at'])
  try:scopes(xs,body,i+1)
  finally:
   if not isinstance(sys.exception(),Unqualified):choose(x['id']+'.exit',[],'none',x['at'])
 def block(code):
  for x in code:
   o=x['op']
   if o in ('global','pass'):continue
   if o=='assign':
    v=exp(x['value']);target=s if x['storage']=='global' else env
    if target is s:journal.append({'kind':'write','slot':x['slot'],'before':target[x['slot']],'after':v,'at':x['at']})
    target[x['slot']]=v
   elif o=='if':block(x['then'] if exp(x['test']) else x['else'])
   elif o=='raise':raise Caught('source-throw',x['class']+':'+x['reason'])
   elif o=='return':raise Returned(exp(x['value']))
   elif o=='import':choose(x['id'],[],'none',x['at'])
   elif o=='evaluate':exp(x['value'])
   elif o=='scope':scopes(x['scopes'],x['body'])
   else:raise AssertionError(o)
 try:block(ir['body']);raise Returned(None)
 except Returned as r:out={'kind':'return','value':r.value}
 except Caught as e:out={'kind':e.kind,'reason':e.reason}
 except Unqualified as e:out={'kind':'unknown','reason':str(e)}
 return {'sourceOutcome':'unknown' if out['kind']=='unknown' else 'normal-live' if out['kind']=='return' else 'caught-exception-live','outcome':out,'afterPrefix':s,'journal':journal}
