"""Bind the existing retained Stage41 relation, never a relaxed or manual policy."""
import json
import sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT))
from src.feedback.runtime import canonical,digest,sha
from src.monitor_histogram import storybook,certificate

def need(ok,reason):
    if not ok: raise ValueError(reason)

def load():
    path=ROOT/'experiments/monitor-histogram/receipts/proof.json'
    b=path.read_bytes()
    need(sha(b)=='c418efbb0932dcc6528a1b6c62620ec3d870112dc531a1643fa979f8c937019c','WINDOW_STORYBOOK_PIN')
    proof=json.loads(b)
    need(proof['seal']==digest({k:v for k,v in proof.items() if k!='seal'})
         and proof['tools']==certificate.tools() and proof['inputs']==storybook.PINS
         and proof['liveRuntime']=='UNKNOWN' and proof['mayPromoteLive'] is False,'WINDOW_OLD_PROOF')
    doc,arena,mask,obs,scope=storybook.admitted()
    full=storybook.model(arena,mask,obs)
    classes=doc['schedule']['minimal']['classes']; q,mapping=storybook.quotient(full,classes)
    need(scope==proof['scope'] and classes==proof['classes'] and mapping==proof['mapping'],'WINDOW_OLD_SCOPE')
    states=[]; rows=[];ids=sorted(obs); ix={s:i for i,s in enumerate(ids)}
    product={(r['stateId'],r['actionId']):r for r in doc['product']['rows']}
    for s in ids:
        v=obs[s];p=doc['schedule']['offeredFrom'][s]['prefix'];t=full['initial']
        for a in p: t=full['rows'][t][a]
        need(t==s,'WINDOW_INITIAL_PREFIX')
        states.append({'id':s,'values':{**v,'holderAge':full['view'][s],
                     'births':sorted([[r['holder'],r['birth']] for r in v['live']])},
                     'evidence':{'productState':digest(v),'qualifiedPrefix':p}})
        edges={}
        for a,t in sorted(full['rows'][s].items()):
            r=product[s,a]
            need(r['sourceOutcome']=='normal-live' and not r['outcome']['breach']
                 and r['afterStateId']==t and r['afterPrefix']==obs[t] and arena['rows'][s][a]['kind']=='pass',
                 'WINDOW_ONLY_RETAINED_PASS')
            facts={'sourceOutcome':r['sourceOutcome'],'birthEvents':[[j['op'],j['birth']] for j in r['journal'] if 'birth' in j]}
            edges[a]={'to':ix[t],'out':r['sourceOutcome'],'facts':facts,
                      'evidence':{'productRow':digest(r),'sourceCell':r['journal'][0]['sourceCell']}}
        rows.append({'value':full['view'][s],'edges':edges})
    need(len(rows)==9 and sum(len(r['edges']) for r in rows)==30 and len(q['rows'])==7,'WINDOW_COVERAGE')
    return {'states':states,'rows':rows,'initial':ix[full['initial']],
            'bases':{'holder-age':{'returns':False,'expectedMap':[int(mapping[s][1:]) for s in ids]}},
            'oldProof':proof['seal'],'authority':'ARCHIVED_FIXED_SAFE_LOWER_POLICY_ANALYSIS_ONLY',
            'sourceIdentity':{'kind':'SOURCE_BYTES','file':doc['origin']['source']['qualified']['file'],
                              'sha256':doc['origin']['source']['sourceSHA']},
            'source':{'origin':doc['origin'],'oldPolicyProof':doc['seal']},
            'scope':{**scope,'admittedClock':'one retained completed old driver action; rejected/idle/pruned offers excluded',
                     'observations':'holder-age analysis labels and consumed driver action labels, not runtime access'},
            'coverage':{'retainedRows':30,'states':9,'classes':7,'policyReference':scope['policyRef']}}

if __name__=='__main__': print(json.dumps(load(),sort_keys=True,separators=(',',':'),allow_nan=False))
