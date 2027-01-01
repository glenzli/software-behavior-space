"""Finite Python typed reference/collection AST lowerer; no app import."""
import ast,hashlib,json,copy,re
from dataclasses import dataclass
def H(x):return hashlib.sha256(x).hexdigest()
def digest(x):return H(json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode())
def require(b,m):
 if not b:raise ValueError(m)
def ann(a):return ast.unparse(a).replace(' ','')
def elem(t):
 require(t.startswith('List[') and t.endswith(']'),'non-list iteration/append '+t);return t[5:-1]
def dictval(t):
 require(t.startswith('Dict[str,') and t.endswith(']'),'unsupported dictionary key '+t);return t[9:-1]
def compatible(a,b):return a==b or (b=='Optional[str]' and a in ('str','None'))
def fields(source,klass):
 c=next(n for n in ast.parse(source).body if isinstance(n,ast.ClassDef) and n.name==klass)
 return {x.target.id:ann(x.annotation) for x in c.body if isinstance(x,ast.AnnAssign) and isinstance(x.target,ast.Name)}
def methods(source):
 c=next(n for n in ast.parse(source).body if isinstance(n,ast.ClassDef) and n.name=='PageStore')
 return {n.name:n for n in c.body if isinstance(n,ast.FunctionDef)}
def schema(storage,models):
 m=methods(storage)
 own={x.target.attr:ann(x.annotation) for x in m['clear'].body if isinstance(x,ast.AnnAssign) and isinstance(x.target,ast.Attribute) and isinstance(x.target.value,ast.Name) and x.target.value.id=='self'}
 require(set(own)=={'pages','pages_by_id','index_pages','keyword_index','theme_index'},'actual source owner slot inventory changed')
 return {'PageStore':own,'Page':fields(models,'Page'),'IndexPage':fields(models,'IndexPage')}
class Compiler:
 def __init__(self,spec,source):self.spec=spec;self.source=source;self.reads=set();self.writes=set();self.aliases=[];self.anchors=[]
 def anchor(self,n):
  seg=ast.get_source_segment(self.source,n);self.anchors.append({'kind':type(n).__name__,'line':n.lineno,'column':n.col_offset,'endline':n.end_lineno,'endcolumn':n.end_col_offset,'sha256':H(seg.encode())})
 def exp(self,n,env):
  self.anchor(n)
  if isinstance(n,ast.Name):
   require(n.id in env,'unknown local '+n.id);t,o=env[n.id];return ('read',n.id),t,o
  if isinstance(n,ast.Constant) and (type(n.value) is bool or type(n.value) is str or n.value is None):
   return ('lit',n.value),('bool' if type(n.value)is bool else 'str' if type(n.value)is str else 'None'),None
  if isinstance(n,ast.Attribute):
   a,t,o=self.exp(n.value,env);require(t in self.spec and n.attr in self.spec[t],'unknown attribute/descriptor')
   self.reads.add((t,n.attr,o or '?'));return ('attr',a,n.attr),self.spec[t][n.attr],(o or t)+'.'+n.attr
  if isinstance(n,ast.Subscript):
   a,t,o=self.exp(n.value,env);b,s,_=self.exp(n.slice,env);require(s=='str','non-string dictionary key');v=dictval(t)
   self.reads.add(('map_item','str',o or '?'));return ('subscript',a,b),v,(o or '?')+'[*]'
  if isinstance(n,ast.UnaryOp) and isinstance(n.op,ast.Not):
   x,t,_=self.exp(n.operand,env);require(t=='bool','custom truthiness not admitted');return ('not',x),'bool',None
  if isinstance(n,ast.Compare) and len(n.ops)==1:
   l,t,o=self.exp(n.left,env);r,s,p=self.exp(n.comparators[0],env)
   if isinstance(n.ops[0],ast.In):
    require(t=='str' and s.startswith('Dict[str,'),'unknown membership');self.reads.add(('membership','str',p or '?'));return ('in',l,r),'bool',None
   if isinstance(n.ops[0],ast.Is):
    require(s=='None' and t=='Optional[str]','unsupported identity');return ('is_none',l),'bool',None
  if isinstance(n,ast.ListComp):
   require(len(n.generators)==1 and isinstance(n.generators[0].target,ast.Name) and not n.generators[0].is_async,'unsupported comprehension')
   g=n.generators[0];it,t,o=self.exp(g.iter,env);e=elem(t);self.reads.add(('list_iteration',e,o or '?'));new={**env,g.target.id:(e,(o or '?')+'[*]')}
   cond=[]
   for p in g.ifs:
    q,ty,_=self.exp(p,new);require(ty=='bool','comprehension predicate');cond.append(q)
   x,s,origin=self.exp(n.elt,new);self.aliases.append(('fresh_list_elements',origin))
   return ('listcomp',g.target.id,it,tuple(cond),x),'List['+s+']','fresh_list'
  if isinstance(n,ast.Tuple):
   q=[self.exp(e,env) for e in n.elts];self.aliases.extend(('tuple_component',i,x[1],x[2]) for i,x in enumerate(q));return ('tuple',tuple(x[0] for x in q)),'Tuple['+','.join(x[1] for x in q)+']','tuple'
  raise ValueError('unqualified expression '+type(n).__name__)
 def stmt(self,n,env):
  self.anchor(n)
  if isinstance(n,ast.For):
   require(isinstance(n.target,ast.Name) and not n.orelse,'for target/else')
   it,t,o=self.exp(n.iter,env);ty=elem(t)
   self.reads.add(('list_iteration',ty,o or '?'))
   local={**env,n.target.id:(ty,(o or '?')+'[*]')}
   body=self.seq(n.body,local);return ('for',n.target.id,it,body)
  if isinstance(n,ast.If):
   c,t,_=self.exp(n.test,env);require(t=='bool' and not n.orelse,'unknown control')
   return ('if',c,self.seq(n.body,dict(env)))
  if isinstance(n,ast.Assign):
   require(len(n.targets)==1,'assignment arity');v,t,o=self.exp(n.value,env);target=n.targets[0]
   if isinstance(target,ast.Name):
    self.aliases.append(('local_binding',target.id,o));env[target.id]=(t,o)
    return ('assign',target.id,v)
   if isinstance(target,ast.Attribute):
    a,s,origin=self.exp(target.value,env);require(s in self.spec and target.attr in self.spec[s] and compatible(t,self.spec[s][target.attr]),'unknown attribute write')
    self.writes.add(('record_field',s,target.attr,origin or '?'));return ('write',a,target.attr,v)
   raise ValueError('unknown target')
  if isinstance(n,ast.AnnAssign):
   t=ann(n.annotation);target=n.target
   require(isinstance(target,ast.Attribute) and isinstance(target.value,ast.Name) and target.value.id=='self' and self.spec['PageStore'].get(target.attr)==t,'unknown owner slot')
   require(isinstance(n.value,(ast.List,ast.Dict)) and not getattr(n.value,'elts',getattr(n.value,'keys',None)),'nonempty collection construction')
   self.writes.add(('owner_rebind','PageStore',target.attr,'self'))
   return ('fresh_slot',target.attr,'list' if isinstance(n.value,ast.List) else 'dict')
  if isinstance(n,ast.Expr):
   if isinstance(n.value,ast.Constant) and isinstance(n.value.value,str):return ('doc',)
   c=n.value
   require(isinstance(c,ast.Call) and isinstance(c.func,ast.Attribute) and c.func.attr=='append' and len(c.args)==1 and not c.keywords,'unqualified call/effect')
   a,t,o=self.exp(c.func.value,env);v,s,_=self.exp(c.args[0],env);require(compatible(s,elem(t)),'append element type')
   self.writes.add(('referent_append',t,o or '?'));return ('append',a,v)
  if isinstance(n,ast.Return):
   v,t,o=self.exp(n.value,env);self.aliases.append(('return_capability',t,o));return ('return',v)
  raise ValueError('unqualified statement '+type(n).__name__)
 def seq(self,nodes,env):return tuple(self.stmt(n,env) for n in nodes if not(ast.Expr is type(n) and isinstance(n.value,ast.Constant) and isinstance(n.value.value,str)))
 def method(self,n):
  require(not n.decorator_list and not n.args.vararg and not n.args.kwarg and not n.args.kwonlyargs and not n.args.defaults and not n.args.posonlyargs,'unsupported function shape')
  env={a.arg:('PageStore','self') if a.arg=='self' else (ann(a.annotation),'arg:'+a.arg) for a in n.args.args}
  ir=self.seq(n.body,env)
  return {'name':n.name,'arguments':[a.arg for a in n.args.args],'ir':ir,'reads':sorted(self.reads),'writes':sorted(self.writes),'aliases':self.aliases,
   'anchors':self.anchors,'semantic_key':digest((n.name,ir,sorted(self.reads),sorted(self.writes),self.aliases)),
   'source_sha256':H(ast.get_source_segment(self.source,n).encode())}
def lower(storage,models):
 s=schema(storage,models);m=methods(storage);return {k:Compiler(s,storage).method(m[k]) for k in ['clear','add_index_page','get_retrieval_candidates','get_search_pool','get_pages_by_ids']}
@dataclass(frozen=True)
class Ref:
 id:str
class Runtime:
 def __init__(self,heap):self.heap=copy.deepcopy(heap);self.events=[];self.fresh=0
 def get(self,r):require(isinstance(r,Ref) and r.id in self.heap,'heap capability');return self.heap[r.id]
 def new(self,v):self.fresh+=1;r=Ref('fresh'+str(self.fresh));self.heap[r.id]=v;return r
 def exp(self,x,env):
  op,*a=x
  if op=='read':return env[a[0]]
  if op=='lit':return a[0]
  if op=='attr':return self.get(self.exp(a[0],env))[a[1]]
  if op=='subscript':return self.get(self.exp(a[0],env))[self.exp(a[1],env)]
  if op=='not':return not self.exp(a[0],env)
  if op=='is_none':return self.exp(a[0],env) is None
  if op=='in':return self.exp(a[0],env) in self.get(self.exp(a[1],env))
  if op=='tuple':return tuple(self.exp(x,env) for x in a[0])
  if op=='listcomp':
   name,it,conds,val=a;ys=[]
   for v in self.get(self.exp(it,env)):
    local={**env,name:v}
    if all(self.exp(c,local) for c in conds):ys.append(self.exp(val,local))
   return self.new(ys)
  raise ValueError('unknown IR expression')
 def seq(self,body,env):
  for x in body:
   op,*a=x
   if op=='for':
    for v in self.get(self.exp(a[1],env)):
     local={**env,a[0]:v};ret=self.seq(a[2],local);require(ret is None,'return inside loop unsupported')
   elif op=='if':
    if self.exp(a[0],env):ret=self.seq(a[1],env);require(ret is None,'return in if unsupported')
   elif op=='assign':env[a[0]]=self.exp(a[1],env)
   elif op=='write':
    r=self.exp(a[0],env);v=self.exp(a[2],env);old=self.get(r)[a[1]];self.get(r)[a[1]]=v;self.events.append(('field_write',r.id,a[1],enc(old),enc(v)))
   elif op=='append':
    r=self.exp(a[0],env);v=self.exp(a[1],env);lst=self.get(r);self.events.append(('referent_append',r.id,len(lst),enc(v)));lst.append(v)
   elif op=='fresh_slot':
    r=self.new([] if a[1]=='list' else {});self.get(env['self'])[a[0]]=r;self.events.append(('owner_rebind',a[0],r.id))
   elif op=='return':return self.exp(a[0],env)
   else:raise ValueError('unknown IR op')
  return None
 def call(self,m,*args):return self.seq(m['ir'],{'self':Ref('store'),**dict(zip(m['arguments'][1:],args))})
def enc(x):
 if isinstance(x,Ref):return ['ref',x.id]
 return x
