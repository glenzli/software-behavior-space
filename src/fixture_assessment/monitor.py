"""Qualified complete-collect monitor products and precise unqualified frontier."""
from src.feedback.runtime import canonical,digest
from src.horizon_rank import rank
from .admission import need,CLEAR,ENDPOINT_FORBIDDEN,REQUESTS
def build_case(ctx,name,start,cap):
 gcert,source,proofs,statuses,init,step,graph=ctx
 first=step(start);target=first['to'];again=step(target)
 need(again['to']==target and first['deltaClear']==again['deltaClear'],'QUALIFIED_FIXED_POINT')
 if cap is None:
  coords=[(start,None)]+([] if target==start else [(target,None)])
 elif first['deltaClear']==0:
  coords=[(start,0)]+([] if target==start else [(target,0)])
 else:
  coords=[(start,0)]+[(target,i) for i in range(1,cap+1)]
 ids={x:'state_'+str(i) for i,x in enumerate(coords)}
 need(len(ids)==len(coords),'PRODUCT_IDENTITY')
 rows={};residuals={};transfers={}
 for i,c in coords:
  sid=ids[i,c];q=step(i);j=q['to'];delta=q['deltaClear']
  c2=None if cap is None else min(cap+1,c+delta)
  bad=cap is not None and c2>cap
  residuals[sid]={'fullState':i,'clearCount':c,'counterRetained':cap is not None}
  transfers[sid]={**q,'beforeClearCount':c,'afterClearCount':c2,'bad':bad,
    'meaning':'EACH_COMPLETED_METHOD_OCCURRENCE_REPLAYS_CONDITIONAL_JOURNAL_NOT_REUSES_PHYSICAL_EVENT'}
  rows[sid]={'collect':{'kind':'bad','reason':'CLEAR_THRESHOLD_EXCEEDED_AT_QUALIFIED_COMPLETED_METHOD_BOUNDARY'} if bad
    else {'kind':'pass','to':ids[j,c2]}}
 arena={'initial':'state_0','H':'all','actions':['collect'],'rows':rows,'required':{s:['collect'] for s in rows}}
 masks={s:['collect'] for s in rows}
 scope={'authority':'FIXED_STAGE38_SERIAL_FIXTURE_MODEL_CONDITIONAL_CLOSURE_NOT_CURRENT_SOURCE_COMPOSITION',
  'sourceQualificationRef':source['qualificationRef'],'glueSeal':gcert['seal'],'initialization':init(start),'modelGraphSHA':gcert['graphSHA'],
  'clock':'SERIAL_METHOD_COMPLETION_FOR_DECLARED_COLLECT_ONLY','schedule':'ALL_OFFERED_ARE_COLLECT_ONLY_NO_INTERVENING_ENVIRONMENT_STEP',
  'ownerEpochFrame':'SAME_SYMBOLIC_FIXTURE_OWNER_EPOCH_RETAINED_A_B_IN_CLOSED_GRAPH',
  'monitor':{'clearSelector':CLEAR,'endpointForbidden':ENDPOINT_FORBIDDEN,'cap':cap,'counter':'SATURATE_AT_CAP_PLUS_ONE_IF_RETAINED',
  'meaning':'COUNT_QUALIFIED_SOURCE_CLEAR_OCCURRENCES_SINCE_DECLARED_ENTRY_NOT_PHYSICAL_WRITES'},
  'productStateRef':digest(residuals),'orderedTransferRef':digest(transfers),'runtime':'UNKNOWN','actualRuntimeRows':0}
 return {'id':name,'arena':arena,'masks':masks,'scope':scope,'residuals':residuals,'transfers':transfers}
def certify(case,p):
 a=case['arena'];m=case['masks'];s=case['scope'];x=rank.verify(a,m,s,p)
 need(x['checked'] and p['first']['unknown'] is None and p['first']['blocked'] is None,'CLOSED_MODEL_RANK')
 h=p['first']['bad'];first=None if h is None else h['phase']//2
 cap=s['monitor']['cap'];sid='state_0';q=case['transfers'][sid];want=cap+1 if cap is not None and q['deltaClear']==1 else None
 need(first==want,'FIRST_BAD_FORMULA')
 witnesses=[]
 if h:
  # Rebind each recorded witness occurrence, not reuse row ID as event identity.
  for k,command in enumerate(h['word'],1):
   t=case['transfers'][sid]
   witnesses.append({'invocationOrdinal':k,'command':command,'from':t['from'],'to':t['to'],'relationRef':t['qualRowRef'],
     'clearOccurrence':None if t['clearAnchor'] is None else {'methodOrdinal':k,'journalIndex':1,'sourceAnchor':t['clearAnchor']},
     'completedClock':1,'clearCountAfter':t['afterClearCount'],'bad':t['bad']})
   edge=a['rows'][sid][command]
   if k<len(h['word']):need(edge['kind']=='pass','WITNESS_PASS');sid=edge['to']
   else:need(edge['kind']=='bad' and t['bad'],'WITNESS_BAD')
 horizons=sorted({0,1,2,3,4,6,100})
 queries=[{'completedMethodHorizon':k,**rank.query(p,k)} for k in horizons]
 need(all(z['status']==('SAT' if first is None or z['completedMethodHorizon']<first else 'UNSAT') for z in queries),'HORIZON_FORMULA')
 return {'rank':p,'verification':x,'firstBadCompletedMethod':first,'maximumKnownSafeCompletedPrefix':None if first is None else first-1,
   'allFiniteModelHorizonsSafe':first is None,'endpointInvariantHeldForAllTransitions':True,
   'queries':queries,'conditionalBadWitness':witnesses,'actualRuntime':'UNKNOWN','newActualRows':0}
def mixed(ctx):
 gcert,source,proofs,statuses,init,step,graph=ctx
 # Specific previously declared OPEN, not a new guessed publish parameter.
 row=proofs['publish-open']['nativeProof']['roster']['rows'][0];q=step(25)
 need(q['to']==25 and q['outcome']['value'] is False and q['deltaClear']==0 and q['projectionAfter']==row['before'] and row['params']=={'sessionSymbol':'A'} and row['status']=='OPEN','OPEN_MATCH')
 need(all(row[k] is None for k in ('after','outcome','journal','relationRef','completedClock')),'FALSE_OPEN')
 return {'id':'collect-then-declared-open-publish','initialization':init(25),'requestedCommands':['collect','publish:A','collect'],
  'knownCompletedPrefix':[{'ordinal':1,**q}],'knownCompletedMethodCount':1,
  'firstUnqualifiedFrontier':{'ordinalInRequestedWord':2,'lastKnownCompleteClock':1,'action':'publish:A',
    'pointRef':row['pointRef'],'before':row['before'],'params':row['params'],'reason':row['reason'],'completedClock':None,'after':None,'outcome':None,'journal':None,
    'qualification':'OPEN_SOURCE','noCompletionRankPhaseAssigned':True},
  'knownPrefixEndpointMonitor':'PASS','wholeRequestedSequenceStatus':'UNKNOWN','remainingCommandsNotEvaluated':['collect'],
  'rationale':'Existing Stage38 publish capture not independently linked as current Stage58/59 language-qualified method; never import an unknown successor',
  'actualRuntime':'UNKNOWN','newActualRows':0}

def issue(ctx):
 cases=[]
 for spec in REQUESTS:
  c=build_case(ctx,*spec)
  p=rank.issue(c['arena'],c['masks'],c['scope'])
  cases.append({**c,**certify(c,p)})
 return {'cases':cases,'mixed':mixed(ctx)}
def check(ctx,candidate):
 need(type(candidate) is dict and set(candidate)=={'cases','mixed'} and len(candidate['cases'])==len(REQUESTS),'FIXTURE_MONITOR_ROSTER')
 rows=[]
 for spec,z in zip(REQUESTS,candidate['cases'],strict=True):
  c=build_case(ctx,*spec)
  rows.append({**c,**certify(c,z['rank'])})
 expected={'cases':rows,'mixed':mixed(ctx)}
 need(canonical(candidate)==canonical(expected),'FIXTURE_MONITOR_RECONSTRUCTION')
 return expected
