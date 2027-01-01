"""Explicit Stage56 roster extension, retaining the existing metadata engine.

No assessment provider is registered here; these are identified archived proof
records already verified through their published provider entry. Existing
Stage56 inventory/engine remains immutable and replayable.
"""
from collections import Counter
from ..feedback.runtime import ROOT,canonical,digest,files,sha
from ..obligation.machine import need
from ..certificate_dag import dag
from scripts.evaluate import documents
from . import impact

EXTENSION='experiments/assessment-impact-catalog/inventory-extension.json'
EXTENSION_SHA='39ffb3cb5ae0a277044dbafa1ceddc5717978844afa590bd47389b68f3f1b998'
CPP='CPP_SINGLE_METHOD_ARCHIVE'
_NAMES=('reader-count-preserved','zero-clears-even-empty','never-write-empty','mixed-accept','mixed-no-write','publish-open')


def tools():
    t=impact.toolpins();own=files(EXTENSION,'scripts/assessment_impact_catalog.py','src/assessment/impact_catalog.py')
    need(own[EXTENSION]==EXTENSION_SHA and t[impact.INVENTORY]==impact.INVENTORY_SHA,'IMPACT_CATALOG_INVENTORY_PIN')
    return {**t,**own}


def inventory():
    base,providers,want=impact.expected_inventory()
    need(sha((ROOT/EXTENSION).read_bytes())==EXTENSION_SHA,'IMPACT_CATALOG_EXTENSION_PIN')
    e=documents(ROOT/EXTENSION,262_144)
    need(e['format']=='sbs.assessment-impact-roster-extension/1' and e['baseInventorySHA']==impact.INVENTORY_SHA
         and e['provider']['provider']==CPP and CPP not in providers and len(e['certificates'])==6,
         'IMPACT_CATALOG_EXTENSION_SCOPE')
    p=e['provider'];providers={**providers,CPP:p};want=dict(want)
    def add(n,h):
        impact.safe_name(n)
        need(type(h) is str and len(h)==64 and all(k in '0123456789abcdef' for k in h)
             and (n not in want or want[n]==h),'IMPACT_CATALOG_PIN')
        want[n]=h
    for n,h in p['pins'].items():add(n,h)
    need(p['pins'][p['sourceReceipt']['path']]==p['sourceReceipt']['sha256'],'IMPACT_CATALOG_SOURCE_PIN')
    ids={x['id'] for x in base['certificates']};paths={x[k] for x in base['certificates'] for k in ('requestPath','proofPath')}
    for name,c in zip(_NAMES,e['certificates'],strict=True):
        need(c['id']==CPP+':'+name and c['id'] not in ids and c['provider']==CPP and
             c['dependencyRef']==p['dependencyRef'] and c['typedScope']['provider']==CPP
             and c['typedScope']['clock']=='SERIAL_METHOD_COMPLETION'
             and c['typedScope']['goal']=='ALL_DECLARED_SINGLE_METHOD_COMPLETIONS'
             and c['archivedPrimaryStatus'] in ('SAT','UNSAT','UNKNOWN'),'IMPACT_CATALOG_RECORD')
        ids.add(c['id'])
        for n,h in ((c['requestPath'],c['requestSHA']),(c['proofPath'],c['proofSHA'])):
            need(n not in paths,'IMPACT_CATALOG_DUPLICATE_ARTIFACT');paths.add(n);add(n,h)
    reg={'format':'sbs.assessment-impact-roster/1','scope':e['scope'],'providers':list(providers.values()),
         'certificates':base['certificates']+e['certificates']}
    need(len(ids)==15 and len(providers)==4 and len(paths)==30,'IMPACT_CATALOG_ROSTER')
    return reg,providers,want


def issue(request=None):
    t=tools();reg,providers,want=inventory()
    seen={n:impact.observe(n) for n in sorted(want)}
    verified=impact.verify_archives(reg,providers,seen)
    overlay=impact.scenario(request,want);actual=not overlay;selected=dict(seen);additions=[]
    if overlay:
        need(all(impact.exact(seen[n],h) for n,h in want.items()),'IMPACT_SCENARIO_REQUIRES_EXACT_CURRENT_BASELINE')
        for c in overlay:
            if c['kind']=='ADDED_PROVIDER_CANDIDATE':
                additions.append({**c,'admission':'UNREGISTERED_CANDIDATE_REQUIRES_INDEPENDENT_QUALIFICATION'})
            else:selected[c['path']]={'kind':'HYPOTHETICAL_CHANGED_BYTES','sha256':c['sha256']}
    expected={n:{'kind':'OBSERVED_BYTES','sha256':h} for n,h in want.items()}
    ep,er=impact.dag_inputs(reg,providers,expected)
    base=dag.issue({'basis':'REGISTERED_EXPECTED_BYTE_VECTOR_ONLY'},ep,er)
    primitive,rules=impact.dag_inputs(reg,providers,selected)
    epoch={'basis':'ACTUAL_FIXED_PATH_SCAN' if actual else 'HYPOTHETICAL_OVERLAY','vectorRef':digest(selected)}
    result=dag.issue(epoch,primitive,rules,old=base);dag.check(epoch,primitive,rules,result.receipt,old=base)
    cases=[]
    for c in reg['certificates']:
        r=result.records['result:'+c['id']]['ports'];status=r['status']['value'];g=r['gaps']['value']
        cases.append({'id':c['id'],'provider':c['provider'],'typedScope':c['typedScope'],
                      'archivedPrimaryStatus':c['archivedPrimaryStatus'],'archivedProofSeal':c['proofSeal'],
                      'actualArchiveIdentityVerified':verified[c['id']]['archiveIdentityVerified'],
                      'actualRequestArtifactVerified':verified[c['id']]['requestArtifactVerified'],
                      'recordStatus':status,'changedDependencies':g['changed'],'reverificationPlan':g['reverificationPlan'],
                      'currentMathematicalStatus':'UNKNOWN_UNTIL_CURRENT_REQUALIFICATION_OR_RECHECK' if g['changed'] else
                          'EXACT_PINNED_ARCHIVED_CONDITIONAL_RESULT_NOT_RECHECKED',
                      'nativeReverificationPerformed':False,'actualRuntime':'UNKNOWN','mayPromoteLive':False})
    counts=Counter(c['recordStatus'] for c in cases)
    report={'format':'sbs.assessment-impact-report/1','basis':epoch['basis'],'scope':reg['scope'],
            'registeredProviders':len(providers),'registeredCertificates':len(cases),'uniqueFixedFiles':len(want),
            'observedDifferences':impact.changes(want,seen),'plannedDifferences':impact.changes(want,selected),
            'addedProviderCandidates':additions,'counts':dict(counts),'cases':cases,'dagPlanOnly':result.receipt['work'],
            'semanticProofReuseClaim':False,'nativeReverificationPerformed':False,'actualRuntime':'UNKNOWN',
            'mayPromoteLive':False,'actualProbeExecuted':False}
    need(tools()==t and all(impact.observe(n)==v for n,v in seen.items()),'IMPACT_CATALOG_BYTES_CHANGED_DURING_SCAN')
    body={'format':'sbs.assessment-impact-proof/2','request':request,'baseInventorySHA':impact.INVENTORY_SHA,
          'inventoryExtensionSHA':EXTENSION_SHA,'tools':t,'observed':seen,'metadataDAG':result.receipt,
          'report':report,'actualRuntime':'UNKNOWN','mayPromoteLive':False}
    return {**body,'seal':digest(body)}


def check(request,p):
    need(type(p) is dict and p.get('format')=='sbs.assessment-impact-proof/2' and
         p.get('seal')==digest({k:v for k,v in p.items() if k!='seal'}),'IMPACT_CATALOG_PROOF_SEAL')
    e=issue(request);need(canonical(p)==canonical(e),'IMPACT_CATALOG_REPLAY')
    return summary(e)


summary=impact.summary
