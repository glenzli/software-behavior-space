"""Per-worker declarative external capability manifests and controlled native
bridges. No source-transition rule is encoded in the native bridge."""
import ast,copy,sys,types,contextlib,functools
from adapter import ref,tup,type_of,function,Unqualified,Caught
def cap(id,pattern,args,result,kind='call'):return {'id':id,'pattern':pattern,'argTypes':args,'result':result,'kind':kind}
scope={'episode':'closed finite repeated calls in isolated harness; catches known exceptions; no outside writers, process restart, real model construction, filesystem, data or network','identity':'exact finite synthetic identifiers and opaque reference tokens; no custom descriptors/operators, reentry, monkeypatch except explicit boundary fixture, or allocation failure','context':'non-suppressing qualified external scopes; explicit enter/exit results, missing result halts at known prefix'}
emb={'entry':'load_model','params':{'model_path':'str'},'globals':{'MODEL':'opt[ref:model]','PROCESSOR':'opt[ref:processor]','MODEL_PATH':'opt[str]'},'allowedGlobals':['str','Path','RuntimeError','validate_runtime','quiet_dependencies'],'bindings':{'str':'builtin','RuntimeError':'builtin','Path':'from pathlib import Path','validate_runtime':'function','quiet_dependencies':'function'},'raises':['RuntimeError'],'imports':[{'syntax':'import torch','id':'import-torch'},{'syntax':'from mlx_vlm.embedding_loader import load_embedding_model','id':'import-loader'},{'syntax':'from transformers import AutoProcessor','id':'import-processor'}],'capabilities':[cap('resolve','str(Path(__arg0).resolve(strict=True))',['str'],'str'),cap('validate','validate_runtime()',[],'none'),cap('threads','torch.set_num_threads(4)',[],'none'),cap('quiet','quiet_dependencies()',[],'none','scope'),cap('model','load_embedding_model(Path(__arg0))',['str'],'ref:model'),cap('processor','AutoProcessor.from_pretrained(__arg0, local_files_only=True, trust_remote_code=False)',['str'],'ref:processor')],'scope':scope}
ocr={'entry':'_load_engine','params':{'detection_model':'str','recognition_model':'str'},'globals':{'OCR_ENGINE':'opt[ref:engine]','OCR_MODEL_IDENTITY':'opt[tuple[str,str]]'},'allowedGlobals':['contextlib','io'],'bindings':{'contextlib':'import contextlib','io':'import io'},'raises':[],'imports':[{'syntax':'from paddleocr import PaddleOCR','id':'import-paddleocr'}],'capabilities':[cap('redirect-out','contextlib.redirect_stdout(io.StringIO())',[],'none','scope'),cap('redirect-err','contextlib.redirect_stderr(io.StringIO())',[],'none','scope'),cap('construct','PaddleOCR(text_detection_model_dir=__arg0, text_recognition_model_dir=__arg1, use_doc_orientation_classify=False, use_doc_unwarping=False, use_textline_orientation=False, engine="onnxruntime", device="cpu")',['str','str'],'ref:engine')],'scope':scope}
def ok(v=None):return [{'kind':'ok','value':v}]
def fail(s):return [{'kind':'throw','reason':s}]
def unknown(s):return [{'kind':'unknown','reason':s}]
def actions(name,open=False):
 out=[]
 if name=='emb':
  for p in ['A','B','C']:
   for script in ['ok','resolve-fail','validate-fail','model-fail','processor-fail','scope-entry-fail']+(['processor-unknown'] if open else []):
    c={'resolve':ok(p),'validate':ok(),'import-torch':ok(),'import-loader':ok(),'import-processor':ok(),'threads':ok(),'quiet.enter':ok(),'quiet.exit':ok(),'model':ok(ref('model',p)),'processor':ok(ref('processor',p))}
    m={'resolve-fail':'resolve','validate-fail':'validate','model-fail':'model','processor-fail':'processor','scope-entry-fail':'quiet.enter'}
    if script in m:c[m[script]]=fail(m[script])
    if script=='processor-unknown':c.pop('processor')
    out.append({'id':p+'/'+script,'params':{'model_path':'raw-'+p},'choices':c})
   x=copy.deepcopy(out[-(7 if open else 6)]);x['id']=p+'/alias';x['params']['model_path']='alias-'+p;out.append(x)
 else:
  for d in ['D0','D1']:
   for r in ['R0','R1']:
    for script in ['ok','construct-fail','scope-inner-entry-fail']+(['scope-exit-unknown'] if open else []):
     c={'import-paddleocr':ok(),'redirect-out.enter':ok(),'redirect-out.exit':ok(),'redirect-err.enter':ok(),'redirect-err.exit':ok(),'construct':ok(ref('engine',d,r))}
     if script=='construct-fail':c['construct']=fail('construct')
     if script=='scope-inner-entry-fail':c['redirect-err.enter']=fail('redirect-err.enter')
     if script=='scope-exit-unknown':c.pop('redirect-err.exit')
     out.append({'id':d+'/'+r+'/'+script,'params':{'detection_model':d,'recognition_model':r},'choices':c})
 return out
class Token:
 def __init__(self,k,ids):self.k=k;self.ids=ids
def decode(x):
 if type(x)is dict and 'ref' in x:return Token(x['ref'],x['id'])
 if type(x)is dict and 'tuple' in x:return tuple(decode(v) for v in x['tuple'])
 return x
def encode(x):
 if isinstance(x,Token):return ref(x.k,*x.ids)
 if type(x)is tuple:return tup([encode(v) for v in x])
 return x
class Fault(Exception):pass
class World:
 def __init__(self,a):self.a=a;self.used={};self.log=[]
 def invoke(self,k,args):
  i=self.used.get(k,0);self.used[k]=i+1;xs=self.a['choices'].get(k,[]);assert i<len(xs),'native bridge must never execute an unqualified reached call';v=xs[i];self.log.append({'id':k,'args':[encode(x) for x in args],'outcome':v})
  if v['kind']=='throw':raise Fault(v['reason'])
  assert v['kind']=='ok';return decode(v['value'])
 @contextlib.contextmanager
 def scope(self,k):
  self.invoke(k+'.enter',[])
  try:yield
  finally:self.invoke(k+'.exit',[])
@functools.lru_cache(maxsize=8)
def native_code(source,entry):
 _,f=function(source,entry);return compile(ast.Module(body=[f],type_ignores=[]),'pinned.py','exec',dont_inherit=True)
def native(name,source,manifest,s,a):
 w=World(a)
 class FakePath:
  def __init__(self,p):self.p=p
  def resolve(self,strict):assert strict is True;return w.invoke('resolve',[self.p])
  def __str__(self):return self.p
 class Processor:
  @classmethod
  def from_pretrained(cls,p,*,local_files_only,trust_remote_code):assert local_files_only is True and trust_remote_code is False;return w.invoke('processor',[p])
 def paddle(**kw):
  expected={'use_doc_orientation_classify':False,'use_doc_unwarping':False,'use_textline_orientation':False,'engine':'onnxruntime','device':'cpu'}
  assert {k:v for k,v in kw.items() if k not in ('text_detection_model_dir','text_recognition_model_dir')}==expected
  return w.invoke('construct',[kw['text_detection_model_dir'],kw['text_recognition_model_dir']])
 def imp(name,globals=None,locals=None,fromlist=(),level=0):
  assert level==0
  if name=='torch':assert not fromlist;w.invoke('import-torch',[]);return types.SimpleNamespace(set_num_threads=lambda n:w.invoke('threads',[]) if n==4 else (_ for _ in ()).throw(AssertionError()))
  if name=='mlx_vlm.embedding_loader':assert tuple(fromlist)==('load_embedding_model',);w.invoke('import-loader',[]);return types.SimpleNamespace(load_embedding_model=lambda p:w.invoke('model',[str(p)]))
  if name=='transformers':assert tuple(fromlist)==('AutoProcessor',);w.invoke('import-processor',[]);return types.SimpleNamespace(AutoProcessor=Processor)
  if name=='paddleocr':assert tuple(fromlist)==('PaddleOCR',);w.invoke('import-paddleocr',[]);return types.SimpleNamespace(PaddleOCR=paddle)
  raise AssertionError('unqualified actual import')
 env={'__builtins__':{'str':str,'RuntimeError':RuntimeError,'__import__':imp},'Path':FakePath,'validate_runtime':lambda:w.invoke('validate',[]),'quiet_dependencies':lambda:w.scope('quiet'),'contextlib':types.SimpleNamespace(redirect_stdout=lambda _:w.scope('redirect-out'),redirect_stderr=lambda _:w.scope('redirect-err')),'io':types.SimpleNamespace(StringIO=lambda:object())}
 env.update({k:decode(v) for k,v in s.items()})
 exec(native_code(source,manifest['entry']),env)
 try:
  v=env[manifest['entry']](**a['params'])
  if name=='emb':assert v[0] is env['MODEL'] and v[1] is env['PROCESSOR']
  else:assert v is env['OCR_ENGINE']
  out={'kind':'return','value':encode(v)}
 except Fault as e:out={'kind':'external-throw','reason':str(e)}
 except RuntimeError as e:out={'kind':'source-throw','reason':'RuntimeError:'+str(e)}
 return {'outcome':out,'afterPrefix':{k:encode(env[k]) for k in manifest['globals']},'external':w.log}
