"""A query-specific projection verifier for qualified finite deterministic source
cuts. Distinguish safe words vs per-step trace observers. No source lowering.
"""
from collections import defaultdict
from core import digest,require,Refused,verified_ticket
from bounded import check_cert
import copy,json
QUERIES={
 'SAFE_WORD_L':{'id':'SAFE_WORD_L','origin':'INDEPENDENT_PROPOSED_REQUIREMENT_NOT_PRODUCT_APPROVED','policy':'TOTAL_NORMAL_DESIGN_REFINEMENT','observer':'GOOD_RETURN vs FAIL (terminal or design violation) vs UNKNOWN, stop on FAIL/UNKNOWN','observation_time':'every prefix through requested horizon, not just last endpoint','continuation':'normal design-refining owned return only'},
 'DESIGN_TRACE':{'id':'DESIGN_TRACE','origin':'INDEPENDENT_PROPOSED_REQUIREMENT_NOT_PRODUCT_APPROVED','policy':'DESIGN_REFINEMENT_ALLOW_TYPED_TERMINAL','observer':'coarse returned physical presence/amount + scoped empty effects; expected typed terminal(error,argument,effects); coarse VIOLATION/UNKNOWN tags','observation_time':'every macro return/terminal through requested horizon, not raw write history','continuation':'normal design-refining owned return only; expected terminal ends word'}
}
def admit(issuer,m,certificate,query):
 check_cert(issuer,m,certificate)
 require(query.get('id') in QUERIES and query==QUERIES[query['id']],'unknown or altered independent query/observer; must requalify source/observations')
 # This adapter specifically admits the complete design-mapped region whose
 # source bridge is qualified. Unmapped pre-states stay outside query domain.
 pr=m['coarse_design']['projection'];states=sorted(x for x in m['states'] if pr[x] is not None);ss=set(states)
 require(states and set(m['initial'])<=ss,'query initial mapping')
 rows={}
 for x in states:
  for a in m['actions']:
   k=x+'|'+a;e=m['edges'][k];b=certificate['bridge'][k]
   if b['kind'].startswith('UNKNOWN'):label=['UNKNOWN'];n=None
   elif b['kind']=='VIOLATES':label=['FAIL'] if query['id']=='SAFE_WORD_L' else ['VIOLATION'];n=None
   elif e['tag']=='TERMINAL':
    require(b['kind']=='REFINES','terminal scope')
    label=['FAIL'] if query['id']=='SAFE_WORD_L' else ['EXPECTED_TERMINAL',e['error'],e['amount'],e['external_events']];n=None
   else:
    require(b['kind']=='REFINES' and e['tag']=='VALUE' and e['state'] in ss,'source successor not mapped')
    label=['GOOD_RETURN'] if query['id']=='SAFE_WORD_L' else ['RETURN',b['observed']['state'],e['external_events']]
    n=e['state']
   rows[k]={'observation':label,'next':n}
 data={'schema':'SBS.QualifiedQueryRelation.1','source_manifest_sha256':certificate['manifest_sha256'],'source_bridge_receipt':certificate['bridge_receipt'],
  'scope_sha256':certificate['scope_sha256'],'coarse_design_sha256':certificate['coarse_design_sha256'],'qualified_projection_sha256':m['source_basis']['qualified_projection_sha256'],
  'query':query,'states':states,'actions':m['actions'],'initial':m['initial'],'rows':rows,
  'authority':'QUALIFIED_ISOLATED_FINITE_MAPPED_SOURCE_CUT','outside_unknown':m['scope']['unknown_outside_scope'],
  'excluded_unmapped_pre_states':sorted(set(m['states'])-ss),'markov_environment':'all actions admitted each live state; no env steps, stop at terminal/violation/unknown'}
 return {**data,'query_receipt':issuer.issue({'kind':'QUALIFIED_QUERY_RELATION','binding':digest(data)})}
def verify_rel(issuer,rel):
 r=verified_ticket(issuer,rel.get('query_receipt'))
 require(r['kind']=='QUALIFIED_QUERY_RELATION' and r['binding']==digest({k:v for k,v in rel.items() if k!='query_receipt'}),'stale or unregistered query relation')
 states=rel['states'];acts=rel['actions'];rows=rel['rows'];ss=set(states)
 require(states and len(states)==len(ss) and set(rel['initial'])<=ss and acts and len(set(acts))==len(acts),'state/action/initial')
 require(set(rows)=={x+'|'+a for x in states for a in acts},'incomplete query relation')
 query=rel['query'];require(query.get('id') in QUERIES and query==QUERIES[query['id']],'query semantics')
 require(rel['outside_unknown'],'missing unknown scope')
 allowed={'GOOD_RETURN','FAIL','UNKNOWN'} if query['id']=='SAFE_WORD_L' else {'RETURN','EXPECTED_TERMINAL','VIOLATION','UNKNOWN'}
 for e in rows.values():
  require(set(e)=={'observation','next'} and type(e['observation']) is list and bool(e['observation']) and e['observation'][0] in allowed,'edge observer')
  require((e['next'] in ss)==(e['observation'][0] in ('GOOD_RETURN','RETURN')),'continuation semantics')
  if e['next'] is None:require(e['observation'][0] not in ('GOOD_RETURN','RETURN'),'normal return without successor')
  else:require(e['next'] in ss,'successor outside query')
 return rel
def signature(rel,x,prev):
 return tuple((json.dumps(rel['rows'][x+'|'+a]['observation'],sort_keys=True,separators=(',',':')),None if rel['rows'][x+'|'+a]['next'] is None else prev[rel['rows'][x+'|'+a]['next']]) for a in rel['actions'])
def canonical(blocks):
 return {x:min(g) for g in blocks for x in g}
def check_layer(rel,prev,cur,coarsest=True):
 states=rel['states'];require(set(cur)==set(states),'projection misses admitted source state')
 groups=defaultdict(list)
 for x in states:groups[cur[x]].append(x)
 require(all(k==min(g) for k,g in groups.items()),'noncanonical partition representation')
 signatures={}
 for k,g in groups.items():
  sig=signature(rel,g[0],prev)
  require(all(signature(rel,x,prev)==sig for x in g),'projection loses required step observation or successor')
  if coarsest:require(sig not in signatures,'sufficient but not coarsest partition')
  signatures[sig]=k
 # Refinement of prior partition follows from semantics, but check explicit.
 require(all(len({prev[x] for x in g})==1 for g in groups.values()),'depth partition unexpectedly coarser')
 return len(groups)
def layers(issuer,rel,h):
 verify_rel(issuer,rel);require(type(h) is int and 0<=h<=10000,'finite horizon')
 states=rel['states'];out=[{x:min(states) for x in states}];counts=[1];stable=None
 for n in range(1,h+1):
  prev=out[-1]
  if stable is None:
   groups=defaultdict(list)
   for x in states:groups[signature(rel,x,prev)].append(x)
   cur=canonical(groups.values());counts.append(check_layer(rel,prev,cur))
   if cur==prev:stable=n
  else:
   cur=prev;counts.append(counts[-1])
  out.append(cur)
 # Independent layer validation of fixed-point step already performed; stable
 # suffix follows by recurrence. Certificate contains query/horizon/partition hashes.
 cert={'query_receipt':rel['query_receipt'],'horizon':h,'query':rel['query']['id'],'counts':counts,
       'partition_sha256_by_depth':[digest(p) for p in out],'first_equal_adjacent_layer':stable,
       'meaning':'coarsest exact partition for action-observation words of length <= depth over admitted source states; state initially unobserved'}
 proof=issuer.issue({'kind':'VERIFIED_REQUIREMENT_PARTITION','binding':digest(cert)})
 return out,{**cert,'partition_receipt':proof}
def check_partitions(issuer,rel,out,cert):
 verify_rel(issuer,rel);r=verified_ticket(issuer,cert.get('partition_receipt'))
 require(r['kind']=='VERIFIED_REQUIREMENT_PARTITION' and r['binding']==digest({k:v for k,v in cert.items() if k!='partition_receipt'}),'unregistered partition certificate')
 require(cert['query_receipt']==rel['query_receipt'] and cert['query']==rel['query']['id'] and len(out)==cert['horizon']+1,'partition query/horizon mismatch')
 require(cert['partition_sha256_by_depth']==[digest(p) for p in out],'changed partition layer')
 require(cert['counts']==[len(set(p.values())) for p in out],'partition cardinality')
def distinguish(rel,out,x,y,h):
 """Shortest distinguishing action-observation word certificate (if any)."""
 require(0<=h<len(out) and x in out[h] and y in out[h],'witness scope')
 if out[h][x]==out[h][y]:return None
 k=next(i for i in range(1,h+1) if out[i][x]!=out[i][y]);depth=k;word=[];steps=[]
 while k:
  pick=None
  for a in rel['actions']:
   l=rel['rows'][x+'|'+a];r=rel['rows'][y+'|'+a]
   if l['observation']!=r['observation'] or (l['next'] is not None and r['next'] is not None and out[k-1][l['next']]!=out[k-1][r['next']]):
    pick=(a,l,r);break
  require(pick is not None,'partition split lacks witness')
  a,l,r=pick;word.append(a);steps.append({'left_pre':x,'right_pre':y,'action':a,'left':l,'right':r})
  if l['observation']!=r['observation']:break
  x=l['next'];y=r['next'];k-=1
 require(len(word)==depth and steps[-1]['left']['observation']!=steps[-1]['right']['observation'],'shortest length proof')
 return {'length':depth,'actions':word,'steps':steps,'minimality':'same quotient class at all earlier depths; split at this depth'}
def projection_check(rel,out,fields,observe,h):
 vals=defaultdict(list)
 for x in rel['states']:vals[tuple(observe(x,f) for f in fields)].append(x)
 for i in range(1,h+1):
  for v,g in vals.items():
   first=g[0];other=next((x for x in g if out[i][x]!=out[i][first]),None)
   if other is not None:return {'sufficient':False,'candidate_fields':fields,'earliest_split_depth':i,'same_projected_value':v,'pair':[first,other],
     'witness':distinguish(rel,out,first,other,i)}
 return {'sufficient':True,'candidate_fields':fields,'fibers':len(vals),'query_classes':len(set(out[h].values())),'horizon':h,'meaning':'every candidate fiber included in exact bounded-behavior equivalence class'}
def safe_quotient(issuer,rel,out,cert,h):
 check_partitions(issuer,rel,out,cert);require(rel['query']['id']=='SAFE_WORD_L' and 0<=h<=cert['horizon'],'safety query scope')
 # Layer-dependent quotient: root at class_H; each good successor moves to
 # class_(remaining-1). Projection is exact for each remaining horizon.
 F={out[h][x]:(x,[]) for x in rel['initial']};counts=[len(F)];visits=0;bad=None;unk=None
 for i in range(1,h+1):
  remain=h-i;G={}
  for x in sorted(F):
   seed,path=F[x]
   for a in rel['actions']:
    visits+=1;r=rel['rows'][x+'|'+a]
    if r['observation']==['GOOD_RETURN']:G.setdefault(out[remain][r['next']],(seed,path+[a]))
    elif r['observation']==['FAIL'] and bad is None:bad={'length':i,'initial':seed,'actions':path+[a]}
    elif r['observation']==['UNKNOWN'] and unk is None:unk={'length':i,'initial':seed,'actions':path+[a]}
  F=G;counts.append(len(F))
 for w,lab in [(bad,'FAIL'),(unk,'UNKNOWN')]:
  if w is None:continue
  # Representatives may be unreachable via retained word; exact equivalence
  # permits transfer, with an independently replayed actual source state word.
  x=w['initial']
  for j,a in enumerate(w['actions']):
   r=rel['rows'][x+'|'+a]
   if j==len(w['actions'])-1:require(r['observation']==[lab],'abstract witness not concretely replayed');w['last_pre']=x
   else:require(r['observation']==['GOOD_RETURN'],'abstract witness prefix failed');x=r['next']
 drops=[w['length'] for w in (bad,unk) if w is not None];lower=min(drops)-1 if drops else h
 return {'requested_horizon':h,'safe_prefix_lower':lower,'known_bad_upper':bad['length'] if bad else None,'unknown_first':unk['length'] if unk else None,
  'exact_first_bad':bad['length'] if bad and (unk is None or unk['length']>=bad['length']) else None,'bad_witness':bad,'unknown_witness':unk,
  'reachable_remaining_horizon_class_counts':counts,'max_width':max(counts),'query_class_action_visits_excluding_qualification_and_partition':visits,
  'qualification_and_partition_cost_excluded':True,'meaning':'exact query-specific quotient over same scope, not hardware performance or product coverage'}
