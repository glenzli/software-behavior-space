import ast, json, hashlib, subprocess, pathlib, symtable, contextlib, types, importlib.util, sys, functools
D=pathlib.Path(__file__).parent
R=pathlib.Path.home()/'lab/infer-runtime'; SBS=pathlib.Path.home()/'lab/code-formalization'
REV='3eaf67c5d98d8f9789ee86cf90e200fe5d1a2911'; SREV='43fb80ab6fee852a620f2265a7e2b7852f30d2cf'; FILE='workers/embeddinggemma2_worker.py'
def git(repo,*a):return subprocess.check_output(['git','-C',str(repo),*a])
def sha(b):return hashlib.sha256(b).hexdigest()
def canon(o):return json.dumps(o,sort_keys=True,separators=(',',':'),ensure_ascii=False)
def h(o):return sha(canon(o).encode())
original=git(R,'show',REV+':'+FILE).decode();assert original.encode()==(R/FILE).read_bytes()
frontend_path='experiments/observation-certificates/python-lifecycle/frontend.py'
front_bytes=git(SBS,'show',SREV+':'+frontend_path)
assert front_bytes==(D/'lifecycle-frontend.py').read_bytes()==(SBS/frontend_path).read_bytes()
spec=importlib.util.spec_from_file_location('lifecycle_frontend',D/'lifecycle-frontend.py'); life=importlib.util.module_from_spec(spec);sys.modules[spec.name]=life;spec.loader.exec_module(life)
globals_names=['MODEL','PROCESSOR','MODEL_PATH']; empty=dict.fromkeys(globals_names)
paths=[f'canon-{i:02d}' for i in range(12)]
scripts=['ok','resolve-fail','validate-fail','entry-fail','model-fail','processor-fail']
actions=[dict(id=f'{p}/{s}',raw='raw-'+p[6:],path=p,script=s) for p in paths for s in scripts]+[dict(id=f'{p}/alias-ok',raw='alias-'+p[6:],path=p,script='ok') for p in paths]
extension=[dict(id=f'{p}/processor-unqualified',raw='raw-'+p[6:],path=p,script='processor-unqualified') for p in paths]
def fn(source,name):
 matches=[n for n in ast.parse(source).body if isinstance(n,ast.FunctionDef) and n.name==name];assert len(matches)==1;return matches[0]
def anchor(source,n):
 b=ast.get_source_segment(source,n);assert b is not None
 return {'kind':type(n).__name__,'line':n.lineno,'column':n.col_offset,'endline':n.end_lineno,'endcolumn':n.end_col_offset,'sha256':sha(b.encode())}
def authority(source):
 module=ast.parse(source)
 for k in globals_names:
  n=[n for n in module.body if isinstance(n,ast.Assign) and len(n.targets)==1 and isinstance(n.targets[0],ast.Name) and n.targets[0].id==k];assert len(n)==1 and isinstance(n[0].value,ast.Constant) and n[0].value.value is None
  # inspect actual global assignment initial before any selected method.
 f=fn(source,'load_model');assert not f.decorator_list and [ast.unparse(x) for x in f.args.args]==['model_path: str'] and not f.args.posonlyargs and not f.args.kwonlyargs and not f.args.defaults and not f.args.vararg and not f.args.kwarg
 table=next(x for x in symtable.symtable(source,FILE,'exec').get_children() if x.get_name()=='load_model' and x.get_type()=='function')
 facts={s.get_name():{'global':s.is_global(),'declared_global':s.is_declared_global(),'local':s.is_local(),'imported':s.is_imported(),'parameter':s.is_parameter()} for s in table.get_symbols()};assert set(k for k,v in facts.items() if v['declared_global'])==set(globals_names)
 assert set(k for k,v in facts.items() if v['global'])<=set(globals_names+['str','Path','RuntimeError','validate_runtime','quiet_dependencies'])
 handle=fn(source,'handle');assert ast.unparse(handle.body[0])=="kind = request.get('kind')";assert ast.unparse(handle.body[1])=="if kind == 'load':\n    load_model(request['model'])\n    return {'loaded': True}"
 main=fn(source,'main');loop=next(n for n in main.body if isinstance(n,ast.For));assert ast.unparse(loop.iter)=='sys.stdin';assert not loop.orelse
 assert len(loop.body)==3 and isinstance(loop.body[1],ast.Try) and len(loop.body[1].handlers)==1 and ast.unparse(loop.body[1].handlers[0].type)=='Exception';assert not any(isinstance(x,(ast.Return,ast.Break,ast.Continue,ast.Raise)) for x in ast.walk(loop.body[1].handlers[0]))
 assert ast.unparse(loop.body[1].body[-2])=='result = handle(request, args.ffmpeg)'
 assert isinstance(loop.body[-1],ast.Expr) and isinstance(loop.body[-1].value,ast.Call) and ast.unparse(loop.body[-1].value.func)=='print'
 return {'sourceSHA':sha(source.encode()),'function':anchor(source,f),'globalInitial':{g:None for g in globals_names},'symbols':facts,'handleLoad':anchor(source,handle.body[1]),'mainLoop':anchor(source,loop),'catch':anchor(source,loop.body[1].handlers[0]),'quietDependencies':anchor(source,fn(source,'quiet_dependencies'))}
# Existing typed finite Python lifecycle frontend extended locally: use its
# source anchor + pure expression lowering for read/literal/tuple. The new
# global-write and qualified external-call/scope cases are explicitly local.
class Compiler(life.Compiler):
 callmap={"str(Path(model_path).resolve(strict=True))":'resolve',"validate_runtime()":'validate',"torch.set_num_threads(4)":'threads',"load_embedding_model(Path(path))":'model',"AutoProcessor.from_pretrained(path, local_files_only=True, trust_remote_code=False)":'processor'}
 imported={'import torch':'torch','from mlx_vlm.embedding_loader import load_embedding_model':'loader','from transformers import AutoProcessor':'processor-module'}
 def __init__(self,source):super().__init__({},source);self.code_anchors=[]
 def loc(self,n):self.anchor(n);return anchor(self.source,n)
 def expr(self,n,env):
  a=self.loc(n)
  if isinstance(n,ast.Call):
   k=ast.unparse(n);assert k in self.callmap,k
   return {'op':'call','name':self.callmap[k],'at':a}
  if isinstance(n,ast.Compare):
   assert len(n.ops)==1 and isinstance(n.ops[0],(ast.IsNot,ast.NotEq)) and len(n.comparators)==1
   return {'op':'compare','name':'is-not' if isinstance(n.ops[0],ast.IsNot) else 'not-equal','left':self.expr(n.left,env),'right':self.expr(n.comparators[0],env),'at':a}
  if isinstance(n,ast.Tuple):return {'op':'tuple','args':[self.expr(x,env) for x in n.elts],'at':a}
  old,typ,_=super().exp(n,{k:('opaque',None) for k in env});assert old[0] in ('read','lit')
  return {'op':'base','value':list(old),'at':a}
 def block(self,nodes,env):
  out=[]
  for n in nodes:
   a=self.loc(n);z={'at':a}
   if isinstance(n,ast.Global):assert n.names==globals_names;out.append(z|{'op':'declare','names':n.names})
   elif isinstance(n,ast.Assign):
    assert len(n.targets)==1 and isinstance(n.targets[0],ast.Name);k=n.targets[0].id
    assert k in globals_names+['path','loaded_model','loaded_processor'];v=self.expr(n.value,env);env.add(k);out.append(z|{'op':'assign','name':k,'global':k in globals_names,'value':v})
   elif isinstance(n,ast.If):
    assert not n.orelse;out.append(z|{'op':'if','test':self.expr(n.test,env),'then':self.block(n.body,set(env))})
   elif isinstance(n,ast.Raise):
    assert ast.unparse(n.exc)=="RuntimeError('media_model_identity_changed')" and n.cause is None;out.append(z|{'op':'raise','reason':'media_model_identity_changed','exprAt':self.loc(n.exc)})
   elif isinstance(n,ast.Return):out.append(z|{'op':'return','value':self.expr(n.value,env)})
   elif isinstance(n,(ast.Import,ast.ImportFrom)):
    k=ast.unparse(n);assert k in self.imported;out.append(z|{'op':'import','name':self.imported[k]})
   elif isinstance(n,ast.Expr):
    v=self.expr(n.value,env);assert v['op']=='call' and v['name'] in ['validate','threads'];out.append(z|{'op':'evaluate','value':v})
   elif isinstance(n,ast.With):
    assert len(n.items)==1 and n.items[0].optional_vars is None and ast.unparse(n.items[0].context_expr)=='quiet_dependencies()'
    out.append(z|{'op':'scope','scopeAt':self.loc(n.items[0].context_expr),'body':self.block(n.body,env)})
   else:raise ValueError('unqualified statement '+type(n).__name__)
  return out
 def compile(self):
  f=fn(self.source,'load_model');auth=authority(self.source);ir=self.block(f.body,set(globals_names+['model_path']))
  return {'format':'sbs.python-global-cache-ir/1','authority':auth,'body':ir,'frontendSHA':sha(front_bytes)}
def checked_anchors(source,ir):
 # independent AST byte location and node-kind check for all certificate anchors.
 body=fn(source,'load_model');nodes={canon(anchor(source,n)):n for n in ast.walk(body) if hasattr(n,'lineno')}
 n=0
 def traverse(x):
  nonlocal n
  if type(x)is dict:
   for k,v in x.items():
    if k in ('at','exprAt','scopeAt'):assert canon(v) in nodes,'forged AST source anchor';n+=1
    else:traverse(v)
  elif type(x)is list:
   for v in x:traverse(v)
 traverse(ir['body']);return n
# Mutation leaves exact original return/guard, moves published assignments
# after all initialization in a private text copy, never changes repo.
repaired=original.replace('        MODEL = load_embedding_model(Path(path))','        loaded_model = load_embedding_model(Path(path))').replace('        PROCESSOR = AutoProcessor.from_pretrained(path, local_files_only=True, trust_remote_code=False)','        loaded_processor = AutoProcessor.from_pretrained(path, local_files_only=True, trust_remote_code=False)').replace('    MODEL_PATH = path\n    return MODEL, PROCESSOR','    MODEL = loaded_model\n    PROCESSOR = loaded_processor\n    MODEL_PATH = path\n    return MODEL, PROCESSOR')
assert repaired!=original and repaired.count('MODEL = loaded_model')==1
class Fault(Exception):pass
class Unknown(Exception):pass
class Return(Exception):
 def __init__(self,v):self.value=v

def interpreter(ir,state,a):
 s=dict(state);env={'model_path':a['raw']};events=[]
 def call(k):
  events.append(k)
  stages={'resolve':'resolve-fail','validate':'validate-fail','model':'model-fail','processor':'processor-fail','enter':'entry-fail'}
  if a['script']==stages.get(k):raise Fault(k)
  if k=='processor' and a['script']=='processor-unqualified':raise Unknown('processor-outcome-unqualified')
  if k=='resolve':return a['path']
  if k in ('model','processor'):return [k,env['path']]
 def exp(x):
  o=x['op']
  if o=='base':
   typ,v=x['value'];return v if typ=='lit' else s[v] if v in s else env[v]
  if o=='call':return call(x['name'])
  if o=='tuple':return [exp(y) for y in x['args']]
  if o=='compare':
   l,r=exp(x['left']),exp(x['right']);return l is not r if x['name']=='is-not' else l!=r
  raise AssertionError(o)
 def block(code):
  for x in code:
   op=x['op']
   if op=='declare':continue
   if op=='assign':(s if x['global'] else env)[x['name']]=exp(x['value'])
   elif op=='if':
    if exp(x['test']):block(x['then'])
   elif op=='raise':raise RuntimeError(x['reason'])
   elif op=='return':raise Return(exp(x['value']))
   elif op=='import':events.append('import:'+x['name'])
   elif op=='evaluate':exp(x['value'])
   elif op=='scope':
    call('enter')
    try:block(x['body'])
    finally:
     # For unqualified external outcome, the future suffix (including exit)
     # is not qualified. Source trace stops at missing outcome.
     if not isinstance(sys.exception(),Unknown):events.append('exit')
   else:raise AssertionError(op)
 try:block(ir['body']);raise AssertionError('implicit return outside subset')
 except Return as r:out={'kind':'return','value':r.value}
 except Fault as f:out={'kind':'throw','stage':str(f)}
 except Unknown as u:out={'kind':'unknown','reason':str(u)}
 except RuntimeError as e:out={'kind':'reject','reason':str(e)}
 return {'after':s,'outcome':out,'effects':events}
# Isolated CPython actual AST. No actual imported dependency executes. All
# values are synthetic tokens; no filesystem resolution or OS/model I/O.
class Token:
 def __init__(self,k,p):self.k=k;self.p=p
def encode(x):
 if isinstance(x,Token):return [x.k,x.p]
 if type(x)is tuple:return [encode(v) for v in x]
 return x
@functools.lru_cache(maxsize=2)
def native_code(source):
 selected=[fn(source,'load_model'),fn(source,'handle')]
 return compile(ast.Module(body=selected,type_ignores=[]),FILE,'exec',dont_inherit=True)
def make_native(source,state,a):
 ctl={'action':a,'effects':[]}
 def call(k):
  x=ctl['action'];ctl['effects'].append(k)
  if x['script']=={'resolve':'resolve-fail','validate':'validate-fail','model':'model-fail','processor':'processor-fail','enter':'entry-fail'}.get(k):raise Fault(k)
  if k=='processor' and x['script']=='processor-unqualified':raise Unknown('processor-outcome-unqualified')
  if k=='resolve':return x['path']
  if k in ['model','processor']:return Token(k,x['path'])
 class FakePath:
  def __init__(self,p):self.p=p
  def resolve(self,strict):assert strict is True and self.p==ctl['action']['raw'];return call('resolve')
  def __str__(self):return self.p
 class Processor:
  @classmethod
  def from_pretrained(cls,path,*,local_files_only,trust_remote_code):
   assert path==ctl['action']['path'] and local_files_only is True and trust_remote_code is False;return call('processor')
 def loader(p):assert type(p)is FakePath and str(p)==ctl['action']['path'];return call('model')
 def threads(n):assert n==4;call('threads')
 def importer(name,globals=None,locals=None,fromlist=(),level=0):
  assert level==0
  if name=='torch':assert not fromlist;ctl['effects'].append('import:torch');return types.SimpleNamespace(set_num_threads=threads)
  if name=='mlx_vlm.embedding_loader':assert tuple(fromlist)==('load_embedding_model',);ctl['effects'].append('import:loader');return types.SimpleNamespace(load_embedding_model=loader)
  if name=='transformers':assert tuple(fromlist)==('AutoProcessor',);ctl['effects'].append('import:processor-module');return types.SimpleNamespace(AutoProcessor=Processor)
  raise AssertionError('unqualified import '+name)
 @contextlib.contextmanager
 def scope():
  call('enter')
  try:yield
  finally:
   if not isinstance(sys.exception(),Unknown):ctl['effects'].append('exit')
 env={'__builtins__':{'str':str,'RuntimeError':RuntimeError,'Exception':Exception,'isinstance':isinstance,'len':len,'__import__':importer},'Path':FakePath,'validate_runtime':lambda:call('validate'),'quiet_dependencies':scope,'InputError':type('InputError',(ValueError,),{})}
 env.update({k:Token(*v) if type(v)is list else v for k,v in state.items()})
 # Only function definitions. No module imports or initializers.
 exec(native_code(source),env)
 return env,ctl
def native(source,state,a):
 env,ctl=make_native(source,state,a)
 try:
  value=env['load_model'](a['raw']);assert value[0] is env['MODEL'] and value[1] is env['PROCESSOR'];out={'kind':'return','value':encode(value)}
 except Fault as e:out={'kind':'throw','stage':str(e)}
 except Unknown as e:out={'kind':'unknown','reason':str(e)}
 except RuntimeError as e:out={'kind':'reject','reason':str(e)}
 return {'after':{k:encode(env[k]) for k in globals_names},'outcome':out,'effects':ctl['effects']}
def loop_native(source,sequence):
 env,ctl=make_native(source,empty,sequence[0]);outs=[]
 def lines():
  for i,a in enumerate(sequence):
   ctl['action']=a;yield json.dumps({'request_id':str(i),'kind':'load','model':a['raw']})+'\n'
 env.update({'sys':types.SimpleNamespace(stdin=lines()),'args':types.SimpleNamespace(ffmpeg='unused'),'json':json})
 env['__builtins__']['print']=lambda line,flush:outs.append(json.loads(line))
 loop=next(n for n in fn(source,'main').body if isinstance(n,ast.For))
 exec(compile(ast.Module(body=[loop],type_ignores=[]),FILE,'exec',dont_inherit=True),env)
 return {'responses':outs,'after':{k:encode(env[k]) for k in globals_names},'effects':ctl['effects']}
def isbad(s,a,r):
 # A same-canonical-identity retry falsely refused after a partially published
 # model, as opposed to intentionally refusing a different fully loaded model.
 return s['MODEL']==['model',a['path']] and s['PROCESSOR'] is None and s['MODEL_PATH'] is None and r['outcome']=={'kind':'reject','reason':'media_model_identity_changed'}
def closure(source,ir,acts):
 states=[empty];ids={canon(empty):0};rows=[];native_checks=0;unknown_checks=0
 for s in states:
  assert len(states)<128
  row=[]
  for a in acts:
   r=interpreter(ir,s,a)
   if r['outcome']['kind']=='unknown':unknown_checks+=1 # no native execution of unqualified call
   else:
    n=native(source,s,a);assert r==n,(s,a,r,n);native_checks+=1
   kind='unknown' if r['outcome']['kind']=='unknown' else 'bad' if isbad(s,a,r) else 'pass'
   if kind=='pass':
    k=canon(r['after'])
    if k not in ids:ids[k]=len(states);states.append(r['after'])
    to=ids[k]
   else:to=None
   row.append({'action':a['id'],'tag':kind,'to':to,**r})
  rows.append(row)
 return {'states':states,'records':rows,'nativeChecks':native_checks,'unqualifiedChecks':unknown_checks}
def main():
 cases=[]
 for name,source,acts in [('original',original,actions),('open',original,actions+extension),('repaired',repaired,actions)]:
  ir=Compiler(source).compile();anchors=checked_anchors(source,ir)
  c=closure(source,ir,acts);cases.append({'name':name,'ir':ir,'anchors':anchors,'actions':acts,**c})
  print(name,'states',len(c['states']),'native',c['nativeChecks'],'unknown',c['unqualifiedChecks'],file=sys.stderr)
 a=actions[0];pf=next(x for x in actions if x['path']==a['path'] and x['script']=='processor-fail');cross=next(x for x in actions if x['path']!=a['path'] and x['script']=='ok')
 seq=[pf,a,cross,a];orig_loop=loop_native(original,seq);fix_loop=loop_native(repaired,seq);assert [x['ok'] for x in orig_loop['responses']]==[False,False,False,False];assert [x['ok'] for x in fix_loop['responses']]==[False,True,False,True]
 # Native catch-and-continue actual original main loop, branch load only.
 out={'format':'sbs.python-embed-cache-source/1','authority':{'repoRevision':REV,'sourceFile':FILE,'sourceBlob':git(R,'rev-parse',REV+':'+FILE).decode().strip(),'sourceSHA':sha(original.encode()),'SBSRevision':SREV,'legacyFrontend':frontend_path,'legacyFrontendSHA':sha(front_bytes),'privateMutationSHA':sha(repaired.encode())},'scope':{'canonicalPaths':paths,'aliases':'synthetic raw and alias resolve to same known canonical path; no real Path','monitor':'same canonical path rejected with media_model_identity_changed after prior MODEL published but PROCESSOR/MODEL_PATH None; wrong alternate path normal guard not bad','effects':'qualified fake external outcomes and no reentry; fake context manager always normal exit unless unqualified processor stops trace; model/processor opaque tagged reference tokens; no real data/files/network/model; actual source load branch and main Exception loop continue only','unknown':'external processor outcome unqualified, stop at call if reached; no native execution of unknown selected call'},'cases':cases,'nativeLoop':{'sequence':[x['id'] for x in seq],'original':orig_loop,'privateRepaired':fix_loop}}
 (D/'python.json').write_text(canon(out)+'\n');(D/'mutated-source.py.txt').write_text(repaired);print(h(out))
if __name__=='__main__':main()
