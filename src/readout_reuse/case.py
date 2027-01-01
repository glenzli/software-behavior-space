"""Source-backed response labels for Shadow and Wave archived finite cuts."""
from itertools import product
from ..feedback.runtime import digest
from ..obligation.machine import need
from . import admission, chain, reuse


def shadow(domain,base,joint):
    old,cert,new=base['game'],base['certificate'],joint['game']
    irs=[domain['cases'][k]['ir'] for k in ('shadow_scope','shadow_warmup')]
    literal=[chain.literals(x) for x in irs]
    pins={k:row['sourceBindings'] for k,row in domain['cases'].items()}
    need(domain['liveRuntime']=='UNKNOWN' and len(domain['rows'])==512
         and old['binding']['query']=='warmup' and new['binding']['query']=='joint'
         and all(g['binding']['domainSHA']==admission.RAW['shadow-domain.json.gz']
                 and g['binding']['archivePlanSeal']==domain['archiveSeals']['plan']
                 and g['binding']['sourcePins']==pins and g['binding']['scope']==domain['scope']
                 for g in (old,new)),"SHADOW_SOURCE_SCOPE")
    raw={r['id']:r for r in domain['rows']};need(len(raw)==512 and len(new['rows'])==512,"SHADOW_ROW_DOMAIN")
    adaptive,_=admission.native(); adaptive.validate(new)
    need(set(raw)=={r['id'] for r in new['rows']},"SHADOW_ROW_DOMAIN")
    for r in new['rows']:
        s=raw[r['id']]
        need(adaptive.canon(r['obs'])==adaptive.canon(s['obs']) and type(s['D']) is bool and type(s['W']) is bool
             and r['allowed']==[str(int(s['D']))+str(int(s['W']))] and r['mass']==1,"SHADOW_SOURCE_ROW")
    projection=lambda x:x[-1]
    reuse.bind(old,new,projection)
    scope={"kind":"FROZEN_SOURCE_ARCHIVE_ONLY", "revision":domain['cases']['shadow_scope']['revision'],
           "sourcePins":pins,"rowRef":digest(domain['rows']),"domain":admission.RAW['shadow-domain.json.gz'],
           "scope":domain['scope'],"snapshot":"complete immutable synthetic snapshot, no live atomicity claim",
           "projection":"joint D,W to last W coordinate","liveRuntime":"UNKNOWN","mayPromoteLive":False}
    return old,cert,new,literal,scope


def wave(ev):
    info=ev['new_helper_compressor']; fields=sorted(info['intervals']); helper={'threshold_centibels','attack_millis','release_millis'}
    need(ev['historical_refactor']['result']=='unsat' and ev['same_live_fixed'] is True and info['ignored_enabled'] and set(fields)==helper|{'ratio_tenths','makeup_centibels'}
         and set(info['types'])==set(fields) and all(v in ('i16','u16') for v in info['types'].values()),"WAVE_SOURCE_SCOPE")
    def pass_count(f):
        lo,hi=info['intervals'][f];minimum,maximum=(-32768,32767) if info['types'][f]=='i16' else (0,65535)
        need(minimum<=lo<=hi<=maximum,"WAVE_RANGE_SCOPE");return hi-lo+1
    counts={f:pass_count(f) for f in fields}; L=[dict.fromkeys(sorted(helper),True),dict.fromkeys(fields,True)]
    rows=[]
    for i,values in enumerate(product((False,True),repeat=len(fields))):
        obs=dict(zip(fields,values));mass=1
        for f,v in obs.items():mass*=counts[f] if v else 65536-counts[f]
        rows.append({'id':str(i),'obs':obs,'mass':mass,'allowed':[chain.answer(L,obs)]})
    prices=dict.fromkeys(fields,1)
    common={'qualification':'complete-stable-cut','binding':{'query':'joint','source':admission.PINS[admission.WAVE],
            'factorRevision':info['revision'],'archiveHead':ev['wave_head'],'scope':'full independent uniform 16-bit axes, mathematical not observed usage'},
            'actions':sorted({r['allowed'][0] for r in rows}),'rows':rows}
    cases={}
    for name,price in [('equalPrice',prices),('higherExtraPrice',{**prices,'ratio_tenths':2,'makeup_centibels':2})]:
        g={**common,'cost':price}; f=chain.factor(L,g);t=chain.tree(L,f['jointOrder']);upper=reuse.audit(g,t)
        need((upper['worst'],str(upper['total']))==(f['worst'],f['jointTotal']),"WAVE_UPPER_DIFFERS")
        cases[name]={'factor':f,'upper':upper}
    return {'scope':'source-qualified archived pure range factors; no live read authority','sourcePins':ev['source_bindings'][ev['wave_head']],
            'factorRevision':info['revision'],'archiveHead':ev['wave_head'],'passCounts':counts,'cases':cases,'liveRuntime':'UNKNOWN','mayPromoteLive':False}
