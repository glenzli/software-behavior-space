"""The first automated assessment adapter: one frozen, already qualified ledger."""
from ..feedback.runtime import ROOT,sha,digest,canonical
from ..obligation import bridge,certificate as obligation
from ..obligation.machine import need
from ..environment import contract,certificate as native
from scripts.evaluate import documents

CASE='storybook'
LEDGER='experiments/obligation/receipts/storybook-source.json'
SHA='3c451e4d3d7da4a7c8e280f0b242aa80e7469dfa8fdb8dfc1e5056ab4e059cdc'
CLOCK='DECLARED_DRIVER_COMMAND_INCLUDING_IDLE_OR_REJECTION'
OBS='FULL_DECLARED_PRODUCT_STATE_ONLY'
GOALS=('NONBLOCKING_POLICY','UNRESTRICTED_PREFIX_SAFETY')


def load():
    need(sha((ROOT/LEDGER).read_bytes())==SHA,'ASSESS_LEDGER_PIN')
    doc=documents(ROOT/LEDGER,1_048_576)
    need(doc['seal']==obligation.ACCEPTED[CASE] and doc['source']['sourceSHA']==bridge.ORIGINS[CASE][3]
         and doc['liveRuntime']=='UNKNOWN','ASSESS_SOURCE_ADMISSION')
    bridge.validate(CASE,doc)
    return doc


def validate(request,doc):
    need(type(request) is dict and set(request)=={'format','source','requirement'}
         and request['format']=='sbs.assessment/1','ASSESS_REQUEST_SCHEMA')
    s=request['source'];r=request['requirement']
    need(type(s) is dict and set(s)=={'case','ledgerSHA','ledgerSeal','sourceSHA','sourceRef','approvedStages'}
         and s['case']==CASE and s['ledgerSHA']==SHA and s['ledgerSeal']==doc['seal']
         and s['sourceSHA']==doc['source']['sourceSHA'] and s['sourceRef']==doc['sourceRef'],
         'ASSESS_SOURCE_SCOPE')
    # At most one qualified archived acquisition per run. Do not skip a
    # ledger stage or retrospectively consume evidence before it is demanded.
    stages=s['approvedStages']
    need(type(stages) is list and 1<=len(stages)<=2 and all(type(x) is dict and set(x)=={'stage','semanticRef'}
         and type(x['stage']) is int and 0<=x['stage']<len(doc['stages'])
         and x['semanticRef']==doc['stages'][x['stage']]['semanticRef'] for x in stages),
         'ASSESS_STAGE_PINS')
    need(len(stages)==1 or stages[1]['stage']==stages[0]['stage']+1,'ASSESS_NO_STAGE_SKIP')
    need(type(r) is dict and set(r)=={'format','goal','clock','observation','H','due','always'}
         and r['format']=='sbs.assessment-requirement/1' and r['goal'] in GOALS and r['clock']==CLOCK
         and r['observation']==OBS and type(r['H']) is int and 1<=r['H']<=8,
         'ASSESS_REQUIREMENT_NOT_ADMITTED')
    # Independent monitor contract; never derive it from a prior proof.
    req={'format':'sbs.environment/1','H':r['H'],'due':r['due'],'always':r['always'],'windows':[]}
    contract.validate(CASE,req)
    actions=set(doc['requirement']['actions'])
    need(r['always']=='all' or set(r['always'])<=actions,'ASSESS_UNADMITTED_ACTION')
    return req,stages


def snapshot(doc,stage):
    return bridge.snapshot(doc,stage)


def relation_summary(doc,stage,snap):
    relation,states,actions,rows=snap
    need(digest(relation)==doc['stages'][stage]['semanticRef'] and len(rows)==len(states)*len(actions),
         'ASSESS_UNFILTERED_CARRIER')
    return {'case':CASE,'stage':stage,'ledgerSHA':SHA,'ledgerSeal':doc['seal'],'sourceSHA':doc['source']['sourceSHA'],
            'sourceRef':doc['sourceRef'],'semanticRef':digest(relation),'irDigest':doc['source']['irDigest'],
            'adapter':doc['source']['adapter'],'sourceScope':doc['source']['scope'],
            'sourceAssumption':doc['source']['assumption'],'initial':doc['source']['initial'],
            'declaredActions':list(actions),'states':len(states),'unfilteredRows':len(rows),
            'knownRows':sum(r['sourceOutcome']!='unknown' for r in rows.values()),
            'unknownRows':sum(r['sourceOutcome']=='unknown' for r in rows.values()),
            'policyFiltered':False,'completeCurrentStateActionCatalogue':True,
            'unresolvedContinuationCoverage':'NOT_QUALIFIED_BY_CATALOGUE' if any(r['sourceOutcome']=='unknown' for r in rows.values()) else 'NO_UNKNOWN_ROWS_IN_DECLARED_CATALOGUE',
            'actualSourceAdequacy':'CONDITIONAL_ARCHIVED_LEDGER_ONLY','liveRuntime':'UNKNOWN'}


def native_proof(req,stage,doc,previous=None):
    # Existing source/BIL admission + obligation monitor + full-information
    # solver and local proof check; never live capture.
    p=native.issue(CASE,req,live=False,stage=stage)
    need(p['origin']['stage']==stage and p['origin']['ledger']==doc['seal'] and p['origin']['source']==doc['source']
         and p['baseline']['binding']['source']==doc['stages'][stage]['semanticRef']
         and p['request']==req and p['liveRuntime']=='UNKNOWN','ASSESS_NATIVE_BINDING')
    if previous is not None:native.verify(p,previous)
    return p
