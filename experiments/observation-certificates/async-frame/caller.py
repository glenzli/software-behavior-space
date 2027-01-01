"""Source-specific narrow adapter for a real Python async call cut; no app imports."""
import ast,hashlib,json
from pathlib import Path
from frontend import require,H,digest,lower,methods

def node(s):return ast.parse(s,mode='exec').body[0]
def shape(n):return ast.dump(n,include_attributes=False)
def same(n,s):return shape(n)==shape(node(s))
def anchor(src,n):return {'lines':[n.lineno,n.end_lineno],'sha256':H(ast.get_source_segment(src,n).encode()),'kind':type(n).__name__}
def process(src):
 c=next(x for x in ast.parse(src).body if isinstance(x,ast.ClassDef) and x.name=='PagedContextEngine')
 return next(x for x in c.body if isinstance(x,ast.AsyncFunctionDef) and x.name=='process_query')
def names(n):
 return sorted({x.id for x in ast.walk(n) if isinstance(x,ast.Name) and isinstance(x.ctx,ast.Load)})
def variant(src,k):
 if k=='actual':return src
 t='        ips_all, p_all = self.store.get_search_pool()\n'
 require(src.count(t)==1,'source pool anchor changed')
 if k=='freeze':
  return src.replace(t,t+'        ips_all = list(ips_all)\n',1)
 if k=='guard':
  a='        raw_ids = await self.router.broad_recall(user_input, cluster_manifests)\n'
  require(src.count(a)==1,'source await anchor changed')
  return src.replace(t,'        entry_version = self.store.version\n'+t,1).replace(a,a+'        if self.store.version != entry_version:\n            return ("STALE", [], [])\n',1)
 raise ValueError(k)
def lower_caller(src):
 f=process(src);body=[]
 for s in f.body:
  if isinstance(s,ast.Assign) and isinstance(s.targets[0],ast.Name) and s.targets[0].id=='candidate_manifests':
   body.append(s);break
  body.append(s)
 require(same(body[0],'logs = []'),'logging setup')
 # This specific source prefix contains logging only on freshly allocated logs;
 # exact source pin/shape of statements retained by full native replay.
 logs=[];ops=[];anchors=[]
 for n in body:
  if isinstance(n,ast.Expr) and isinstance(n.value,ast.Call) and isinstance(n.value.func,ast.Attribute) and isinstance(n.value.func.value,ast.Name) and n.value.func.value.id=='logs' and n.value.func.attr=='append':
   require(len(n.value.args)==1 and not n.value.keywords and isinstance(n.value.args[0],ast.Dict),'unknown logging side effect')
   # Only fixed local log argument shapes are admitted; full source pin is
   # refreshed separately; no extra calls other than finite builtins.
   require(all(isinstance(q.func,ast.Name) and q.func.id in ('len','list') or q is n.value for q in ast.walk(n) if isinstance(q,ast.Call)),'unqualified log call')
   logs.append(anchor(src,n));continue
  if same(n,'logs = []'):logs.append(anchor(src,n));continue
  choices=[
    ('version_capture','entry_version = self.store.version'),
    ('pool','ips_all, p_all = self.store.get_search_pool()'),
    ('freeze_index','ips_all = list(ips_all)'),
    ('manifest_list','cluster_manifests = []'),
    ('offer_index','for ip in ips_all:\n    cluster_manifests.append(ip.manifest)'),
    ('offer_page','for p in p_all:\n    cluster_manifests.append(p.manifest)'),
    ('suspend','raw_ids = await self.router.broad_recall(user_input, cluster_manifests)'),
    ('version_guard','if self.store.version != entry_version:\n    return ("STALE", [], [])'),
    ('normalize','selected_ids = {str(sid).strip() for sid in raw_ids}'),
    ('select','candidate_pages = [p for p in ips_all if p.id in selected_ids] + [p for p in p_all if p.id in selected_ids]'),
    ('observe','candidate_manifests = [p.manifest for p in candidate_pages]')]
  hit=[k for k,code in choices if same(n,code)]
  require(len(hit)==1,'unsupported caller statement: '+ast.unparse(n))
  ops+=hit;anchors.append({**anchor(src,n),'op':hit[0],'loads':names(n)})
 base=['pool','manifest_list','offer_index','offer_page','suspend','normalize','select','observe']
 require(ops in [base,base[:1]+['freeze_index']+base[1:],['version_capture']+base[:5]+['version_guard']+base[5:]],'unsupported phase order')
 require(sum(isinstance(x,ast.Await) for n in body for x in ast.walk(n))==1,'unexpected suspension')
 require(not any(isinstance(x,(ast.Yield,ast.YieldFrom,ast.Global,ast.Nonlocal,ast.Try)) for n in body for x in ast.walk(n)),'unsupported control/effect')
 pre=ops[:ops.index('suspend')];post=ops[ops.index('suspend')+1:]
 return {'pre':pre,'external':{'call':'self.router.broad_recall','argument':'cluster_manifests','result':'raw_ids','unknown':['implementation','exceptions','cancellation','other_tasks','arbitrary_callbacks','outside_declared_event_alphabet']},'post':post,'anchors':anchors,'log_anchors':logs,'source_key':digest([shape(n) for n in body]),'pre_key':digest(pre),'post_key':digest(post)},body,f

def manifest_fields(src):
 result={}
 for k in ('Page','IndexPage'):
  cl=next(c for c in ast.parse(src).body if isinstance(c,ast.ClassDef) and c.name==k)
  m=next(n for n in cl.body if isinstance(n,ast.FunctionDef) and n.name=='manifest')
  require(len(m.body)==1 and isinstance(m.body[0],ast.Return) and isinstance(m.body[0].value,ast.Dict),'unsupported manifest')
  require(len(m.decorator_list)==1 and isinstance(m.decorator_list[0],ast.Name) and m.decorator_list[0].id=='property','unknown descriptor')
  fields={}
  for a,b in zip(m.body[0].value.keys,m.body[0].value.values):
   require(isinstance(a,ast.Constant) and isinstance(a.value,str),'unknown manifest key')
   reads=sorted({x.attr for x in ast.walk(b) if isinstance(x,ast.Attribute) and isinstance(x.value,ast.Name) and x.value.id=='self'})
   aliases=reads if isinstance(b,ast.Attribute) and b.attr=='page_ids' else []
   # admitted exact expression forms with ordinary typed records.
   templates={'id':'self.id','timestamp':'self.timestamp.isoformat()','summary':'self.summary' if k=='Page' else 'self.index_summary','semantic_keywords':'", ".join(self.keywords)' if k=='Page' else '", ".join([self.theme, "index", "consolidated"] + self.theme.split())','is_pivot':'self.is_pivot','parent_index_id':'self.parent_index_id','source_page_ids':'self.page_ids'}
   require(a.value in templates and shape(b)==shape(ast.parse(templates[a.value],mode='eval').body),'unknown manifest expression')
   fields[a.value]={'reads':reads,'shared_list_alias':aliases}
  expected={'id','timestamp','summary','semantic_keywords'}|({'is_pivot','parent_index_id'} if k=='Page' else {'source_page_ids'})
  require(set(fields)==expected,'manifest key inventory drift')
  result[k]={'fields':fields,'source':anchor(src,m),'semantic_key':digest(shape(m))}
 return result

def add_page_contract(src):
 f=methods(src)['add_page'];b=f.body
 require(len(b)==3 and same(b[0],'self.pages.append(page)') and same(b[1],'self.pages_by_id[page.id] = page') and isinstance(b[2],ast.For) and shape(b[2].iter)==shape(ast.parse('page.keywords',mode='eval').body),'add_page zero-keywords admission')
 return {'writes':['self.pages referent append','self.pages_by_id[page.id]'], 'assumption':'exact empty built-in keywords list', 'source':anchor(src,f)}

def native_prefix(src,classes):
 ir,body,f=lower_caller(src)
 # Instrument only a return at the explicit boundary; original full prefix is
 # preserved including logs, first actual await, candidate materialization.
 ret=ast.parse('return ("VALUE", candidate_pages, candidate_manifests)').body[0]
 fn=ast.AsyncFunctionDef(name='cut',args=f.args,body=body+[ret],decorator_list=[],returns=None,type_comment=None)
 ns={**classes};tree=ast.fix_missing_locations(ast.Module(body=[fn],type_ignores=[]))
 exec(compile(tree,'<isolated real engine prefix>','exec'),ns)
 return ns['cut']
