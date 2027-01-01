"""Feed actual TS-qualified stage tables into the exact prior generic evidence
cache/invalidation module from Wave's C++/Rust research; independent checker.
No native execution or source parsing in this bridge."""
import hashlib,sys,json,importlib.util
from pathlib import Path
PRE=Path('/Users/g4i/lab/code-formalization/experiments/observation-certificates/incremental-source')
if not PRE.exists():PRE=Path('/tmp/sbs-astra62-incremental-source-0101')
code=PRE/'evidence.py'
if hashlib.sha256(code.read_bytes()).hexdigest()!='905149221e47faada9a11eda81bd7f228f7f27b8a7dae5f31cd9607605962873':raise RuntimeError('generic accepted core drift')
spec=importlib.util.spec_from_file_location('accepted_generic_evidence',code);ev=importlib.util.module_from_spec(spec);spec.loader.exec_module(ev)
def ck(x,m):
 if not x:raise ValueError(m)
def arrkey(a):return json.dumps(a,separators=(',',':'))
def key_wh(r):return arrkey([r['width'],r['height']])
def key_png(r):return arrkey([r['width'],r['height'],r['length']])
def compose(g,l):
 return ['SHARED_GUARD',g[1]] if g[0]!='RETURN' else ['LOCAL_GUARD',l[1]] if l[0]!='RETURN' else ['REACH_UNKNOWN_ALLOCATION_BOUNDARY']
def receipt_boundary(b,name):
 # Source AST equivalence already mechanically established by source adapter.
 # Raw source/provenance changes remain separate; cache is semantic qualifier
 # only and must be rebound after re-extraction for comment-only changes.
 mode='guard' if name=='guard' else 'local'
 return ev.boundary('ts_'+mode,'TS bounded guard source adapter',{'normalized_semantic_key':b['semantic']['guardKey' if name=='guard' else 'localKey'],'parser':b['parser']},
    b['guardScope' if name=='guard' else 'pngScope'],['normal return or exact error payload','local prefix only'],b['unknown'])
def main(p):
 x=json.loads(Path(p).read_text());f=x['fixture'];wh=f['wh'];png=f['png'];b=x['baseline']
 gbb=receipt_boundary(b['boundary'],'guard');lbb=receipt_boundary(b['boundary'],'local')
 cg=ev.RowCache(gbb['boundary_sha256'],gbb['typed_scope']);cl=ev.RowCache(lbb['boundary_sha256'],lbb['typed_scope'])
 for k,v in b['guardTable'].items():cg.add(k,v,b['nativeEvidence']['guard']['streamSha256'])
 for k,v in b['localTable'].items():cl.add(k,v,b['nativeEvidence']['local']['streamSha256'])
 def dep(g,l):
  out={};vals={}
  for r in png:
   j=key_png(r);a=g[key_wh(r)];b=l[j];c=compose(a,b)
   out[j]={'gate':a,'local_if_reached':b if a[0]=='RETURN' else None,'combined':[a,b] if a[0]=='RETURN' else [a]}
   vals[j]={'gate':a,'local_if_reached':b if a[0]=='RETURN' else None,'combined':c}
  return out,vals
 bd,bv=dep(b['guardTable'],b['localTable'])
 old,_=ev.query_update({},bd,lambda k,o:bv[k][o])
 ck(all(b['combinedTable'][k]==v['combined']['value'] for k,v in old.items()),'baseline generic composition')
 out={}
 for name,c in x['cases'].items():
  inc=c['incremental'];full=c['full'];gb=receipt_boundary(inc['boundary'],'guard');lb=receipt_boundary(inc['boundary'],'local')
  expected_guard_reuse=gb['boundary_sha256']==gbb['boundary_sha256'];expected_local_reuse=lb['boundary_sha256']==lbb['boundary_sha256']
  ck(expected_guard_reuse==inc['sameSemanticGuard'] and expected_local_reuse==inc['sameSemanticLocal'],'semantic boundary agreement')
  # Same generic row cache logic as prior C++/Rust: changed semantic key cannot
  # use old source rows; exact qualified port reused only if key/scope match.
  reused={};refused={}
  for k,cache,boundary,rows,expected,src in [('guard',cg,gb,wh,expected_guard_reuse,inc['guardTable']),('local',cl,lb,png,expected_local_reuse,inc['localTable'])]:
   keys=[key_wh(r) if k=='guard' else key_png(r) for r in rows]
   if expected:
    pl=cache.plan(keys,boundary['boundary_sha256'],boundary['typed_scope'])
    ck(not pl['missing'] and all(cache.get(q)==src[q] for q in keys),'reused row mismatch');reused[k]=len(pl['known'])
   else:
    try:cache.plan(keys,boundary['boundary_sha256'],boundary['typed_scope'])
    except ValueError as e:refused[k]=str(e)
    else:raise ValueError('old source evidence reused on semantic change')
    ck(inc['qualifiedNativeRows'][k]==len(keys),'new source stage not native qualified')
  nd,nv=dep(inc['guardTable'],inc['localTable'])
  new,impact=ev.query_update(old,nd,lambda k,o:nv[k][o])
  ck(all(new[k][o]['value']==nv[k][o] for k in new for o in new[k]),'incremental coordinate mismatch')
  ck(all(new[k]['combined']['value']==full['combinedTable'][k]==inc['combinedTable'][k] for k in new),'full source/composed relation mismatch')
  for o,r in impact['affected'].items():ck(r['count']==inc['impact'][o]['recompute'],'generic and frontend impact disagreement')
  out[name]={'generic_stage_boundaries':{'guard':gb,'local':lb},'reused_qualified_rows':reused,'rejected_stale_stage_cache':refused,
   'generic_dependency_update':impact,'query_table_sha256':ev.digest(sorted(new.items())),'actual_source_full_and_incremental_equal':True}
 return {'schema':'SBS.CrossLanguageEvidenceBridge.1','prior_generic_evidence_sha256':hashlib.sha256(code.read_bytes()).hexdigest(),
   'baseline_boundaries':{'guard':gbb,'local':lbb},'cases':out,
   'scope':'same language-neutral RowCache and query_update from Wave, actual TS source/AST/native qualification generated separately; registered source evidence trusted, no app behavior promotion'}
if __name__=='__main__':print(json.dumps(main(sys.argv[1]),sort_keys=True,indent=2))
