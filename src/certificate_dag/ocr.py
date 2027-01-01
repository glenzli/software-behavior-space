"""Exact local transport of admitted OCR ports over a frozen evidence ledger."""
from ..feedback.runtime import ROOT,sha,digest,canonical
from ..feedback.solve import _relation_tables
from ..obligation import bridge,certificate as native
from ..obligation.machine import advance,need
from scripts.evaluate import documents
from . import dag,ports

SOURCE='experiments/obligation/receipts/ocr-source.json'
SHA='816a53fec7593445e4359d25623cb540e6f1540adf572072552061316ee62714'
ACTION='D0/R0/scope-exit-unknown'


def _scope(doc):
    return {'sourceRef':doc['sourceRef'],'sourceSHA':doc['source']['sourceSHA'],'sourceScope':doc['source']['scope'],
            'environment':doc['source']['environment'],'world':'same reviewed isolated reset harness, exact full states',
            'actor':'fixed external scenario; no authority over responses','clock':doc['requirement']['unit'],
            'actionUniverse':doc['requirement']['actions'],'liveRuntime':'UNKNOWN'}


def _current_binding(doc,stage,rel,loc):
    sid,aid=loc;ref=doc['stages'][stage]['semanticRef'];rows=doc['relations'][ref]['rows']
    states,actions,table=_relation_tables(rel);row=table.get(loc)
    if row is None:return None
    rid=digest({'source':doc['sourceRef'],'before':states[sid]['values'],'action':actions[aid],'row':row})
    need(rid in rows and canonical(doc['rows'][rid])==canonical(row),'DAG_OCR_ACTIVE_ROW')
    return {'ledgerSeal':doc['seal'],'relation':ref,'rowID':rid,'activeMembership':True,'stateID':sid,'actionID':aid}


def _row_port(doc,base,states,actions,table,effects,loc):
    sid,aid=loc;row=table.get(loc)
    scope={**base,'observer':'qualified finished-call boundary (not runtime control)',
           'stateSelector':sid,'initial':states[sid]['values'] if sid in states else None,
           'fixedAction':actions[aid],'initialObligations':[]}
    if row is None:return ports.port('ROW',scope,known=False)
    scope['environmentID']=row['environmentId']
    # Complete source row includes journal, all before/after state data and
    # exact ordered obligation effects lowered through the existing monitor.
    post=row['afterStateId'];v={'row':row,'post':None if post is None else states[post]['values'],
                               'effects':effects[loc]}
    return ports.port('ROW',scope,v)


def extract():
    need(sha((ROOT/SOURCE).read_bytes())==SHA,'DAG_OCR_SOURCE_PIN')
    doc=documents(ROOT/SOURCE,262144)
    need(doc['seal']==native.ACCEPTED['ocr'],'DAG_OCR_ACCEPTED_LEDGER')
    base=_scope(doc);out=[]
    # Native bridge rebinds the persisted source and every state-action row,
    # checks consecutive evidence acquisition, lowers the same ordered journal.
    # This is finite interpreter work, never actual OCR execution or acquisition.
    for stage,(rel,effects) in enumerate(bridge.stages('ocr',doc)):
        ref=doc['stages'][stage]['semanticRef'];states,actions,rows=_relation_tables(rel)
        first=('state_0',ACTION);second=('state_2',ACTION)
        raw=rows[first];initial=states[first[0]]['values'];act=actions[ACTION]
        events=raw['journal'][:4]
        need([x['id'] for x in events]==['import-paddleocr','redirect-out.enter','redirect-err.enter','construct']
             and events[-1]['outcome']['kind']=='ok','DAG_OCR_PREFIX_CONSTRUCTOR')
        pe=[e for e in effects[first] if e['at']<4]
        prefix_scope={**base,'observer':'known prefix through construct event only, not completed action',
                      'state':initial,'fixedAction':ACTION,'params':act['params'],
                      'prefixChoices':{x['id']:act['choices'][x['id']] for x in events},
                      'environmentID':raw['environmentId'],'initialObligations':[]}
        v={'journal':events,'effects':pe}
        prefix=ports.port('PREFIX',prefix_scope,v)
        a,b=_current_binding(doc,stage,rel,first),_current_binding(doc,stage,rel,second)
        bind_scope={**base,'observer':'current active archival row identity, not replay on live source'}
        fw=ports.port('WITNESS',bind_scope,{**a,'prefixRef':digest(prefix)})
        sw=ports.port('WITNESS',bind_scope,b,known=b is not None)
        rp=_row_port(doc,base,states,actions,rows,effects,first)
        sp=_row_port(doc,base,states,actions,rows,effects,second)
        fw_full=ports.port('WITNESS',bind_scope,{**a,'fullRef':digest(rp)})
        if b is not None:sw=ports.port('WITNESS',bind_scope,{**b,'fullRef':digest(sp)})
        active=doc['relations'][ref]['rows'];unknown=[i for i in active if doc['rows'][i]['sourceOutcome']=='unknown']
        coverage=ports.port('COVERAGE',{**base,'observer':'complete state/action universe of the current ledger snapshot'},
                            {'relation':ref,'activeRows':active,'unknownRows':unknown,'stateCount':len(states),
                             'actions':doc['requirement']['actions'],'completeRowUniverse':True})
        bind={'ledgerSeal':doc['seal'],'stage':stage,'semanticRef':ref,'qualifiedSource':doc['sourceRef']}
        prim={'first':dag.primitive({'prefix':prefix,'row':rp,'prefixBinding':fw,'rowBinding':fw_full},bind),
              'second':dag.primitive({'row':sp,'rowBinding':sw},bind),'catalogue':dag.primitive({'coverage':coverage},bind)}
        out.append((bind,prim))
    need(len(out)==3 and [len(p['catalogue']['ports']['coverage']['value']['unknownRows']) for _,p in out]==[2,1,0],
         'DAG_OCR_STAGE_COUNT')
    P=[p for _,p in out]
    need(all(canonical(p['first']['ports']['prefix'])==canonical(P[0]['first']['ports']['prefix']) for p in P)
         and P[0]['first']['ports']['rowBinding']['value']['rowID'] not in P[1]['catalogue']['ports']['coverage']['value']['activeRows']
         and all(canonical(P[1][k]['ports']['row'])==canonical(P[2][k]['ports']['row']) for k in ('first','second')),
         'DAG_OCR_LOCAL_TRANSPORT')
    return base,doc['source']['initial'],out


def prefix(x):
    scope=x['scope'];v=x['value'];need(x['status']=='KNOWN' and v['journal'][-1]['id']=='construct'
         and v['journal'][-1]['outcome']['kind']=='ok','DAG_PREFIX_RULE')
    result=advance([],v['effects'],site={'prefix':digest(x)},grants={})
    need(result['status']=='pass' and len(result['live'])==2,'DAG_PREFIX_OBLIGATIONS')
    return {'claim':ports.port('BOOL',scope,True),'pending':ports.port('EXACT_INT',scope,2),
            'event':ports.port('WITNESS',scope,{'prefixRef':digest(x),'pendingAtPrefix':2,'constructor':digest(v['journal'][-1])})}


def prefix_replay(e,b):
    need(e['status']==b['status']=='KNOWN' and b['value']['activeMembership'] and b['value']['prefixRef']==e['value']['prefixRef'],
         'DAG_PREFIX_REBIND')
    return {'replay':ports.port('WITNESS',b['scope'],{'event':e['value'],**b['value']})}


def complete(x):
    scope=x['scope']
    if x['status']=='UNKNOWN' or x['value']['row']['sourceOutcome']=='unknown':
        return {'claim':ports.port('CLOSED_CALL',scope,known=False)}
    v=x['value'];r=v['row'];need(r['sourceOutcome']=='normal-live' and r['afterStateId'] is not None and v['post']==r['afterPrefix'],
                                   'DAG_CLOSED_ROW')
    result=advance([],v['effects'],site={'row':digest(r),'stateId':r['stateId'],'actionId':r['actionId']},grants={})
    need(result['status']=='pass' and result['live']==[] and v['effects'][-1]['op']=='close','DAG_CLOSED_OBLIGATIONS')
    val={'beforeID':r['stateId'],'before':scope['initial'],'afterID':r['afterStateId'],'after':v['post'],
         'beforeObligations':[],'afterObligations':[],'constructorCount':sum(j.get('id')=='construct' for j in r['journal']),
         'rowRef':digest(x)}
    return {'claim':ports.port('CLOSED_CALL',scope,val)}


def join(base,initial,c1,c2):
    scope={**base,'observer':'completed ordered two-call word, exact glue, empty obligation table',
           'initial':initial,'word':[ACTION,ACTION]}
    if c1['status']!='KNOWN' or c2['status']!='KNOWN':
        return {'count':ports.port('EXACT_INT',scope,known=False),'glue':ports.port('WITNESS',scope,known=False)}
    a,b=c1['value'],c2['value'];s1,s2=c1['scope'],c2['scope']
    need(all(canonical(s1[k])==canonical(s2[k])==canonical(v) for k,v in base.items())
         and s1['fixedAction']==s2['fixedAction'] and s1['environmentID']==s2['environmentID']
         and a['before']==initial and a['afterID']==b['beforeID'] and a['after']==b['before']
         and a['afterObligations']==b['beforeObligations']==[],'DAG_CLOSED_CALL_GLUE')
    return {'count':ports.port('EXACT_INT',scope,a['constructorCount']+b['constructorCount']),
            'glue':ports.port('WITNESS',scope,{'leftRef':a['rowRef'],'rightRef':b['rowRef'],'middle':a['after'],
                                              'middleID':a['afterID'],'obligations':[]})}


def join_replay(q,g,b1,b2):
    if q['status']!='KNOWN':return {'replay':ports.port('WITNESS',q['scope'],known=False)}
    need(g['status']==b1['status']==b2['status']=='KNOWN','DAG_JOIN_REPLAY_MISSING')
    a,b=b1['value'],b2['value']
    need(a['activeMembership'] and b['activeMembership'] and a['relation']==b['relation']
         and a['fullRef']==g['value']['leftRef'] and b['fullRef']==g['value']['rightRef'],'DAG_JOIN_ACTIVE_GLUE')
    return {'replay':ports.port('WITNESS',q['scope'],{'count':q['value'],'left':a,'right':b,'glue':g['value']})}


def global_qualification(base,c):
    v=c['value'];need(c['status']=='KNOWN' and v['completeRowUniverse'] and len(v['activeRows'])==v['stateCount']*len(v['actions'])
         and set(v['unknownRows'])<=set(v['activeRows']),'DAG_GLOBAL_COVERAGE')
    scope={**base,'observer':'status of current admitted catalogue evidence; not a fixed-state universe or runtime safety claim'}
    return {'state':ports.port('STATUS',scope,'INCOMPLETE_EVIDENCE' if v['unknownRows'] else 'COMPLETE_EVIDENCE'),
            'gaps':ports.port('GAPS',scope,{'rows':v['unknownRows'],'relation':v['relation']}),
            'coverage':c}


def rules(base,initial):
    r=dag.Rule
    return (
      r('prefixClaim',(('first','prefix','PREFIX'),),(('claim','BOOL'),('pending','EXACT_INT'),('event','WITNESS')),prefix),
      r('prefixReplay',(('prefixClaim','event','WITNESS'),('first','prefixBinding','WITNESS')),(('replay','WITNESS'),),prefix_replay),
      r('prefixDashboard',(('prefixClaim','claim','BOOL'),),(('value','BOOL'),),lambda p:{'value':p}),
      r('closedFirst',(('first','row','ROW'),),(('claim','CLOSED_CALL'),),complete),
      r('closedSecond',(('second','row','ROW'),),(('claim','CLOSED_CALL'),),complete),
      r('joinCount',(('closedFirst','claim','CLOSED_CALL'),('closedSecond','claim','CLOSED_CALL')),
        (('count','EXACT_INT'),('glue','WITNESS')),lambda x,y:join(base,initial,x,y),{'base':base,'initial':initial}),
      r('joinReplay',(('joinCount','count','EXACT_INT'),('joinCount','glue','WITNESS'),('first','rowBinding','WITNESS'),('second','rowBinding','WITNESS')),
        (('replay','WITNESS'),),join_replay),
      r('joinDashboard',(('joinCount','count','EXACT_INT'),),(('value','EXACT_INT'),),lambda p:{'value':p}),
      r('globalQualification',(('catalogue','coverage','COVERAGE'),),(('state','STATUS'),('gaps','GAPS'),('coverage','COVERAGE')),
        lambda c:global_qualification(base,c),{'base':base}),
      r('globalDashboard',(('globalQualification','state','STATUS'),),(('value','STATUS'),),lambda p:{'value':p}),
      r('evidencePlanner',(('globalQualification','gaps','GAPS'),('globalQualification','coverage','COVERAGE')),
        (('gaps','GAPS'),('coverage','COVERAGE')),lambda g,c:{'gaps':g,'coverage':c}),
    )
