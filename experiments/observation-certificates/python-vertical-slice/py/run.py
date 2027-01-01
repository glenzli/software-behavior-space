import json,pathlib,subprocess,copy,sys
from adapter import *
from verify import verify
from fixtures import emb,ocr,actions,native
D=pathlib.Path(__file__).parent;R=pathlib.Path.home()/'lab/infer-runtime';S=pathlib.Path.home()/'lab/code-formalization';REV='3eaf67c5d98d8f9789ee86cf90e200fe5d1a2911';SR='43fb80ab6fee852a620f2265a7e2b7852f30d2cf'
def git(r,*a):return subprocess.check_output(['git','-C',str(r),*a])
source_files={'emb':'workers/embeddinggemma2_worker.py','ocr':'workers/ocr_worker.py'}
source={k:git(R,'show',REV+':'+p).decode() for k,p in source_files.items()}
pins={k:{'file':p,'revision':REV,'gitBlob':git(R,'rev-parse',REV+':'+p).decode().strip(),'sha256':sha(source[k].encode())} for k,p in source_files.items()}
for k,p in source_files.items():assert source[k].encode()==(R/p).read_bytes()
assert sha(git(S,'show',SR+':experiments/observation-certificates/python-lifecycle/frontend.py'))==sha((D/'lifecycle-frontend.py').read_bytes())
emb_fix=source['emb'].replace('        MODEL = load_embedding_model(Path(path))','        loaded_model = load_embedding_model(Path(path))').replace('        PROCESSOR = AutoProcessor.from_pretrained(path, local_files_only=True, trust_remote_code=False)','        loaded_processor = AutoProcessor.from_pretrained(path, local_files_only=True, trust_remote_code=False)').replace('    MODEL_PATH = path\n    return MODEL, PROCESSOR','    MODEL = loaded_model\n    PROCESSOR = loaded_processor\n    MODEL_PATH = path\n    return MODEL, PROCESSOR')
ocr_mut=source['ocr'].replace('    from paddleocr import PaddleOCR\n','    OCR_MODEL_IDENTITY = identity\n    from paddleocr import PaddleOCR\n',1).replace('    OCR_MODEL_IDENTITY = identity\n    return OCR_ENGINE','    return OCR_ENGINE',1)
assert emb_fix!=source['emb'] and ocr_mut!=source['ocr']
def closure(name,kind,txt,manifest,acts,variant):
 compiled=compile_source(txt,manifest);assert compiled['status']=='QUALIFIED',compiled
 ir=compiled['ir'];ck=verify(txt,manifest,ir);initial=dict.fromkeys(manifest['globals']);states=[initial];ids={canonical(initial):0};rows=[];native_count=unknown_count=0
 for i,s in enumerate(states):
  assert len(states)<128
  for a in acts:
   result=execute(ir,manifest,s,a)
   if result['sourceOutcome']=='unknown':to=None;unknown_count+=1
   else:
    n=native(kind,txt,manifest,s,a);assert n['outcome']==result['outcome'] and n['afterPrefix']==result['afterPrefix'],(name,s,a,n,result)
    assert n['external']==[{k:v for k,v in e.items() if k in ['id','args','outcome']} for e in result['journal'] if e['kind']=='external'],(name,s,a,n,result)
    native_count+=1;k=canonical(result['afterPrefix'])
    if k not in ids:ids[k]=len(states);states.append(result['afterPrefix'])
    to='state_'+str(ids[k])
   rows.append({'stateId':'state_'+str(i),'actionId':a['id'],'environmentId':digest(a['choices']),'afterStateId':to,**result,'qualification':'external-prefix-only' if result['sourceOutcome']=='unknown' else 'exact-isolated-native-match'})
 assert len(rows)==len(states)*len(acts)
 header={'format':'sbs.source-receipt/1','language':'python','adapter':'python-lifecycle/1','adapterSHA':sha((D/'adapter.py').read_bytes()),'checkerSHA':sha((D/'verify.py').read_bytes()),'sourcePin':pins[kind],'variant':variant,'effectiveSourceSHA':sha(txt.encode()),'irDigest':digest(ir),'sourceFacts':ir['sourceReceipt'],'initialStates':['state_0'],'stateDomain':[{'id':'state_'+str(i),'values':s} for i,s in enumerate(states)],'actions':acts,'scope':manifest['scope'],'closure':'all live rows land in qualified finite closure; unknown prefixes have no successor','horizon':'unbounded internal closed harness relation; unknown external outcome not continued','opaqueObligations':['manifest exact external bindings and operand types','synthetic reference identity and environment scripts only','known caught exceptions live under harness; not production worker occurrence'],'nativeQualifiedRows':native_count,'unknownRows':unknown_count}
 return {'name':name,'kind':kind,'manifest':manifest,'sourceReceipt':header,'ir':ir,'lockstep':ck,'relation':{'kind':'STEP_RELATION','format':'sbs.semantic-receipt/1','sourceReceiptDigest':digest(header),'rows':rows},'nativeEvidence':{'mode':'direct isolated CPython original function, controlled external stubs','observations':native_count},'stats':{'states':len(states),'actions':len(acts),'native':native_count,'unknown':unknown_count,'nodes':ck['checkedNodes']}}
cases=[]
for name,kind,txt,m,open,variant in [('embedding','emb',source['emb'],emb,False,'fixed-original'),('embedding-open','emb',source['emb'],emb,True,'fixed-original'),('embedding-private-repair','emb',emb_fix,emb,False,'private-counterfactual'),('ocr','ocr',source['ocr'],ocr,False,'fixed-original'),('ocr-open','ocr',source['ocr'],ocr,True,'fixed-original'),('ocr-private-mutation','ocr',ocr_mut,ocr,False,'private-counterfactual')]:
 c=closure(name,kind,txt,m,actions(kind,open),variant);print(name,c['stats'],file=sys.stderr);cases.append(c)
def reject(txt,m):
 q=compile_source(txt,m);assert q['status']=='UNKNOWN',q;return q
unsupported=[
 {'name':'unqualified processor option','result':reject(source['emb'].replace('trust_remote_code=False','trust_remote_code=True',1),emb)},
 {'name':'unqualified OCR engine arg','result':reject(source['ocr'].replace('device="cpu"','device="gpu"',1),ocr)},
 {'name':'unqualified dynamic assignment','result':reject(source['ocr'].replace('    OCR_MODEL_IDENTITY = identity','    OCR_MODEL_IDENTITY = getattr(OCR_ENGINE, "identity")',1),ocr)},
 {'name':'shadowed external local','result':reject(source['emb'].replace('    torch.set_num_threads(4)','    load_embedding_model = None\n    torch.set_num_threads(4)',1),emb)},
 {'name':'effectful captured argument','result':reject(source['emb'].replace('load_embedding_model(Path(path))','load_embedding_model(Path(str(path)))',1),emb)},
 {'name':'unknown try/finally syntax','result':reject(source['emb'].replace('    MODEL_PATH = path\n    return MODEL, PROCESSOR','    try:\n        MODEL_PATH = path\n    finally:\n        pass\n    return MODEL, PROCESSOR',1),emb)}
]
# Independent checker negative tests: source AST unchanged; corrupt claimed IR,
# not just hash. Verify must fail before any actual native code execution.
tamper=[]
def caught(name,ir,txt,m,edit):
 v=copy.deepcopy(ir);edit(v)
 try:verify(txt,m,v)
 except (ValueError,AssertionError,KeyError,TypeError):tamper.append(name);return
 raise AssertionError('forged IR survived '+name)
base=cases[0]['ir']
caught('source anchor',base,source['emb'],emb,lambda x:x['body'][1]['at'].__setitem__('sha256','0'*64))
caught('erased global write',base,source['emb'],emb,lambda x:x['body'].pop(-2))
caught('false local/global slot',base,source['emb'],emb,lambda x:x['body'][-2].__setitem__('storage','local'))
caught('changed identity guard',base,source['emb'],emb,lambda x:x['body'][2]['test'].__setitem__('name','is'))
scope_index=next(i for i,n in enumerate(cases[3]['ir']['body']) if n['op']=='scope')
caught('swapped nested context order',cases[3]['ir'],source['ocr'],ocr,lambda x:x['body'][scope_index]['scopes'].reverse())
caught('changed external cap ID',cases[3]['ir'],source['ocr'],ocr,lambda x:x['body'][scope_index]['body'][0]['value'].__setitem__('id','wrong'))
caught('scope escalation',base,source['emb'],emb,lambda x:x['sourceReceipt']['scope'].__setitem__('episode','production'))
out={'format':'sbs.python-lifecycle-adapter-experiment/1','version':1,'pins':pins,'SBSRevision':SR,'legacySHA':sha((D/'lifecycle-frontend.py').read_bytes()),'cases':cases,'unsupported':unsupported,'tamperRejected':tamper}
(D/'adapter-results.json').write_text(canonical(out)+'\n');(D/'embedding-private-repair.py.txt').write_text(emb_fix);(D/'ocr-private-mutation.py.txt').write_text(ocr_mut)
(D/'manifests.json').write_text(canonical({'embedding':emb,'ocr':ocr})+'\n')
print(digest(out))
