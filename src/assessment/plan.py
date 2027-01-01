"""Read the native loss/frontier proof and locate exact current source gaps.

No search over strategies, tests or source effects. No actual probe execution.
"""
from collections import deque
from ..feedback.runtime import canonical,digest
from ..obligation import bridge
from ..obligation.machine import need
from ..capabilities import evidence

STEP=('sourceOutcome','afterPrefix','journal','outcome')


def _tables(proof):
    states,by_value=evidence._states(proof['product'])
    rows={(r['stateId'],r['actionId']):r for r in proof['product']['rows']}
    need(len(rows)==len(proof['product']['rows']),'ASSESS_PRODUCT_ROWS')
    return states,by_value,rows


def primary_status(proof,goal):
    if goal=='NONBLOCKING_POLICY':return proof['solution']['status']
    return {'PROVED_CONDITIONAL':'SAT','MODEL_COUNTEREXAMPLE':'UNSAT','UNKNOWN':'UNKNOWN'}[proof['baseline']['result']['status']]


def _loss_gaps(proof):
    model=proof['arena'];loss=proof['guarantee']['lower']['loss'];root=model['initial']
    need(type(loss) is dict and root in loss,'ASSESS_MISSING_LOWER_LOSS')
    paths={root:[]};queue=deque([root]);leaves=[]
    while queue:
        s=queue.popleft();here=loss[s]
        for a,target in here['blocked'].items():
            e=model['rows'][s][a];word=paths[s]+[a]
            if 'to' in target:
                t=target['to']
                need(e=={'kind':'pass','to':t} and t in loss and target['lostAt']==loss[t]['rank']<here['rank'],
                     'ASSESS_LOSS_PATH')
                if t not in paths:paths[t]=word;queue.append(t)
            else:
                need(canonical(e)==canonical(target) and e['kind'] in ('unknown','bad'),'ASSESS_LOSS_EDGE')
                if e['kind']=='unknown':leaves.append({'stateId':s,'actionId':a,'word':word,'kind':'LOSS_UNKNOWN'})
    return leaves


def _word(proof,word,kind):
    m=proof['arena'];sid=m['initial']
    need(type(word) is list and word and len(word)<=proof['request']['H'],'ASSESS_PREFIX_WORD')
    for i,a in enumerate(word):
        edge=m['rows'][sid][a]
        if i+1<len(word):
            need(edge['kind']=='pass','ASSESS_UNQUALIFIED_PREFIX');sid=edge['to']
        else:need(edge['kind']==kind,'ASSESS_TERMINAL_EDGE')
    return sid,word[-1]


def _candidate(doc,stage,snap,proof,leaf):
    # A product cell's sourceCell.row is digest(raw row), not the ledger row
    # identity. Both bindings are checked, and the product residual remains
    # visible rather than being collapsed to the source cell.
    state,aid=_word(proof,leaf['word'],'unknown')
    need((state,aid)==(leaf['stateId'],leaf['actionId']),'ASSESS_PRODUCT_WITNESS')
    states,_,rows=_tables(proof);prod=rows[state,aid]
    site,source_out=evidence._position(prod,states[state])
    _,srcstates,actions,srcrows=snap;sid=site['stateId']
    sr=srcrows[sid,aid];before=srcstates[sid]['values'];act=actions[aid]
    need(digest(sr)==site['row'] and source_out==sr['sourceOutcome'],'ASSESS_SOURCE_CELL_BINDING')
    rowid=digest({'source':doc['sourceRef'],'before':before,'action':act,'row':sr})
    need(rowid in doc['relations'][doc['stages'][stage]['semanticRef']]['rows'] and canonical(doc['rows'][rowid])==canonical(sr),
         'ASSESS_ACTIVE_ROW')
    gap=None
    if sr['sourceOutcome']=='unknown':
        need(sr['afterStateId'] is None,'ASSESS_UNKNOWN_CONTINUATION')
        holes=[x for x in sr['journal'] if x.get('kind')=='external' and x.get('outcome',{}).get('kind')=='unknown']
        if len(holes)==1 and sr['journal'][-1]==holes[0]:gap=holes[0]
    cap=gap is not None and gap['id'] in doc['source']['capabilities']
    point={'stage':stage,'semanticRef':doc['stages'][stage]['semanticRef'],'sourceRef':doc['sourceRef'],
           'sourceStateId':sid,'actionId':aid,'activeSourceRowId':rowid,'sourceRowDigest':digest(sr),
           'before':before,'action':act,'knownPrefix':sr['journal'],'afterPrefix':sr['afterPrefix'],
           'sourceOutcome':source_out,'afterStateId':sr['afterStateId'],
           'missing':gap,'prefixDigest':digest({k:sr[k] for k in STEP}),
           'eligibleControlledCapability':cap,'actualProbeAuthorized':False,'actualProbeExecuted':False}
    context={'productStateId':state,'word':leaf['word'],'monitorResidual':states[state]['live'],
             'kind':leaf['kind'],'actualKnownPrefixThroughTerminal':prod['afterPrefix']}
    return point,context


def candidates(doc,stage,snap,proof,goal):
    if primary_status(proof,goal)!='UNKNOWN':return []
    if goal=='NONBLOCKING_POLICY':leaves=_loss_gaps(proof)
    else:leaves=[{**x,'kind':'UNRESTRICTED_FRONTIER'} for x in proof['baseline']['result']['frontier']]
    grouped={}
    for leaf in leaves:
        p,c=_candidate(doc,stage,snap,proof,leaf);key=digest(p)
        grouped.setdefault(key,{'point':p,'pointRef':key,'contexts':[]})['contexts'].append(c)
    return sorted(grouped.values(),key=lambda x:(min(len(c['word']) for c in x['contexts']),x['point']['sourceStateId'],x['point']['actionId']))


def recorded_match(doc,stage,candidates):
    if stage>=len(doc['probes']):return None
    p=doc['probes'][stage]
    for candidate in candidates:
        a=candidate['point']
        if not a['eligibleControlledCapability']:continue
        fields={'sourceRef':a['sourceRef'],'stateId':a['sourceStateId'],'actionId':a['actionId'],'before':a['before'],
                'action':a['action'],'missing':a['missing'],'prefixDigest':a['prefixDigest']}
        if all(canonical(p[k])==canonical(v) for k,v in fields.items()):
            return {'pointRef':candidate['pointRef'],'sourceStateId':a['sourceStateId'],'actionId':a['actionId'],
                    'recordedEvidenceRef':p['evidenceRef'],'nextStage':stage+1,'selectedByArchivedProof':p['selectedBy']}
    return None


def rebind(doc,stage,left,right,prior,fresh,match):
    need(match['nextStage']==stage+1 and doc['probes'][stage]['evidenceRef']==match['recordedEvidenceRef']
         and prior['request']==fresh['request'] and prior['contract']==fresh['contract'],'ASSESS_REBIND_SCOPE')
    # Use the original source evidence checker: exact one-row replacement,
    # unchanged earlier entries, matched known prefix & acquisition receipt.
    bridge.check_evidence(doc,stage+1,left,right)
    _,_,_,lr=left;_,_,_,rr=right
    site=(match['sourceStateId'],match['actionId'])
    need(site in lr and site in rr and lr[site]['sourceOutcome']=='unknown' and rr[site]['sourceOutcome']!='unknown',
         'ASSESS_REBIND_POINT')
    a,aa,ar=_tables(prior);b,bb,br=_tables(fresh)
    aligned={s:bb[v] for v,s in aa.items() if v in bb};reverse={t:s for s,t in aligned.items()}
    changed=[];unchanged=0;other=[]
    for (s,aid),old in ar.items():
        if s not in aligned:continue
        t=aligned[s];new=br.get((t,aid))
        if new is None:continue
        norm={**new,'stateId':s,'afterStateId':reverse.get(new['afterStateId'],'UNALIGNED:'+new['afterStateId']) if new['afterStateId'] is not None else None}
        if canonical(old)==canonical(norm):unchanged+=1;continue
        x,os=evidence._position(old,a[s]);y,ns=evidence._position(new,b[t])
        item={'priorProduct':s,'freshProduct':t,'actionId':aid,'priorSourceCell':x,'freshSourceCell':y,
              'before':prior['arena']['rows'][s][aid],'after':fresh['arena']['rows'][t][aid],
              'monitorResidual':a[s]['live']}
        if (x['stateId'],x['actionId'])==site==(y['stateId'],y['actionId']):
            need(x['row']==digest(lr[site]) and y['row']==digest(rr[site]) and
                 canonical(old['journal'][1:])==canonical(new['journal'][1:len(old['journal'])]),
                 'ASSESS_REBIND_PRODUCT_SOURCE')
            changed.append(item)
        else:other.append(item)
    return {'sourceCell':{'stateId':site[0],'actionId':site[1],'priorRowDigest':digest(lr[site]),'newRowDigest':digest(rr[site]),
                         'priorSourceOutcome':lr[site]['sourceOutcome'],'newSourceOutcome':rr[site]['sourceOutcome'],
                         'evidenceRef':match['recordedEvidenceRef']},
            'oldSemanticRef':doc['stages'][stage]['semanticRef'],'newSemanticRef':doc['stages'][stage+1]['semanticRef'],
            'sourceTransportChecked':True,'sameProductStateValues':aa.keys()==bb.keys(),
            'alignedProductStateCount':len(aligned),'unchangedProductRows':unchanged,
            'changedContextsOfSameSourceCell':changed,'otherChangedAlignedProductRows':other,
            'newProductStates':len(b)-len(aligned),'retiredProductStates':len(a)-len(aligned),
            'modelRecomputedWithSameRequirement':True,'incrementalSolverReuseClaim':False,'actualProbeExecuted':False}
