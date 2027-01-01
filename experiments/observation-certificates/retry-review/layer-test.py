import json,copy
from layered import *
call=lambda name,outcome='ok':{'kind':'call','name':name,'outcome':outcome}
uncertain={'kind':'unqualified-prefix'}
def live(target,kind='normal-live'):
 return {'journal':[],'outcome':kind,'qualified_post':True,'target':target}
def event(before=True):
 return {'journal':[call('sticky'),uncertain] if before else [uncertain,call('sticky')],'outcome':'unknown'}
stop={'journal':[],'outcome':'known-stop'}
# Specific test: an ordered known event precedes later unknown and cannot
# be erased by suffix uncertainty; converse first unknown isn't bad.
assert classify_step(event(True))=={'kind':'bad'}
assert classify_step(event(False))=={'kind':'unknown'}
assert classify_step({'journal':[call('sticky','throw')],'outcome':'known-stop'})=={'kind':'stop'}
assert classify_step({'journal':[],'outcome':'caught-exception-live','qualified_post':False})=={'kind':'unknown'}
assert classify_step(live('A','caught-exception-live'))=={'kind':'pass','target':'A'}
actions=['advanceAlt','advance','halt','opaque','eventFirst','eventAlt','unknownFirst','recover','disabled']
# State A admits opaque but no evidence. State C genuinely stops. Disabled
# label is present in global vocabulary but deliberately not admitted.
base={
 'A':{'admit':['advanceAlt','advance','halt','opaque'],'source':{'advanceAlt':live('B'),'advance':live('B'),'halt':stop}},
 'B':{'admit':['eventFirst','eventAlt','unknownFirst','recover'],'source':{'eventFirst':event(True),'eventAlt':event(True),'unknownFirst':event(False),'recover':live('A','caught-exception-live')}},
 'C':{'admit':['halt'],'source':{'halt':stop}}
}
graph={'maxDepth':3,'actions':actions,'rows':[]}
for r in range(4):
 for s,b in base.items():
    graph['rows'].append({'state':s,'remaining':r,'admitted':b['admit'][:] if r else [],'evidence':[{'action':a,'edge':classify_step(z)} for a,z in b['source'].items()] if r else []})
# Hand-supplied ranks, not a solver. A can reach first event only via
# an admitted step to B then event, so needs ≥2 remaining steps.
D={t:[] for t in T};F={t:[] for t in T}
for r in range(4):
 for s in base:
  d=1 if r and s=='B' else 2 if r>=2 and s=='A' else None
  u=1 if r and s in ('A','B') else None
  D['bad'].append(d);D['unknown'].append(u)
  F['bad'].append('eventFirst' if d==1 else 'advanceAlt' if d==2 else None)
  F['unknown'].append('opaque' if u and s=='A' else 'unknownFirst' if u and s=='B' else None)
keys=validate(graph,D,F)
rows=normalize_layers(graph)[1]
assert len(keys)==12
queries=[('A',1,1),('A',2,2),('A',1,2),('A',2,3),('C',2,3),('C',2,2),('B',0,0),('B',1,1)]
results={f'{s}:{r}:{h}':report(graph,D,F,s,r,h) for s,r,h in queries}
assert results['A:1:1']=={'status':'unknown','distance':1,'first':'opaque'}
assert results['A:2:2']=={'status':'bad','distance':2,'first':'advanceAlt'}
assert results['A:1:2']=={'status':'OUT_OF_SCOPE','qualified_remaining':1,'typed_unknown_in_qualified_prefix':1}
assert results['A:2:3']['known_bad_witness_in_qualified_prefix']==2
assert results['C:2:3']['safe_through_qualified_prefix_only']==2
assert results['B:0:0']['status']=='safe'
assert report(graph,D,F,'B',0,0,'bad-now')=={'status':'INITIAL_VIOLATION','distance':0}
assert report(graph,D,F,'B',0,0,'unknown-now')=={'status':'INITIAL_UNQUALIFIED','distance':0}
def reject(name,g,d,f):
 try:validate(g,d,f)
 except ValueError as e:return {name:str(e)}
 raise AssertionError('unexpected acceptance '+name)
controls={}
i=keys.index(('A',2));x=copy.deepcopy(F);x['bad'][i]='advance';controls.update(reject('later_tie_not_canonical',graph,D,x))
i=keys.index(('A',1));x=copy.deepcopy(D);x['bad'][i]=2;controls.update(reject('rank_beyond_remaining',graph,x,F))
g=copy.deepcopy(graph);i=keys.index(('A',1));g['rows'][i]['evidence'].append({'action':'opaque','edge':{'kind':'stop'}});controls.update(reject('missing_as_stop',g,D,F))
g=copy.deepcopy(graph);i=keys.index(('C',1));g['rows'][i]['evidence']=[];controls.update(reject('known_stop_removed_not_silently_safe',g,D,F))
g=copy.deepcopy(graph);i=keys.index(('A',1));g['rows'][i]['evidence'].append({'action':'disabled','edge':{'kind':'bad'}});controls.update(reject('disabled_action_inserted',g,D,F))
g=copy.deepcopy(graph);i=keys.index(('B',0));g['rows'][i]['admitted']=['eventFirst'];controls.update(reject('depth_zero_fabricated_action',g,D,F))
g=copy.deepcopy(graph);i=keys.index(('B',1));g['rows'][i]['evidence'][2]['edge']={'kind':'bad'};controls.update(reject('unknown_before_event_forged_bad',g,D,F))
print(json.dumps({'scope':'declared synthetic finite depth evidence only; no source/solver/production claims',
 'validated_layer_nodes':len(keys),'normalized_admitted_edges':sum(len(r) for r in rows),'ranks':D,'first':F,'query_results':results,'initial_violation_separate':True,'controls':controls,
 'source_monitor_controls':{'event_before_unknown':'bad','unknown_before_event':'unknown','failed_call_not_event':'stop','unqualified_caught_exception':'unknown','qualified_caught_exception':'pass'}},sort_keys=True,indent=2))
