"""Standalone stdin JSON qualification/verification/step tool; no app exec."""
import json,sys
from adapter import compile_source,execute,Unsupported,digest,canonical,sha,D
from verify import verify
def run(q):
 op=q['operation'];src=q['source'];manifest=q['manifest']
 if not isinstance(src,str) or len(src.encode())>1024*1024:return {'status':'UNKNOWN','reason':'source input outside byte budget'}
 if op=='qualify':
  r=compile_source(src,manifest)
  if r['status']=='QUALIFIED':
   r['lockstep']=verify(src,manifest,r['ir'])
   r['adapterSHA']=sha((D/'adapter.py').read_bytes());r['checkerSHA']=sha((D/'verify.py').read_bytes())
  return r
 if op in ('verify','step'):
  ir=q['ir'];v=verify(src,manifest,ir)
  if op=='verify':return {'status':'QUALIFIED','lockstep':v,'irDigest':digest(ir)}
  r=execute(ir,manifest,q['state'],q['action'])
  return {'status':'UNKNOWN' if r['sourceOutcome']=='unknown' else 'QUALIFIED','step':r,'irDigest':digest(ir)}
 return {'status':'UNKNOWN','reason':'unsupported operation'}
if __name__=='__main__':
 try:
  q=json.load(sys.stdin);print(canonical(run(q)))
 except (Unsupported,ValueError,KeyError,TypeError,AssertionError,SyntaxError) as e:print(canonical({'status':'UNKNOWN','reason':str(e)}))
