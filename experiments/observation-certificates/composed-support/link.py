"""Trusted exact BIL stage links, local observer fibers and incremental reuse."""
from core import digest,require,Refused,verified_ticket
import bil
from dataclasses import dataclass
from collections import defaultdict
@dataclass
class Stage:
 relation:object
 source_port:dict
 target_port:dict
 basis:dict
 domain:tuple
 receipt:str
def serial(r):
 return [{'input':x,'tag':v.tag,'value':v.value,'journal':v.journal} for x,v in sorted(r.rows.items())]
def binding(r,source,target,basis,domain):
 return {'source_port':source,'target_port':target,'source_basis':basis,'domain_sha256':digest(sorted(domain)),
    'relation_sha256':digest(serial(r)),'terminals':sorted(r.terminal_tags)}
def qualify(issuer,r,source,target,basis,domain):
 # Called by registered actual source adapters after native/source comparison.
 require(r.source==digest(source) and r.target==digest(target),'typed port metadata mismatch')
 r.checked(domain);d=binding(r,source,target,basis,domain)
 return Stage(r,source,target,basis,tuple(domain),issuer.issue({'kind':'SOURCE_QUALIFIED_BIL_STAGE','binding':d}))
def verify(issuer,s):
 v=verified_ticket(issuer,s.receipt)
 require(v['kind']=='SOURCE_QUALIFIED_BIL_STAGE' and v['binding']==binding(s.relation,s.source_port,s.target_port,s.basis,s.domain),'stale, forged or wrong-domain stage receipt')
 require(s.relation.source==digest(s.source_port) and s.relation.target==digest(s.target_port),'stage port metadata')
 s.relation.checked(s.domain);return v
def compose(issuer,first,second):
 verify(issuer,first);verify(issuer,second)
 require(first.target_port==second.source_port,'exact BIL port metadata mismatch')
 image={o.value for o in first.relation.rows.values() if o.tag=='VALUE'}
 require(image<=set(second.domain),'missing downstream qualification; UNKNOWN, not terminal proof')
 r=bil.compose(first.relation,second.relation,'source-qualified sequential link')
 b={'first_receipt':first.receipt,'second_receipt':second.receipt,'port_sha256':digest(first.target_port),
    'reachable_intermediate_image_sha256':digest(sorted(image)),'image_cardinality':len(image),
    'relation_sha256':digest(serial(r)),'claim':'synthetic sequential port link under declared source cuts; no ABI/runtime reachability'}
 return r,{**b,'link_receipt':issuer.issue({'kind':'QUALIFIED_BIL_LINK','binding':b})}
def check_link(issuer,r,b):
 t=verified_ticket(issuer,b.get('link_receipt'))
 require(t['kind']=='QUALIFIED_BIL_LINK' and t['binding']=={k:v for k,v in b.items() if k!='link_receipt'} and b['relation_sha256']==digest(serial(r)),'unregistered or altered composed link')
def admit_query(issuer,first,r,cert,query,channels,observation,target):
 """Trusted source adapter supplies qualified observation/required-result data
 for an independently declared query. Register exact row values, not a naked
 caller-supplied meaning or self-sealed projection."""
 verify(issuer,first);check_link(issuer,r,cert)
 require(cert['first_receipt']==first.receipt and set(first.domain)==set(r.rows),'query source/link domain')
 require(query in ('TERMINAL_STATUS','TRACE_VALUE_JOURNAL','FULL_LOCAL_OWNER_TRACE') and channels and len(set(channels))==len(channels),'unqualified query')
 rows=[]
 for x,y in sorted(r.rows.items()):
  o={k:observation(x,k) for k in channels}
  # The query result is tied to the qualified BIL outcome and, for the local
  # owner query, only the explicitly admitted local_append journal algebra.
  expected=y.tag if query=='TERMINAL_STATUS' else (y.tag,y.value,y.journal)
  if query=='FULL_LOCAL_OWNER_TRACE':
   require('prior_contents' in o and all(v[0]=='local_append' for v in y.journal),'local owner reconstruction not qualified')
   expected=(*expected,o['prior_contents']+tuple(v[1] for v in y.journal))
  z=target(x,y,query);require(z==expected,'query result not bound to qualified effect envelope')
  rows.append((x,o,z))
 return issuer.issue({'kind':'SOURCE_QUALIFIED_COMPOSED_QUERY','link_receipt':cert['link_receipt'],'query':query,'channels':channels,'rows':rows})
def fibers(issuer,r,cert,query,fields,receipt):
 check_link(issuer,r,cert)
 q=verified_ticket(issuer,receipt)
 require(q['kind']=='SOURCE_QUALIFIED_COMPOSED_QUERY' and q['link_receipt']==cert['link_receipt'] and q['query']==query,'stale or unqualified composed query receipt')
 require(set(fields)<=set(q['channels']) and len(fields)==len(set(fields)) and {x for x,_,_ in q['rows']}==set(r.rows),'query channel or coverage')
 groups=defaultdict(list)
 for x,obs,z in q['rows']:
  k=tuple(obs[f] for f in fields);groups[k].append((x,z))
 mixed=[];exact=0
 for k,g in groups.items():
  vals={z for _,z in g}
  if len(vals)==1:exact+=1
  else:
   x,z=g[0];t,w=next((t,w) for t,w in g if w!=z)
   mixed.append({'shared_observation':k,'inputs':[x,t],'required_results':[z,w]})
 return {'query':query,'fields':fields,'fibers':len(groups),'homogeneous':exact,'mixed':len(mixed),'sufficient':not mixed,'witness':mixed[0] if mixed else None}
