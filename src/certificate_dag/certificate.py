"""A checked typed-port receipt chain for one real archive plus declared controls."""
from ..feedback.runtime import ROOT,canonical,digest,files,sha
from ..obligation import certificate as native
from ..feedback import ocr as source_adapter
from ..obligation.machine import need
from scripts.evaluate import documents
from . import dag,ports,ocr,aggregates

ARCHIVE='experiments/certificate-dag/archive/astra-dag.json'
ARCHIVE_SHA='6aa026e75d243a9237a6140cdecb034de60681e2fb90f8058b0622e29ce26621'


def tools():
    return {'native':native.tools('ocr'),'adapter':source_adapter.dependencies(),
            **files('scripts/certificate_dag.py','src/feedback/runtime.py',
            *(f'src/certificate_dag/{x}.py' for x in ('__init__','ports','dag','ocr','aggregates','certificate')))}


def _view(x,r,key):
    p=x.records[r]['ports'][key]
    return {'kind':p['kind'],'status':p['status'],'value':p['value']}


def ocr_chain(submitted=None,with_cold=False):
    base,initial,inputs=ocr.extract();rules=ocr.rules(base,initial);old=None;records=[];summary=[]
    if submitted is not None:need(type(submitted) is list and len(submitted)==len(inputs),'DAG_OCR_PROOF_LENGTH')
    for i,(epoch,prim) in enumerate(inputs):
        c=dag.issue(epoch,prim,rules,old) if submitted is None else dag.check(epoch,prim,rules,submitted[i],old)
        if with_cold:
            cold=dag.issue(epoch,prim,rules)
            need(all(canonical(c.records[k])==canonical(cold.records[k]) for k in c.records),'DAG_COLD_OCR_DIFFERS')
        records.append(c.receipt)
        summary.append({'stage':i,'rows':len(prim['catalogue']['ports']['coverage']['value']['activeRows']),
                        'gapCount':len(prim['catalogue']['ports']['coverage']['value']['unknownRows']),
                        'prefix':_view(c,'prefixClaim','claim'),'pendingAtPrefix':_view(c,'prefixClaim','pending'),
                        'closedWordCount':_view(c,'joinCount','count'),'globalEvidence':_view(c,'globalDashboard','value'),
                        'prefixReplay':_view(c,'prefixReplay','replay'),'joinReplay':_view(c,'joinReplay','replay'),
                        'work':c.receipt['work']})
        old=c
    need([x['prefix']['value'] for x in summary]==[True]*3 and [x['closedWordCount']['value'] for x in summary]==[None,1,1]
         and [x['gapCount'] for x in summary]==[2,1,0] and all(x['pendingAtPrefix']['value']==2 for x in summary),
         'DAG_OCR_EXPECTED_RESULTS')
    need([len(x['work']['reused']) for x in summary]==[0,3,6],'DAG_OCR_EXPECTED_REUSE')
    return records,summary


def aggregates_chain(submitted=None,with_cold=False):
    rows=aggregates.fixtures();rules=aggregates.rules();last=old=None;records=[];summary=[]
    if submitted is not None:need(type(submitted) is list and len(submitted)==len(rows),'DAG_AGG_PROOF_LENGTH')
    for i,x in enumerate(rows):
        p=submitted[i] if submitted is not None else None
        if p is not None:need(type(p) is dict and set(p)=={'index','dag'},'DAG_AGG_PROOF_SCHEMA')
        idx=aggregates.issue(x,old) if p is None else aggregates.check(x,p['index'],old)
        prim={'index':dag.primitive(aggregates.exports(idx),{'inputRef':idx.receipt['currentRef']})}
        epoch={'stage':i,'currentRef':idx.receipt['currentRef'],'authority':aggregates.SCOPE['authority']}
        c=dag.issue(epoch,prim,rules,last) if p is None else dag.check(epoch,prim,rules,p['dag'],last)
        if with_cold:
            fresh=aggregates.issue(x)
            need(canonical(fresh.receipt['index'])==canonical(idx.receipt['index']),'DAG_COLD_INDEX_DIFFERS')
            cold=dag.issue(epoch,prim,rules)
            need(all(canonical(c.records[k])==canonical(cold.records[k]) for k in c.records),'DAG_COLD_AGG_DIFFERS')
        records.append({'index':idx.receipt,'dag':c.receipt})
        summary.append({'stage':i,'universe':x['universe'],'completeUniverse':x['complete'],
                        'max':_view(c,'maxDashboard','value'),'sum':_view(c,'sumDashboard','value'),
                        'and':_view(c,'andDashboard','value'),'maxWitness':_view(c,'maxReplay','value'),'andWitness':_view(c,'andReplay','value'),
                        'lowerFive':_view(c,'lowerFive','claim'),'upperFive':_view(c,'upperFive','claim'),
                        'work':c.receipt['work'],'indexWork':idx.receipt['work']})
        old,last=idx,c
    need(summary[0]['max']['value']==summary[1]['max']['value']==[5,5]
         and summary[2]['max']['value']==[5,None] and summary[2]['sum']['value']==[5,None]
         and summary[2]['and']['value'] is False and summary[3]['max']['value']==[6,6]
         and summary[4]['maxWitness']['value']['lowerWitness']=='c'
         and summary[5]['maxWitness']['value']['lowerWitness']=='d'
         and summary[4]['max']==summary[5]['max'] and summary[5]['andWitness']['value']=={'refuting':'b'}
         and summary[6]['andWitness']['value']=={'refuting':'d'} and summary[6]['and']['value'] is False
         and summary[7]['and']['value'] is True and summary[8]['and']['status']=='UNKNOWN'
         and summary[9]['and']['status']=='UNKNOWN' and summary[9]['max']['value']==[4,None],
         'DAG_AGG_EXPECTED_RESULTS')
    return records,summary


def direction_controls():
    s=dict(aggregates.SCOPE);p=ports.port('EXACT_INT',s,5)
    need(ports.entails(p,ports.port('LOWER_INT',s,4)) and ports.entails(p,ports.port('UPPER_INT',s,6))
         and not ports.entails(ports.port('LOWER_INT',s,5),p)
         and not ports.entails(ports.port('LOWER_INT',s,6),ports.port('LOWER_INT',s,7))
         and not ports.entails(ports.port('UPPER_INT',s,4),ports.port('UPPER_INT',s,3))
         and not ports.entails(ports.port('BOOL',s,known=False),ports.port('BOOL',s,False)),
         'DAG_DIRECTION_CONTROL')
    refusals=[]
    for k,v in [('clock','different endpoint'),('world','independent worlds'),('observer','after decision'),('actor','new authority'),('carrier','weaker identity')]:
        need(not ports.entails(ports.port('EXACT_INT',{**s,k:v},5),p),'DAG_SCOPE_TRANSPORT_REFUSED')
        refusals.append(k)
    return {'typedEqualityRefused':refusals,'lowerUpperDirectedOnly':True,'missingDoesNotRefute':True}


def _compare(o,a):
    need(sha((ROOT/ARCHIVE).read_bytes())==ARCHIVE_SHA,'DAG_ASTRA_COMPARISON_PIN')
    x=documents(ROOT/ARCHIVE,131072)
    need(x['ocr']['globalGapCounts']==[q['gapCount'] for q in o]
         and [q['prefixDashboard']['value'] for q in x['ocr']['reboundReceipts']]==[q['prefix']['value'] for q in o]
         and [q['joinDashboard']['value'] for q in x['ocr']['reboundReceipts']]==[q['closedWordCount']['value'] for q in o]
         and [set(q['reused']) for q in x['ocr']['reboundReceipts']]==[set(q['work']['reused']) for q in o]
         and [q['max']['interval'] for q in x['mixedAggregateControls']]==[q['max']['value'] for q in a[:4]]
         and [q['and']['value'] for q in x['mixedAggregateControls']]==[q['and']['value'] for q in a[:4]],'DAG_INDEPENDENT_COMPARISON_DIFFERS')
    return {'archiveSHA':ARCHIVE_SHA,'sameSelectedResultsAndOCRReuse':True,'noAdditionalSourceAuthority':True}


def _build(submitted=None):
    pins=tools();inputs={ocr.SOURCE:ocr.SHA,ARCHIVE:ARCHIVE_SHA}
    if submitted is not None:
        need(type(submitted) is dict and set(submitted)=={'format','tools','inputs','ocr','aggregates','summary','liveRuntime','mayPromoteLive','seal'}
             and submitted['format']=='sbs.typed-certificate-dag/1' and submitted['tools']==pins and submitted['inputs']==inputs
             and submitted['liveRuntime']=='UNKNOWN' and submitted['mayPromoteLive'] is False,'DAG_TOP_SCOPE')
        need(submitted['seal']==digest({k:v for k,v in submitted.items() if k!='seal'}),'DAG_TOP_SEAL')
    OP,O=ocr_chain(submitted['ocr'] if submitted is not None else None)
    AP,A=aggregates_chain(submitted['aggregates'] if submitted is not None else None)
    out={'ocr':O,'syntheticAggregates':A,'directedTransport':direction_controls(),'comparison':_compare(O,A),
         'scope':'only current verified input port types; no arbitrary hidden-dependency extractor or source equivalence claim'}
    body={'format':'sbs.typed-certificate-dag/1','tools':pins,'inputs':inputs,'ocr':OP,'aggregates':AP,'summary':out,
          'liveRuntime':'UNKNOWN','mayPromoteLive':False}
    need(tools()==pins,'DAG_TOOLS_DRIFT')
    expected={**body,'seal':digest(body)}
    if submitted is not None:
        need(canonical(submitted)==canonical(expected),'DAG_TOP_RESULT_DIFFERS')
        return {'checked':True,'seal':submitted['seal'],'liveRuntime':'UNKNOWN','mayPromoteLive':False,**out}
    return expected


def issue():return _build()
def check(proof):return _build(proof)
