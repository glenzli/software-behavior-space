"""Pass separate serialized envelope through independent AST/IR verifier and
controlled native oracle. No calls to Compiler or source producer run.py."""
import json,pathlib,subprocess,copy
from adapter import canonical,sha,digest,execute
from verify import verify
from fixtures import emb,ocr,actions,native
D=pathlib.Path(__file__).parent;R=pathlib.Path.home()/'lab/infer-runtime'
a=json.loads((D/'adapter-results.json').read_text());assert a['format']=='sbs.python-lifecycle-adapter-experiment/1'
rev='3eaf67c5d98d8f9789ee86cf90e200fe5d1a2911'
def git(*args):return subprocess.check_output(['git','-C',str(R),*args])
pins=a['pins'];original={}
for k,f in [('emb','workers/embeddinggemma2_worker.py'),('ocr','workers/ocr_worker.py')]:
 b=git('show',rev+':'+f);assert b==(R/f).read_bytes();assert pins[k]=={'file':f,'revision':rev,'gitBlob':git('rev-parse',rev+':'+f).decode().strip(),'sha256':sha(b)};original[k]=b.decode()
# Independently reconstruct exact limited private variant from original.
embv=original['emb'].replace('        MODEL = load_embedding_model(Path(path))','        loaded_model = load_embedding_model(Path(path))').replace('        PROCESSOR = AutoProcessor.from_pretrained(path, local_files_only=True, trust_remote_code=False)','        loaded_processor = AutoProcessor.from_pretrained(path, local_files_only=True, trust_remote_code=False)').replace('    MODEL_PATH = path\n    return MODEL, PROCESSOR','    MODEL = loaded_model\n    PROCESSOR = loaded_processor\n    MODEL_PATH = path\n    return MODEL, PROCESSOR')
ocrv=original['ocr'].replace('    from paddleocr import PaddleOCR\n','    OCR_MODEL_IDENTITY = identity\n    from paddleocr import PaddleOCR\n',1).replace('    OCR_MODEL_IDENTITY = identity\n    return OCR_ENGINE','    return OCR_ENGINE',1)
assert embv==(D/'embedding-private-repair.py.txt').read_text() and ocrv==(D/'ocr-private-mutation.py.txt').read_text()
expected=[('embedding','emb',original['emb'],emb,False,'fixed-original'),('embedding-open','emb',original['emb'],emb,True,'fixed-original'),('embedding-private-repair','emb',embv,emb,False,'private-counterfactual'),('ocr','ocr',original['ocr'],ocr,False,'fixed-original'),('ocr-open','ocr',original['ocr'],ocr,True,'fixed-original'),('ocr-private-mutation','ocr',ocrv,ocr,False,'private-counterfactual')]
audit=[]
def check(c,z):
 name,k,txt,m,op,var=z
 assert c['name']==name and c['kind']==k and c['manifest']==m
 sr=c['sourceReceipt'];ir=c['ir'];match=verify(txt,m,ir);assert match==c['lockstep']
 assert sr['language']=='python' and sr['format']=='sbs.source-receipt/1' and sr['adapter']=='python-lifecycle/1' and sr['sourcePin']==pins[k] and sr['variant']==var and sr['effectiveSourceSHA']==sha(txt.encode()) and sr['irDigest']==digest(ir) and sr['sourceFacts']==ir['sourceReceipt'] and sr['adapterSHA']==sha((D/'adapter.py').read_bytes()) and sr['checkerSHA']==sha((D/'verify.py').read_bytes())
 assert sr['scope']==m['scope'] and sr['initialStates']==['state_0'] and sr['closure']=='all live rows land in qualified finite closure; unknown prefixes have no successor' and sr['horizon']=='unbounded internal closed harness relation; unknown external outcome not continued'
 acts=actions(k,op);assert sr['actions']==acts;rel=c['relation'];assert rel['kind']=='STEP_RELATION' and rel['format']=='sbs.semantic-receipt/1' and rel['sourceReceiptDigest']==digest(sr)
 st=[dict.fromkeys(m['globals'])];index={canonical(st[0]):0};nc=uc=ix=0
 for i,s in enumerate(st):
  assert len(st)<128
  assert sr['stateDomain'][i]=={'id':'state_'+str(i),'values':s}
  for a in acts:
   v=execute(ir,m,s,a)
   if v['sourceOutcome']=='unknown':to=None;uc+=1
   else:
    n=native(k,txt,m,s,a);assert n['afterPrefix']==v['afterPrefix'] and n['outcome']==v['outcome'] and n['external']==[{k:x for k,x in e.items() if k in ['id','args','outcome']} for e in v['journal'] if e['kind']=='external'];nc+=1
    ky=canonical(v['afterPrefix'])
    if ky not in index:index[ky]=len(st);st.append(v['afterPrefix'])
    to='state_'+str(index[ky])
   row={'stateId':'state_'+str(i),'actionId':a['id'],'environmentId':digest(a['choices']),'afterStateId':to,**v,'qualification':'external-prefix-only' if v['sourceOutcome']=='unknown' else 'exact-isolated-native-match'}
   assert row==rel['rows'][ix];ix+=1
 assert ix==len(rel['rows']) and len(st)==len(sr['stateDomain'])
 assert sr['nativeQualifiedRows']==nc and sr['unknownRows']==uc and c['nativeEvidence']['observations']==nc
 return {'name':name,'states':len(st),'actions':len(acts),'native':nc,'unknown':uc,'sourceLockstepNodes':match['checkedNodes'],'relationDigest':digest(rel)}
assert len(a['cases'])==len(expected)
for c,z in zip(a['cases'],expected):audit.append(check(c,z))
x=a['cases'][0];one=x['sourceReceipt']['actions'][0]
bad=copy.deepcopy(one);bad['params']['model_path']=4;r=execute(x['ir'],x['manifest'],x['sourceReceipt']['stateDomain'][0]['values'],bad);assert r['sourceOutcome']=='unknown' and not r['journal'] and r['afterPrefix'] is None
bad=copy.deepcopy(one);bad['choices']['processor']=[{'kind':'ok','value':3}];r=execute(x['ir'],x['manifest'],x['sourceReceipt']['stateDomain'][0]['values'],bad);assert r['sourceOutcome']=='unknown' and r['afterPrefix']['MODEL'] is not None and r['afterPrefix']['PROCESSOR'] is None
# Corrupt serialized row target, known order, or unknown continuation. Verify
# rejects not just mismatched digest.
tamper=[]
def reject(name,case,z,edit):
 c=copy.deepcopy(case);edit(c)
 try:check(c,z)
 except (AssertionError,ValueError,KeyError):tamper.append(name);return
 raise AssertionError('forged receipt accepted')
reject('target forged',x,expected[0],lambda c:c['relation']['rows'][0].__setitem__('afterStateId','state_0'))
reject('external journal order changed',x,expected[0],lambda c:c['relation']['rows'][0]['journal'].reverse())
reject('environment ID changed',x,expected[0],lambda c:c['relation']['rows'][0].__setitem__('environmentId','0'*64))
y=a['cases'][1]
def force(c):
 r=next(x for x in c['relation']['rows'] if x['sourceOutcome']=='unknown');r['afterStateId']='state_0'
reject('unknown continued',y,expected[1],force)
reject('source receipt changed',x,expected[0],lambda c:c['sourceReceipt'].__setitem__('scope',{}))
res={'format':'sbs.python-lifecycle-independent-semantic-check/1','artifactDigest':digest(a),'audit':audit,'runtimeAdmissionRejected':2,'receiptTamperRejected':tamper,'nativeTotal':sum(x['native'] for x in audit),'unknownTotal':sum(x['unknown'] for x in audit)}
(D/'check-result.json').write_text(canonical(res)+'\n');print(json.dumps(res,indent=2))
