"""Pure independent requirement evaluation on private derived view; old rows only compared AFTER view issuance."""
from pathlib import Path
from collections import Counter
import hashlib,json,importlib.util,re,subprocess,sys

if not __debug__ or sys.flags.optimize:
    raise ValueError('OPTIMIZED_RUNTIME_NOT_ADMITTED')
if len(sys.argv)!=1:
    raise ValueError('FIXED_ARCHIVE_REPLAY_NO_ARGUMENTS')
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
REL='experiments/wave-evidence-dependency/'
PIN_PATH=REL+'READ_PINS.sha256'
PIN_SHA='5ec73a49a12c4289fdb32e247ccc67eb30215e5ddad57dc9a19d215d5e4a5013'
H=lambda b:hashlib.sha256(b).hexdigest()
J=lambda x:json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()
LIMIT=8*1024*1024

def fixed_bytes(rel,limit=LIMIT):
    assert type(rel) is str and re.fullmatch(r'[A-Za-z0-9_./-]+',rel) and all(x and x not in ('.','..') for x in rel.split('/')),'ARCHIVE_RELATIVE_PATH'
    path=ROOT
    for part in rel.split('/'):
        path=path/part;assert not path.is_symlink(),'ARCHIVE_NOT_SYMLINK'
    assert path.is_file() and path.resolve()==path and 0<path.stat().st_size<=limit,'ARCHIVE_FILE_BOUND'
    with path.open('rb') as reader:b=reader.read(limit+1)
    assert 0<len(b)<=limit,'ARCHIVE_BYTE_BOUND'
    return b

pin_bytes=fixed_bytes(PIN_PATH,16384);assert H(pin_bytes)==PIN_SHA,'ARCHIVE_PIN_LIST_DRIFT'
pins={};pin_hashes={}
for line in pin_bytes.decode().splitlines():
    m=re.fullmatch(r'([0-9a-f]{64})  ([A-Za-z0-9_./-]+)',line)
    assert m and m[2] not in pins,'ARCHIVE_PIN_FORMAT'
    h,p=m.groups();b=fixed_bytes(p);assert H(b)==h,('ARCHIVE_PIN_DRIFT',p);pins[p]=b;pin_hashes[p]=h
assert len(pins)==27,'ARCHIVE_PIN_COUNT'
read=lambda p:json.loads(pins[p])

# This is the only subprocess: fixed archive-only pure Stage80 term interpreter
# reuse and exact old-output-byte comparison; not original source checker.
run=subprocess.run(['node','--max-old-space-size=96',str(HERE/'replay.mjs')],cwd=ROOT,
    capture_output=True,check=False,timeout=15)
assert run.returncode==0 and 0<len(run.stdout)<=4096,'ARCHIVE_PURE_REPLAY_FAILED'
assert json.loads(run.stdout)=={'catalogue':'2c37d4fcc2df6d4217572aca2a10e73ee1417302c16a5e624f9796d9361a98a3',
    'viewRef':'a2701210ed48d3cad035f65014bf0e54de581832de50aff20ddc62bf27140cfd',
    'counts':{'ORIGINAL_MISSING_OPEN':152,'OPEN_CLEAR_RESPONSE':104,'COMPLETE_NONCLEAR':248},
    'controls':11,'act':'UNKNOWN'},'ARCHIVE_REPLAY_RESULT'
# Existing pure predicate evaluator; no current qualification, AST or app.
ms=importlib.util.spec_from_file_location('pinned_monitor',ROOT/'src/feedback/monitor.py')
mod=importlib.util.module_from_spec(ms);ms.loader.exec_module(mod)
V=read(REL+'archive/VIEW.json');C=read(REL+'archive/CATALOGUE.json')
assert V['actualRuntime']=='UNKNOWN' and V['newSourceQualificationIssued'] is False and V['newActualRows']==0
assert V['actualRminus']==[] and V['actualRplus']=={'kind':'OPEN','carrierClosed':False}
assert H(J({k:v for k,v in C.items() if k!='catalogueRef'}))==C['catalogueRef']==V['catalogueRef']
assert H(J(V['request']))==V['viewRef']
ids={z['id']:z['name'] for z in C['definitions']}; active={z['id'] for z in V['request']['premises'] if z['status']=='CONDITIONAL_PREMISE_AVAILABLE'}
assert len(ids)==len(C['definitions'])==31
assert {ids[k] for k in set(ids)-active}=={'N:clear','W:clear'}
rows=V['rows'];assert len(rows)==len({x['parentPointRef'] for x in rows})==len({x['viewPointRef'] for x in rows})==504
# Compare privately to independent fixed oracle, not authority to produce V.
O=read(REL+'archive/oracle-result.json')
A={a['ref']:a for a in O['clearAfterResetPrefixCases']}
assert set(A)=={x['parentPointRef'] for x in rows if x['status']=='OPEN_CLEAR_RESPONSE'}
for x in rows:
    assert x['actualRuntime']=='UNKNOWN' and x['actualRminus']==[] and x['actualRplus']=={'kind':'OPEN','carrierClosed':False}
    used=x.get('support')or (x.get('knownPrefix')or {}).get('support',[])
    assert set(used)<=active and x['parentPointRef']!=x['viewPointRef']
    if x['status']=='OPEN_CLEAR_RESPONSE':
        a=A[x['parentPointRef']];k=x['knownPrefix'];assert x['completedClock'] is None and x['outcome'] is None and x['after'] is None
        assert k['completedClock']==a['prefix']['parentPrefixCompletionClock']==1 and k['observedLoad']==a['prefix']['observedLoad']==0
        assert len(k['sourceEvents'])==a['prefix']['prefixEventsCount']==4 and 'ClearOrdered' not in k['sourceEvents']
        assert x['firstOpen']['sourceAnchorRef']==a['prefix']['firstOpen']
        assert set(x['firstOpen']['missingNames'])=={'N:clear','W:clear'} and set(x['firstOpen']['missingPremiseRefs']).isdisjoint(active)
        assert x['conditionalTargetRminus']==[] and x['conditionalTargetRplus']=={'kind':'OPEN','carrierClosed':False}
    elif x['status']=='COMPLETE_NONCLEAR':
        assert x['completedClock']==2 and x['outcome']['kind']=='RETURN' and not x['outcome']['clearExpressionCount']
        assert x['conditionalTargetRminus']==x['conditionalTargetRplus']['rows']==[x['relationRef']]
        assert set(used).isdisjoint(set(ids)-active)
    else:assert x['status']=='ORIGINAL_MISSING_OPEN' and x['completedClock'] is None and x['knownPrefix'] is None
# Match old public condition observations only after construction. No row may
# re-enter the new proof or become new authority; old source condition was broader.
parent=read('experiments/raii-release/receipts/proof.json')['relation']
S={s['stateRef']:s['state'] for s in parent['carrier']};old={z['release']['pointRef']:z for z in parent['known']}
for x in rows:
    if x['status']=='COMPLETE_NONCLEAR':
        z=old[x['parentPointRef']];assert x['middle']==S[z['release']['afterStateRef']] and x['after']==S[z['collect']['afterStateRef']]
        assert x['outcome']['value'] is z['collect']['outcome']['value'] and x['completedClock']==z['bridge']['completedClock']
# Original same within-label order: all offered sorted carrier+slot, then all missing sorted carrier+slot.
rows=sorted(rows,key=lambda x:(not x['offer']['offered'],x['index'],x['params']['slot']))
requests=['g1-admitted','g1-all-positive','g1-attempt-slot0','g1-required-slot0','g2-local','g3-repeat']
def label(q,x):
    if x['params']['slot'] not in q['slots']:return 'NOT_SELECTED'
    take,why=mod.evaluate(q['where'],{'before':x['before'],'params':x['params']})
    if take is None:return 'UNKNOWN_SELECTION'
    if not take:return 'NOT_SELECTED'
    if not x['offer']['offered']:
        return {'ALL_REQUESTED_ATTEMPTS_COMPLETE':'OPEN_ORIGINAL_MISSING_ATTEMPT','REQUIRED_OFFER_AND_PAIR_COMPLETION':'MISSING_REQUIRED_OFFER'}.get(q['goal'],'OUTSIDE_ENTERED_DOMAIN')
    if x['status']!='COMPLETE_NONCLEAR':return x['status']
    if q['goal']=='REPEATED_COLLECT_AFTER_SUCCESS':
        return 'OPEN_CONTINUATION' if x['outcome']['value'] else 'OUTSIDE_SUCCESS_FILTER'
    y,why=mod.evaluate(q['forbidden'],{'before':x['before'],'params':x['params'],'outcome':x['outcome'],
                                       'afterPrefix':{'middle':x['middle'],'final':x['after'],'completedClock':x['completedClock']}})
    return 'UNKNOWN_OBSERVATION' if y is None else 'BAD' if y else 'PASS'
def status(c):
    return ('UNSAT' if c['BAD'] or c['MISSING_REQUIRED_OFFER'] else
        'UNKNOWN' if any(c[x] for x in ('OPEN_CLEAR_RESPONSE','OPEN_ORIGINAL_MISSING_ATTEMPT','OPEN_CONTINUATION','UNKNOWN_SELECTION','UNKNOWN_OBSERVATION')) else
        'SAT' if c['PASS'] else 'UNKNOWN')
goals=[]
for g,o in zip(requests,O['goals']):
    q=read('experiments/assessment-wave-pair/requests/'+g+'.json')['requirement']
    mod.validate(q['where']);mod.validate(q['forbidden']);membership={}
    # Need no fabricated journal observation; all six exact pinned syntax roles checked.
    def reads(e):
        if e[0]=='lit':return []
        if e[0]=='read':return [e[1:]]
        return [x for a in e[1:] for x in reads(a)]
    assert all(p[:2]!=['afterPrefix','journal'] for p in reads(q['forbidden']))
    for x in rows:membership.setdefault(label(q,x),[]).append(x['parentPointRef'])
    counts=Counter({k:len(v) for k,v in membership.items()});assert dict(counts)==o['newHypotheticalCounts']
    h=H(J(membership));assert h==o['groupMembershipDigest'] and status(counts)==o['newHypotheticalStatus']
    goals.append({'goal':g,'counts':dict(counts),'status':status(counts),'exactMembershipDigest':h})
out={'format':'private.wave.evidence-view-goal-calibration/1','viewRef':V['viewRef'],'catalogueRef':V['catalogueRef'],
     'checkedGoals':goals,'pointGoalChecks':len(rows)*len(goals),'originalClearPrefixOracleMatches':len(A),
     'retainedNonclearProjectedValueArchiveMatches':sum(x['status']=='COMPLETE_NONCLEAR' for x in rows),
     'priorOracleSHA':H(pins[REL+'archive/oracle-result.json']),
     'newSourceQualificationIssued':False,'actualRuntime':'UNKNOWN','monitor':'existing pinned pure feedback monitor, exact six fixed requirements only; no new current checker'}
assert J(out)+b'\n'==pins[REL+'archive/GOALS.json'],'ARCHIVE_GOAL_DERIVATION_CHANGED'
assert fixed_bytes(PIN_PATH,16384)==pin_bytes,'ARCHIVE_PIN_LIST_DRIFT'
for p,h in pin_hashes.items():assert H(fixed_bytes(p))==h,('ARCHIVE_PIN_DRIFT',p)
print(json.dumps({'checked':True,**out},sort_keys=True,separators=(',',':'),ensure_ascii=False))
