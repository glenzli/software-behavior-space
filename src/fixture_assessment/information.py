"""Fixed Wave information-boundary calibration; not a solver or observation authority."""
from collections import defaultdict,Counter
from .admission import need
from src.feedback.runtime import canonical

FACTS=['readerCount', 'readerZero', 'readerExactlyOne', 'retiredNonempty', 'slot0Active', 'slot1Active', 'current', 'fuel', 'retiredOrdered']
MINIMAL={'G1_admitted_release': [['readerCount'], ['readerZero', 'readerExactlyOne'], ['readerExactlyOne', 'slot0Active'], ['readerZero', 'slot1Active'], ['readerExactlyOne', 'slot1Active'], ['slot0Active', 'slot1Active']], 'G1_required_offer': [['readerCount', 'slot0Active'], ['readerExactlyOne', 'slot0Active'], ['readerCount', 'slot1Active'], ['readerZero', 'slot1Active'], ['readerExactlyOne', 'slot1Active'], ['slot0Active', 'slot1Active']], 'G2_no_publish': [['retiredNonempty'], ['retiredOrdered']], 'G3_all_after_success': [], 'G3_nonzero_reader_region': [['readerCount'], ['readerZero'], ['readerExactlyOne', 'slot0Active'], ['readerExactlyOne', 'slot1Active'], ['slot0Active', 'slot1Active']]}

def issue(ctx):
 gcert,source,proofs,statuses,init,step,graph=ctx
 S=graph['full']['states'];E=[x['edges'] for x in graph['full']['rows']]
 idx={(q['i'],q['action']):i for i,q in enumerate(graph['requests'])}
 need(len(S)==252 and len(idx)==1402,'INFO_CARRIER')
 facts=FACTS;whole=(1<<len(facts))-1
 def mask(fs):
  need(len(fs)==len(set(fs)) and set(fs)<=set(facts),'INFO_FACT_NAMES')
  return sum(1<<facts.index(f) for f in fs)
 def names(m):return [f for i,f in enumerate(facts) if m>>i&1]
 def vals(s):return (s['readers'],s['readers']==0,s['readers']==1,bool(s['retired']),s['slots'][0]!='X',s['slots'][1]!='X',s['current'],s['fuel'],tuple(s['retired']))
 V=list(map(vals,S))
 def delta(i,j):return [f for f,x,y in zip(facts,V[i],V[j]) if x!=y]
 parts={}
 def partition(m):
  if m not in parts:
   groups=defaultdict(list);ps=[i for i in range(len(facts)) if m>>i&1]
   for i,v in enumerate(V):groups[tuple(v[p] for p in ps)].append(i)
   classes=list(groups.values());parts[m]=(classes,{s:i for i,c in enumerate(classes) for s in c})
  return parts[m]
 def join(i,j,m):
  need(not (mask(delta(i,j))&m),'INFO_JOIN_FACT_MISMATCH')
  return {'from':i,'to':j,'retained':names(m),'blockerFacts':delta(i,j),'identityPreserved':i==j}
 def edge(i,a):
  z=E[i][a];return {'from':i,'action':a,'to':z['to'],'out':z['out'],'nativeIndex':idx[i,a]}
 false=[i for i in range(len(S)) if E[i]['collect']['out'] is False]
 true=[i for i in range(len(S)) if E[i]['collect']['out'] is True]
 post=sorted({E[i]['collect']['to'] for i in true})
 legal=[i for i in false if 'release:0' in E[i]]
 safe=[i for i in legal if S[i]['readers']==1];unsafe=[i for i in legal if S[i]['readers']==2]
 nonzero=[i for i in post if S[i]['readers']>0];zero=[i for i in post if S[i]['readers']==0]
 need((len(false),len(true),len(post),len(legal),len(safe),len(unsafe),len(nonzero),len(zero))==(168,84,70,132,36,96,60,10),'INFO_INITIAL_CENSUS')
 for i in legal:
  j=E[i]['release:0']['to'];need(E[j]['collect']['out']==(S[i]['readers']==1),'INFO_G1_FULL_TRUTH')
 # Stage61 already verified all lift/frame rows; bind qualified clear/endpoint semantics
 # for each distinct projected cell through original monitor helper.
 representatives={}
 for i,s in enumerate(S):representatives.setdefault((s['readers'],bool(s['retired'])),i)
 need(len(representatives)==6,'INFO_SOURCE_CELLS')
 for (n,b),i in representatives.items():need(step(i)['deltaClear']==int(n==0),'INFO_CLEAR_SOURCE')
 ap=['acquire:0','acquire:1','collect','peek:0','peek:1','release:0','release:1']
 # Post-true invariant closed in the fixed old graph, not new source current provider.
 need(set(post)=={i for i,s in enumerate(S) if not s['retired']} and
  all(E[i]['collect']['to']==i for i,s in enumerate(S) if s['readers']>0),'INFO_INVARIANT_CARRIER')
 for i in post:
  need(not S[i]['retired'],'INFO_TRUE_POST')
  for a in ap:
   if a in E[i]:
    e=E[i][a];need(e['to'] in post and (a!='collect' or e['out'] is True),'INFO_NO_PUBLISH_INVARIANT')
  j=i
  # If releases are admitted, every post-true start can reach zero legally.
  while S[j]['readers']>0:
   a=next(a for a in ap if a.startswith('release:') and a in E[j]);j=E[j][a]['to']
  need(S[j]['readers']==0 and E[j]['collect']['to']==j,'INFO_G3_NONPUBLISH_COUNTEREXAMPLE')
  need(E[i]['collect']['to']==i,'INFO_COLLECT_POST_FIXED')
 def phase1(ma,strong):
  C,K=partition(ma);left=sorted({i for s in safe for i in C[K[s]]})
  if strong and any('release:0' not in E[i] for i in left):return None
  return {E[i]['release:0']['to'] for i in left if 'release:0' in E[i]}
 def phase2(mb):
  C,K=partition(mb);return {i for i in range(len(S)) if all(E[k]['collect']['out'] is True for k in C[K[i]])}
 def g1(ma,mb,strong):
  mids=phase1(ma,strong);return mids is not None and mids<=phase2(mb)
 def g2(m):
  C,K=partition(m);return all(not S[j]['retired'] for i in post for j in C[K[i]])
 def g3(m,starts):
  C,K=partition(m);return all(S[j]['readers']>0 for i in starts for j in C[K[i]])
 def positive(goal,m):
  if goal=='G1_admitted_release':return g1(m,m,False)
  if goal=='G1_required_offer':return g1(m,m,True)
  if goal=='G2_no_publish':return g2(m)
  if goal=='G3_nonzero_reader_region':return g3(m,nonzero)
  return False # genuine zero-reader bad already proved
 # A negative witness at each maximal excluded mask: retain only the tested facts,
 # expose full state joins, actual old edge refs, and no actual runtime error claim.
 def negative(goal,m):
  C,K=partition(m)
  if goal.startswith('G1_'):
   strong=goal=='G1_required_offer'
   for i in safe:
    for j in C[K[i]]:
     if 'release:0' not in E[j]:
      if strong:return {'kind':'MISSING_REQUIRED_MODEL_OFFER','initial':i,'joins':[join(i,j,m)],
        'missing':'release:0','actualFailureClaim':False}
      continue
     v=E[j]['release:0']['to']
     for k in C[K[v]]:
      if E[k]['collect']['out'] is False:
       return {'kind':'MODEL_RISK_FALSE_COLLECT','initial':i,'joins':[join(i,j,m),join(v,k,m)],
        'edges':[edge(j,'release:0'),edge(k,'collect')],'actualFailureClaim':False}
  elif goal=='G2_no_publish':
   # Strong pair: all remaining seven candidate facts equal; retired facts alone differ.
   i,j=24,28
   need(i in post and j in false and set(delta(i,j))=={'retiredNonempty','retiredOrdered'} and K[i]==K[j],'INFO_G2_NEGATIVE')
   return {'kind':'SPURIOUS_MODEL_FALSE_COLLECT','initial':i,'joins':[join(i,j,m)],
            'edges':[edge(j,'collect')],'actualFailureClaim':False}
  else:
   starts=post if goal=='G3_all_after_success' else nonzero
   for i in starts:
    for j in C[K[i]]:
     if S[j]['readers']!=0:continue
     v=E[j]['collect']['to'];need(S[v]['readers']==0 and E[v]['collect']['to']==v,'INFO_CLEAR_WITNESS')
     return {'kind':'MODEL_TWO_CLEAR_OCCURRENCES','initial':i,'joins':[join(i,j,m),join(v,v,m)],
         'edges':[edge(j,'collect'),edge(v,'collect')],'clearOrdinals':[1,2],
         'genuineConditionalModelBad':i==j,'actualFailureClaim':False}
  raise ValueError('INFO_MISSING_NEGATIVE_WITNESS:'+goal)
 goals={}
 for goal,fs in MINIMAL.items():
  ps=sorted(map(mask,fs),key=lambda m:(m.bit_count(),m))
  need(len(ps)==len(set(ps)) and all(not any(p!=q and (p&q)==p for q in ps) for p in ps),'INFO_ANTICHAIN')
  need(all(positive(goal,m) for m in ps),'INFO_POSITIVE')
  # Monotone closure: actual policy is fixed, retaining more facts only removes
  # artificial joins. The complement's maxima are a finite Boolean calculation.
  known={m for m in range(whole+1) if any((p&m)==p for p in ps)}
  ns=[m for m in range(whole+1) if m not in known and all((m|(1<<i)) in known for i in range(len(facts)) if not (m>>i&1))]
  witnesses=[{'maximalInfeasible':names(m),'risk':negative(goal,m)} for m in ns]
  for m in range(whole+1):
   no=any((m&q)==m for q in ns)
   need(no!=(m in known),'INFO_DUAL_COVER')
  best=min((m.bit_count() for m in ps),default=None)
  goals[goal]={'feasibleMasks':len(known),'inclusionMinimal':[names(m) for m in ps],
    'maximalInfeasibleWitnesses':witnesses,'minimumUnitCost':best,
    'unitMinimum':[names(m) for m in ps if m.bit_count()==best],
    'authority':'CONDITIONAL_OLD_MODEL_NO_NEW_OBSERVATION_OR_SOURCE_AUTHORITY'}
 # Exact boundary-dependent minima need only budget<=3 once feasible pairs at
 # that bound exist. Finite fixed calibration, not a general optimizer.
 budget=[m for m in range(whole+1) if m.bit_count()<=3]
 P2={m:phase2(m) for m in budget}
 per={}
 for strong in (False,True):
  best=4;pairs=[]
  for a in budget:
   mids=phase1(a,strong)
   if mids is None:continue
   for b in budget:
    cost=a.bit_count()+b.bit_count()
    if cost>3 or cost>best or not mids<=P2[b]:continue
    if cost<best:best=cost;pairs=[]
    pairs.append({'beforeRelease':names(a),'beforeCollect':names(b)})
  need(best==(3 if strong else 2),'INFO_BOUNDARY_MIN_COST')
  per['requiredOffer' if strong else 'admittedRelease']={'minimumUnitFactsAcrossTwoBoundaries':best,'optimalPairs':pairs,
     'scope':'HYPOTHETICAL_UNIT_FACT_COST_FIXED_TWO_JOIN_PLAN_NOT_REAL_READS'}
 sp={'actualSafeStart':25,'actualReleaseDestination':74,'actualCollectReturn':True,
     'joinBeforeRelease':join(25,59,mask(['retiredNonempty'])),'candidateRelease':edge(59,'release:0'),
     'joinBeforeCollect':join(34,35,mask(['slot0Active'])),'candidateCollect':edge(35,'collect')}
 need(E[25]['release:0']['to']==74 and E[74]['collect']['out'] is True and
   sp['candidateRelease']['to']==34 and sp['candidateCollect']['out'] is False,'INFO_TWO_JOINS')
 counts={'falseCollectBeforeCount':168,'trueCollectBeforeCount':84,'distinctTruePostCount':70,
   'falseStatesRelease0Admitted':132,'G1OneReaderSuccess':36,'G1TwoReaderFailure':96,
   'G2NoPublishClosedStates':70,'G3ZeroReaderAfterTrueGenuineModelBad':10,'G3NonzeroCollectOnlySafeRegion':60,
   'G3NoPublishWithReleasesHasModelBadStarts':70}
 return {'format':'sbs.fixed-wave-info-calibration/1','scope':'STAGE38_OLD_CLOSED_FIXTURE_DECORATED_UPPER_WITH_ARTIFICIAL_PROJECTION_JOINS',
  'scopeDetails':{'G1':'post-false, release0, collect; conditional safe n1 start, exact offer variant separately',
     'G2':'post-true, all old admitted non-publish commands, collective return property only',
     'G3':'post-true, collect-only, at most one projected source clear; nonzero region conditional',
     'cost':'one named candidate fact, not bits, runtime, source or reader capability'},
  'facts':facts,'counts':counts,'goals':goals,'perBoundaryG1':per,'twoJoinSpuriousG1':sp,
  'dualCover':{'masks':whole+1,'positiveChecks':sum(len(v['inclusionMinimal']) for v in goals.values()),
    'negativeWitnessChecks':sum(len(v['maximalInfeasibleWitnesses']) for v in goals.values()),
    'monotonicity':'retaining more fixed facts removes only artificial joins; original model paths preserved',
    'allMasksCertifiedByExtremalChecks':True},
  'actualRuntime':'UNKNOWN','newActualRows':0,'mayPromoteLive':False}

def check(ctx,candidate):
 expected=issue(ctx)
 need(canonical(candidate)==canonical(expected),'FIXTURE_INFO_RECONSTRUCTION')
 return expected
