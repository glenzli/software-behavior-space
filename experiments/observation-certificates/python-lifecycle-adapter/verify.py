"""Independent ordered source/IR lockstep checker, never invokes Compiler."""
import ast
from adapter import prepare,anchor,need,type_of,optional,fits,equality_type,join_env,cap_match,capability_bindings,apply_import
def verify(source,manifest,ir):
 fn,pats,imports,header=prepare(source,manifest)
 need(set(ir)=={'format','sourceReceipt','body'} and ir['format']=='sbs.python-lifecycle-ir/1' and ir['sourceReceipt']==header,'source receipt mismatch')
 count=0
 def base(n,p,keys):
  nonlocal count
  need(set(p)==set(keys)|{'at'} and p['at']==anchor(source,n),'IR keys or source anchor changed',n);count+=1
 def ex(n,p,env):
  if isinstance(n,(ast.Constant,ast.Name)):
   base(n,p,['op','value','type']);v=['lit',n.value] if isinstance(n,ast.Constant) else ['read',n.id];t=type_of(n.value) if isinstance(n,ast.Constant) else env[n.id];need(p['op']=='base' and p['value']==v and p['type']==t,'read or literal semantics',n)
  elif isinstance(n,ast.Tuple):
   base(n,p,['op','args','type']);need(p['op']=='tuple' and len(n.elts)==len(p['args']),'tuple');t='tuple['+','.join(ex(a,b,env) for a,b in zip(n.elts,p['args']))+']'
  elif isinstance(n,ast.Compare):
   base(n,p,['op','name','left','right','type']);need(p['op']=='compare' and len(n.ops)==1 and len(n.comparators)==1,'comparison shape');a=ex(n.left,p['left'],env);b=ex(n.comparators[0],p['right'],env);op=n.ops[0];k={ast.Is:'is',ast.IsNot:'is-not',ast.Eq:'eq',ast.NotEq:'ne'}.get(type(op));need(k is not None and p['name']==k,'comparison operator')
   need((b=='none' and optional(a)) if k in ('is','is-not') else equality_type(a,b),'comparison type');t='bool'
  elif isinstance(n,ast.BoolOp):
   base(n,p,['op','name','args','type']);need(p['op']=='bool' and p['name']==('and' if isinstance(n.op,ast.And) else 'or') and len(n.values)==len(p['args']) and isinstance(n.op,(ast.And,ast.Or)),'bool operation')
   need(all(ex(a,b,env)=='bool' for a,b in zip(n.values,p['args'])),'bool operands');t='bool'
  elif isinstance(n,ast.UnaryOp) and isinstance(n.op,ast.Not):
   base(n,p,['op','arg','type']);need(p['op']=='not' and ex(n.operand,p['arg'],env)=='bool','not');t='bool'
  elif isinstance(n,ast.Call):
   base(n,p,['op','id','args','type']);c,args=cap_match(n,pats,'call');capability_bindings(c,env,header,n);need(p['op']=='call' and p['id']==c['id'] and len(args)==len(p['args']),'capability ID or arity')
   need(all(fits(ex(a,b,env),typ) for a,b,typ in zip(args,p['args'],c['argTypes'])),'capability argument type');t=c['result']
  else:raise ValueError('unsupported AST expression in checker')
  need(p['type']==t,'expression type mismatch');return t
 def block(nodes,code,env):
  need(len(nodes)==len(code),'incomplete ordered statement list')
  for n,p in zip(nodes,code):
   if isinstance(n,ast.Global):
    base(n,p,['op','names']);need(p['op']=='global' and n.names==p['names'],'global declaration')
   elif isinstance(n,ast.Assign):
    base(n,p,['op','slot','storage','value']);need(p['op']=='assign' and len(n.targets)==1 and isinstance(n.targets[0],ast.Name) and n.targets[0].id==p['slot'],'assignment target mismatch');k=p['slot'];need(k not in header['protectedSymbols'],'external binding overwrite');t=ex(n.value,p['value'],env)
    if k in manifest['globals']:need(p['storage']=='global' and fits(t,manifest['globals'][k]),'global assignment type')
    else:need(p['storage']=='local','local assignment');env[k]=t
   elif isinstance(n,ast.If):
    base(n,p,['op','test','then','else']);need(p['op']=='if' and ex(n.test,p['test'],env)=='bool','guard');yes,no=dict(env),dict(env);block(n.body,p['then'],yes);block(n.orelse,p['else'],no);env.clear();env.update(join_env(yes,no))
   elif isinstance(n,ast.Raise):
    base(n,p,['op','class','reason','exprAt']);need(p['op']=='raise' and n.cause is None and isinstance(n.exc,ast.Call) and isinstance(n.exc.func,ast.Name) and n.exc.func.id in manifest['raises'] and p['class']==n.exc.func.id and p['exprAt']==anchor(source,n.exc) and len(n.exc.args)==1 and not n.exc.keywords and isinstance(n.exc.args[0],ast.Constant) and type(n.exc.args[0].value)is str and p['reason']==n.exc.args[0].value,'raise contract')
   elif isinstance(n,ast.Return):
    base(n,p,['op','value']);need(p['op']=='return','return');ex(n.value,p['value'],env)
   elif isinstance(n,(ast.Import,ast.ImportFrom)):
    base(n,p,['op','id']);need(p['op']=='import' and imports[ast.unparse(n)]==p['id'],'import binding');apply_import(p['id'],env,header)
   elif isinstance(n,ast.Expr):
    base(n,p,['op','value']);need(p['op']=='evaluate' and p['value']['op']=='call','discarded expression');ex(n.value,p['value'],env)
   elif isinstance(n,ast.With):
    base(n,p,['op','scopes','body']);need(p['op']=='scope' and len(n.items)==len(p['scopes']),'context count')
    for z,x in zip(n.items,p['scopes']):
     need(z.optional_vars is None and set(x)=={'id','args','at'} and x['at']==anchor(source,z.context_expr),'context scope anchor');c,args=cap_match(z.context_expr,pats,'scope');capability_bindings(c,env,header,z.context_expr);need(c['id']==x['id'] and len(args)==len(x['args']),'context binding');need(all(fits(ex(a,b,env),t) for a,b,t in zip(args,x['args'],c['argTypes'])),'context arg type')
    block(n.body,p['body'],env)
   elif isinstance(n,ast.Pass):base(n,p,['op']);need(p['op']=='pass','pass')
   else:raise ValueError('unsupported AST statement in checker')
 block(fn.body,ir['body'],{**manifest['globals'],**manifest['params']})
 return {'status':'QUALIFIED','checkedNodes':count}
