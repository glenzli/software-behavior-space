"""Reissue source products without re-solving the fresh environment game."""
from ..feedback.runtime import ROOT,canonical,digest,sha
from ..obligation.machine import need
from ..obligation import product
from ..obligation.balance import balance
from ..environment import source,contract,game
from ..environment import certificate as env_certificate
from ..capabilities import evidence
from ..environment import check,policy
from scripts.evaluate import documents

PRIOR='experiments/environment/receipts/storybook-prior.json'
FRESH='experiments/environment/receipts/storybook-service.json'
CAP='experiments/capabilities/receipts/requirements-proof.json'
LEDGER='experiments/obligation/receipts/storybook-source.json'
PINS={PRIOR:'f27cfda3e62f219c0a9e8eba3ef34de1d2d8bd7f384b36b0a083ef065d7661ab',
      FRESH:'5c9f7f693331216ea1528faa1b98b9a7d995c3eab88e2263a6a91b1bb1e05be2',
      CAP:'ca5cbf83e033609137c861c08d55de89bbf87965f6c446ed04786c064185bb78',
      LEDGER:'3c451e4d3d7da4a7c8e280f0b242aa80e7469dfa8fdb8dfc1e5056ab4e059cdc'}


def _staged(doc,stage):
    need(doc['case']=='storybook' and doc['origin']['stage']==stage and doc['liveRuntime']=='UNKNOWN'
         and doc['seal']==digest({k:v for k,v in doc.items() if k!='seal'})
         and doc['tools']==env_certificate._tools('storybook'),'WORD_SOURCE_PROOF_DRIFT')
    request=doc['request'];rule=contract.validate('storybook',request)
    r,e,g,origin=source.read('storybook',False,stage)
    table,audit=product.evaluate(r,e,rule,g);audit['balance']=balance(table)
    arena=game.arena(table,request['H'],request['always'])
    need(canonical(origin)==canonical(doc['origin']) and canonical(table)==canonical(doc['product'])
         and canonical(audit)==canonical(doc['baseline']) and canonical(arena)==canonical(doc['arena']),
         'WORD_SOURCE_PRODUCT_DRIFT')
    return table,arena


def admit():
    for path,h in PINS.items():need(sha((ROOT/path).read_bytes())==h,'WORD_SOURCE_PIN_DRIFT')
    old,new=[documents(ROOT/path,8_388_608) for path in (PRIOR,FRESH)]
    cap=documents(ROOT/CAP,131072)
    need(cap['seal']==digest({k:v for k,v in cap.items() if k!='seal'}),'WORD_STAGE32_SEAL')
    old_table,left=_staged(old,3);new_table,right=_staged(new,4)
    reference=evidence._lineage(old,new)
    old_states,old_values=evidence._states(old_table);new_states,new_values=evidence._states(new_table)
    need(old_values.keys()==new_values.keys() and len(old_states)==9,'WORD_CHANGED_CARRIER')
    alignment={sid:new_values[value] for value,sid in old_values.items()}
    # The word-count contract requires exactly the same named deterministic
    # carrier; we verify full state identity first, not IDs alone.
    need(all(x==y for x,y in alignment.items()) and left['actions']==right['actions']
         and left['initial']==right['initial'] and left['required']==right['required']
         and left['H']==right['H']=='all','WORD_SCOPE_OR_AUTHORITY_CHANGED')
    new_rows={(r['stateId'],r['actionId']):r for r in new_table['rows']}
    need(len(new_rows)==len(old_table['rows'])==54,'WORD_ROW_DOMAIN')
    found=[];sites=set();unchanged=0
    paths,failure=policy._reachable(left,old['solution']['lower']['layers'][-1]);need(failure is None,'WORD_OLD_POLICY_OPEN')
    for x in old_table['rows']:
        sid,aid=x['stateId'],x['actionId'];y=new_rows[sid,aid]
        old_site,old_out=evidence._position(x,old_states[sid]);new_site,new_out=evidence._position(y,new_states[sid])
        if canonical(x)==canonical(y):unchanged+=1;continue
        a,b=left['rows'][sid][aid],right['rows'][sid][aid]
        need(a['kind']=='unknown' and b['kind'] in ('pass','bad') and old_out=='unknown'
             and new_out in ('normal-live','caught-exception-live') and old_site['row']!=new_site['row']
             and old_site['stateId']==new_site['stateId'] and x['environmentId']==y['environmentId']
             and canonical(x['journal'][1:])==canonical(y['journal'][1:len(x['journal'])]) and sid in paths,
             'WORD_UNQUALIFIED_POINT_CHANGE')
        sites.add((old_site['stateId'],aid,old_site['row'],new_site['row'],new_out))
        found.append({'priorStateId':sid,'freshStateId':sid,'stateValuesDigest':digest(old_states[sid]),'actionId':aid,
                      'word':paths[sid]+[aid],'prior':'unknown','fresh':b['kind'],'reason':y['outcome']['reason']})
    need(unchanged==52 and len(found)==2 and len(sites)==1,'WORD_EXPECTED_ONE_PROBE')
    state,aid,old_row,new_row,result=next(iter(sites));cell={'ledger':old['origin']['ledger'],
        'programSHA':old['origin']['source']['sourceSHA'],'evidenceRef':reference,'stateId':state,'actionId':aid,
        'priorRow':old_row,'freshRow':new_row,'outcome':result}
    refinement=cap['refinement'];found=sorted(found,key=lambda x:x['freshStateId'])
    need(refinement['sourceCell']==cell and refinement['changes']==found and refinement['matchedStates']==9
         and refinement['prior']['seal']==old['seal'] and refinement['fresh']['seal']==new['seal'],
         'WORD_STAGE32_REFINEMENT_DIFFERS')
    scope={'authority':'ARCHIVED_CONTROLLED_POINT_REFINEMENT','sourceCell':cell,'oldSeal':old['seal'],'newSeal':new['seal'],
           'clock':old['contract']['steps'],'request':old['request'],'carrierRef':digest(old_states),'actions':left['actions'],
           'requiredRef':digest(left['required']),'rowComparisons':54,'unchangedRows':52,'changedRows':found,
           'liveRuntime':'UNKNOWN','mayPromoteLive':False}
    return old,new,left,right,scope
