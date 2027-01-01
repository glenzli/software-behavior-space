"""Fixed Wave fixture composition intake. No general solver, parser, provider execution or source execution."""
from pathlib import Path
from collections import Counter
import copy,gzip,hashlib,json
ROOT=Path(__file__).resolve().parents[2]
A='experiments/state-erasure/archive/'
PINS={
 A+'graph.json.gz':'d10309fcca12ebecf65db30bd345d13697392f73d879095e7155129cb57bd78b',
 A+'native.json.gz':'79037b79ba6cc808a23305b3ef086106990d38ee638ca38ee7f418a7a68f36e5',
 A+'input.txt':'21d462cd50eb0a27da5f8c0f9aa73ce536aac8f70703f4264b1cd955745ebd8b',
 A+'probe.cpp':'0a496cfec95a17a701b31f5b78d5428501d6925e953f8264856bd5f20078ad53',
 A+'original.hpp':'639210ea0fb3bff98c36f75cf378796ca79344388be4780fa89bae55968c83ec',
 'experiments/state-erasure/receipts/proof.json':'45338b934e291928c8f98309046ba1b3ea0bf4512a7861613fb32a5ea321a82b',
 'experiments/cpp-qualification/receipts/proof.json':'69c315c0f3ab255c2655096927fd89600737091e0ce343039030adbbaa269bcb',
 'experiments/rust-lookup-obligations/receipts/proof.json':'2e2ffd396a02356549ccbb8bd215d43a16f7b9b81b1e71d04535c3d04ac6131c',
 'experiments/rust-lookup-obligations/archive/docket.json':'891db00245903959aadc1ad71f82c589759169193f738251df7b0c5d046dc47c',
 'experiments/qualified-cut/receipts/proof.json':'bbc33f4b4c54812491781414166e4b225496a653cbbe0c1f0b8da34c0ab1e025',
 'experiments/weak-cut/receipts/proof.json':'9d501e61a8f9ed7e475d9fc3346e570190ae70fc7f985d8d649952ee6e3a30f6'}
sha=lambda b:hashlib.sha256(b).hexdigest()
def canonical(x):return json.dumps(x,ensure_ascii=False,separators=(',',':'),sort_keys=True,allow_nan=False)
digest=lambda x:sha(canonical(x).encode())
TOOL_PATHS=('src/partial_glue/__init__.py','src/partial_glue/certificate.py','scripts/partial_glue.py')
def tools():return {f:sha((ROOT/f).read_bytes()) for f in TOOL_PATHS}
def need(ok,msg):
 if not ok:raise ValueError(msg)
def raw(f):
 p=ROOT/f;need(p.is_file() and p.stat().st_size<=8388608,'PARTIAL_GLUE_ARCHIVE_LIMIT')
 b=p.read_bytes();need(sha(b)==PINS[f],'PARTIAL_GLUE_PIN_DRIFT:'+f);return b
def prior_seal_shape(x):
 # Their native encoding is not duplicated here; exact file pins fixed above.
 need(type(x['seal']) is str and len(x['seal'])==64,'OLD_SEAL_SHAPE')
def issue():
 program=tools();data={p:raw(p) for p in PINS}
 gbytes=gzip.decompress(data[A+'graph.json.gz']);nbytes=gzip.decompress(data[A+'native.json.gz'])
 g=json.loads(gbytes);native=json.loads(nbytes)
 gsha=sha(gbytes);nsha=sha(nbytes)
 old=json.loads(data['experiments/state-erasure/receipts/proof.json']);prior_seal_shape(old)
 cpp=json.loads(data['experiments/cpp-qualification/receipts/proof.json']);prior_seal_shape(cpp)
 cut=json.loads(data['experiments/qualified-cut/receipts/proof.json']);prior_seal_shape(cut)
 weak=json.loads(data['experiments/weak-cut/receipts/proof.json']);prior_seal_shape(weak)
 rust=json.loads(data['experiments/rust-lookup-obligations/receipts/proof.json']);prior_seal_shape(rust)
 docket=json.loads(data['experiments/rust-lookup-obligations/archive/docket.json']);prior_seal_shape(docket)
 scope=old['scope'];rel=cpp['relations'][0]['relation']
 need(gsha==scope['graphSHA']==native['graphSHA'] and nsha==scope['nativeSHA'] and scope['ownerCount']==1 and
   scope['readerSlots']==2 and scope['publicationFuel']==3 and scope['retainedExternalOwners'] is True and scope['liveRuntime']=='UNKNOWN' and
   rel['composition']=='NOT_QUALIFIED' and rel['lineage']['stage38Seal']==old['seal'] and rel['lineage']['stage42Seal']==cut['seal'] and
   rel['scope']['clockKind']=='SERIAL_METHOD_COMPLETION' and cpp['historical']['sourceEvidence']['nativeSHA']==nsha and
   scope['sourceSHA']==g['source']==native['source']==PINS[A+'original.hpp'] and native['probeSHA']==PINS[A+'probe.cpp'],'SCOPE')
 # Source proof references only: no attempt to parse/re-execute the fixture.
 probe=data[A+'probe.cpp'].decode()
 need('Fixture f;std::string before,after,answer;' in probe and 'before=f.state();answer=f.run(action);after=f.state();' in probe and
   'slots[action-8].reset();return "null";' in probe and 'case 2:return owner.collectRetired()?"true":"false";' in probe,'PROBE_CONTROL_ANCHOR')
 states=g['full']['states'];rows=g['full']['rows'];req=g['requests'];observed=native['results'];initial=g['full']['initial'];actions=scope['actions']
 need(len(states)==252 and len(req)==len(observed)==1402,'CARRIER')
 inputs=[list(map(int,line.split())) for line in data[A+'input.txt'].decode().splitlines()]
 need(len(inputs)==len(req),'TRIAL_COUNT')
 by={(q['i'],q['action']):i for i,q in enumerate(req)}
 need(len(by)==len(req) and sum(len(z['edges']) for z in rows)==len(req),'EDGE_ROSTER')
 for i,(q,m,inp) in enumerate(zip(req,observed,inputs,strict=True)):
  need(inp[0]==len(inp)-1==len(q['path']) and [actions[j] for j in inp[1:]]==q['path'],'TRIAL_INPUT')
  j=initial
  for a in q['path'][:-1]:j=rows[j]['edges'][a]['to']
  z=rows[j]['edges'][q['action']]
  need(q['i']==j and q['expected']==z and q['path'][-1]==q['action'] and
       m=={'before':states[j],'after':states[z['to']],'out':z['out']},'HISTORICAL_EDGE')
 p=lambda i:(states[i]['readers'],bool(states[i]['retired']))
 def projection(i):
  n,b=p(i);return {'readerCount':n,'retiredNonempty':b}
 cell={ (q['before']['readerCount'],q['before']['retiredNonempty']):q for q in rel['rows']}
 need(len(cell)==6 and set(cell)=={(n,b) for n in range(3) for b in [False,True]},'CPP_CARRIER')
 # Conditional fibre lift for this one target method. No source-global completeness claim.
 for j in range(len(states)):
  q=cell[p(j)];c=rows[j]['edges']['collect'];s=states[j];t=states[c['to']]
  need(q['Rminus']==q['Rplus']['rows']==[q['relationRef']] and q['Rplus']['carrierClosed'] is True and
       q['exit']=={'kind':'RETURN_TO_CALLER','completedBoundary':True} and q['after']==projection(c['to']) and
       q['outcome']=={'kind':'RETURN','type':'bool','value':c['out']} and q['before']==projection(j),'FIBRE_LIFT')
  expect=copy.deepcopy(s)
  if s['readers']==0:expect['retired']=[]
  need(t==expect and c['out']==(not bool(t['retired'])),'COLLECT_FRAME')
  need([e['access'] for e in q['journal']]==(['READ','WRITE','READ','EXIT'] if s['readers']==0 else ['READ','READ','EXIT']),
       'ORDERED_JOURNAL')
 # All release→collect joins, not repeated iteration. Hash references label model states, not physical allocations.
 def sref(i):return digest({'graphSHA':gsha,'stateIndex':i,'modelState':states[i]})
 def eref(i):return digest({'nativeSHA':nsha,'trialIndex':i,'request':req[i],'observed':observed[i]})
 def glue(i,a,j,k=None):
  if k is None:k=j
  left=by[i,a];right=by[k,'collect'];end=rows[k]['edges']['collect']['to'];cr=cell[p(k)]
  return {'leftTrialIndex':left,'rightTrialIndex':right,'leftNativeRef':eref(left),'rightNativeRef':eref(right),
          'beforeState':i,'afterLeftState':j,'beforeRightState':k,'finalState':end,'afterLeftRef':sref(j),'beforeRightRef':sref(k),
          'projectedMiddle':projection(j),'collectPointRef':cr['pointRef'],'collectRelationRef':cr['relationRef']}
 entries=[];leftCounts=Counter();rightCounts=Counter(p(i) for i in range(len(states)))
 rhsByFinal=Counter((p(k),rows[k]['edges']['collect']['to']) for k in range(len(states)))
 trueCount=wrongSameFinal=0
 for i,z in enumerate(rows):
  for a,e in sorted(z['edges'].items()):
   if not a.startswith('release:'):continue
   j=e['to'];slot=int(a[-1]);s=states[i];t=states[j];expected=copy.deepcopy(s)
   need(s['slots'][slot]!='X' and s['readers']>0 and e['out'] is None,'RELEASE_ENTRY')
   expected['readers']-=1;expected['slots'][slot]='X'
   need(t==expected,'RELEASE_FRAME')
   entries.append(glue(i,a,j));leftCounts[p(j)]+=1
   trueCount+=1;wrongSameFinal+=rhsByFinal[p(j),rows[j]['edges']['collect']['to']]-1
 naiveCount=sum(leftCounts[p]*rightCounts[p] for p in leftCounts)
 wrongFinal=naiveCount-trueCount-wrongSameFinal
 need((len(entries),naiveCount,trueCount,wrongFinal,wrongSameFinal)==(352,16944,352,16460,132),'COUNTS')
 # Independent direct enumeration checks the count formula, still no runtime calls.
 checkCounter=Counter()
 for a in entries:
  j=a['afterLeftState']
  for k in range(len(states)):
   if p(j)!=p(k):continue
   checkCounter['exact' if j==k else 'wrongSameFinal' if rows[j]['edges']['collect']['to']==rows[k]['edges']['collect']['to'] else 'wrongFinal']+=1
 need(checkCounter==Counter(exact=352,wrongSameFinal=132,wrongFinal=16460),'COUNT_INDEPENDENT')
 positive=glue(25,'release:0',74)
 need(positive['leftTrialIndex']==179 and positive['rightTrialIndex']==507 and positive['finalState']==16 and
      req[507]['path'][:-1]==req[179]['path'] and positive['afterLeftRef']==positive['beforeRightRef'],'POSITIVE')
 # One archived later trial really executes both prefix and final commands in same f;
 # only penultimate post/final before and final result captured there.
 positive.update(path=req[507]['path'],leftPriorCaptureTrial=179,containingTrial=507,
   ownerBinder='one f.owner in containing trial 507',epochBinder='one fresh Fixture lifetime in containing trial 507, A/B retained',
   actorTransport='same serial fixture driver; engaged Read slot0 refers to f.owner; next case2 calls f.owner.collectRetired',
   leftInvocation={'fixtureCommandOrdinal':3,'action':'release:0','completion':'FIXTURE_COMMAND_COMPLETE'},
   rightInvocation={'fixtureCommandOrdinal':4,'action':'collect','completion':'RETURN_TO_CALLER'},
   clockTransport={'left':'STAGE38_SERIAL_FIXTURE_COMMAND_COMPLETION','right':'STAGE58_SERIAL_METHOD_COMPLETION',
    'common':'FIXED_SERIAL_FIXTURE_COMMAND_COMPLETION','reason':'case2 contains one collectRetired method call, no extra fixture command',
    'count':2,'physicalTime':None},
   frame={'releaseProjectionWrites':['readers','slots[0]'],'collectProjectionWrites':['retired'],
    'distinctModelSlotsOnly':True,'allOtherRecordedFieldsPreservedByEachAction':True,'externalOwnership':'fixture premise, not physical heap frame'},
   statuses={'modelWitness':'QUALIFIED_CONDITIONAL_FIXED_FIXTURE_PATH','finalCapture':'NATIVE_ARCHIVED_FINAL_EDGE_ONLY',
    'leftBeforeAndResultCapture':'SEPARATE_TRIAL_179_NOT_SAME_PHYSICAL_OBSERVATION','noNewActualTraceRows':True})
 negative1=glue(25,'release:0',74,76)
 negative2=glue(26,'release:0',76,88)
 need(negative1['afterLeftRef']!=negative1['beforeRightRef'] and negative1['finalState']!=16 and
      negative2['afterLeftRef']!=negative2['beforeRightRef'] and negative2['finalState']==rows[76]['edges']['collect']['to']==17,'NEGATIVE')
 negative1['disposition']='REJECT_MISMATCHED_FULL_INTERMEDIATE_AND_WRONG_FINAL'
 negative2['disposition']='REJECT_MISMATCHED_FULL_INTERMEDIATE_DESPITE_EQUAL_FINAL'
 # Rust exact projected old rows are illustrative, not newly bound to Wave or actual lookup.
 oldby={x['action']['id']:x for x in cut['results']}
 gate=oldby['cancel-gate']['rows'][0]
 c1=next(r for r in oldby['claim1']['rows'] if r['before']['lifecycle']==1)
 c2=next(r for r in oldby['claim2']['rows'] if r['before']['lifecycle']==1)
 need(gate['after']==c1['after']==c2['before'] and gate['exit']['kind']=='PREFIX_BOUNDARY' and
      c1['exit']['kind']=='CONTROL_CONTINUATION' and c1['outcome']['value']=='observed_cancelled' and
      oldby['claim2']['action']['controlRequires']=={'kind':'PRIOR_SCOPED_EXIT','actionId':'claim1','result':'observed_cancelled','sameResource':True,'sameInvocation':True},'RUST_CONTROL')
 need(oldby['claim1']['sourceRef']!=rel['lineage']['sourceRef'] and oldby['claim2']['clockKind']=='ATOMIC_MICROSTEP' and
      rel['scope']['clockKind']=='SERIAL_METHOD_COMPLETION','CROSS_CLOCK_RESOURCE')
 need(oldby['lookup']['status']==oldby['cancel-tail']['status']=='UNKNOWN' and
      rust['relationBoundary']['newActualRows']==0 and rust['relationBoundary']['pointRef'] is None and
      rust['relationBoundary']['clockKind']=='UNQUALIFIED' and rust['relationBoundary']['Rminus']==[] and
      rust['relationBoundary']['Rplus']=={'kind':'OPEN','carrierClosed':False} and
      docket['adapterBoundary']['actualSourceAdequacy']=='UNKNOWN' and
      weak['result']['actualMethodCompletion']=='UNKNOWN','RUST_OPEN')
 rr={'equalProjectedMiddleButWrongExit':{'gateRow':gate['relationRef'],'requiredClaim1Row':c1['relationRef'],'claim2Row':c2['relationRef'],
       'lifecycle':1,'rejected':'different predecessor action and owned invocation continuation; prefix not completion'},
       'lookupToClaim1':'OPEN_NO_QUALIFIED_RESOURCE_OR_EPOCH_TRANSPORT','cancelGateTail':'OPEN_NO_COMPLETE_EXIT',
       'waveToRust':'NO_COMMON_RESOURCE_CLOCK_OR_OWNER','priorStage48':'EXISTING_CONDITIONAL_MICROSTEP_ONLY'}
 counts={'releaseEdges':352,'collectFibres':252,'projectedEqualityPairs':naiveCount,'exactJointModelStatePairs':trueCount,
         'wrongIntermediatePairs':naiveCount-trueCount,'wrongFullFinal':wrongFinal,'sameFullFinalWrongIntermediate':wrongSameFinal,
         'actualRuntimeErrorsInferred':0,'cellCounts':[{'readerCount':k[0],'retiredNonempty':k[1],'releaseDestinationCount':leftCounts[k],
         'collectBeforeCount':rightCounts[k]} for k in sorted(rightCounts)]}
 body={'format':'sbs.partial-glue/1','inputs':PINS,'tools':program,'oldSeals':{'stage38':old['seal'],'stage42':cut['seal'],'stage48':weak['seal'],'stage57':rust['seal'],'stage58':cpp['seal']},
       'sourceRef':rel['sourceRef'],'qualificationRef':rel['qualificationRef'],'graphSHA':gsha,'nativeSHA':nsha,'counts':counts,
       'certificateScope':'CLOSED_STAGE38_SERIAL_FIXTURE_GRAPH_CONDITIONAL_ONLY_NO_PHYSICAL_IDENTITY_OR_GLOBAL_SOURCE_PROMOTION',
       'bridgePolicy':{'thisPositive':'IDENTICAL_FULL_BOUNDARY_NO_INTERVENING_ENVIRONMENT_EDGE',
          'interveningEnvironment':'REQUIRES_INDEPENDENT_FINE_RELATION_IDENTITY_AUTHORITY_FRAME_CLOCK',
          'noClockOrOwnerTransportByProjection':True,'openContinuation':'RETAIN_QUALIFIED_PREFIX_NO_COMPLETED_EXIT',
          'actualRuntimeEvidence':'HISTORICAL_FINAL_CAPTURE_NOT_NEW_ACTUAL_CHAIN'},
       'projectedLift':{'sourceQualificationRef':rel['qualificationRef'],'fullGraphRef':gsha,'preimagesChecked':252,'conditionalFrame':'fuel/current/callback/readers/slots retained; retired[] iff reader count zero, else retained',
                        'scope':'existing finite graph, same owner and epoch, no new method qualification'},
       'validJoinEntries':entries,'validJoinEntriesSHA':digest(entries),'positive':positive,
       'negativeWrongFinal':negative1,'negativeSameFinalWrongMiddle':negative2,'rustBoundary':rr,
       'newActualRows':0,'actualRuntime':'UNKNOWN','liveRuntime':'UNKNOWN','mayPromoteLive':False}
 need(tools()==program,'PARTIAL_GLUE_TOOL_DRIFT');return {**body,'seal':digest(body)}
def check(c):
 need(type(c) is dict and c.get('format')=='sbs.partial-glue/1' and c.get('liveRuntime')=='UNKNOWN' and c.get('mayPromoteLive') is False and
      canonical(c.get('inputs'))==canonical(PINS) and canonical(c.get('tools'))==canonical(tools()),'PARTIAL_GLUE_RECEIPT_SCOPE')
 need(c.get('seal')==digest({k:v for k,v in c.items() if k!='seal'}),'PARTIAL_GLUE_CANDIDATE_SEAL')
 need(canonical(c)==canonical(issue()),'PARTIAL_GLUE_INDEPENDENT_REPLAY_MISMATCH')
 return summary(c)

def summary(c):
 return {'checked':True,'seal':c['seal'],'scope':c['certificateScope'],'counts':c['counts'],
         'validJoinEntriesSHA':c['validJoinEntriesSHA'],'positive':{k:c['positive'][k] for k in
          ('beforeState','afterLeftState','beforeRightState','finalState','leftTrialIndex','rightTrialIndex','collectRelationRef')},
         'bridgePolicy':c['bridgePolicy'],'rustBoundary':c['rustBoundary'],'newActualRows':0,
         'actualRuntime':'UNKNOWN','liveRuntime':'UNKNOWN','mayPromoteLive':False}
