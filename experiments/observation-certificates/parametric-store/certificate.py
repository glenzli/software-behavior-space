"""Syntactic admission of finite-list parametric transition rules.
The universal lemmas are manifested separately in REPORT.md; not a proof kernel.
"""
import ast,hashlib,json
from frontend import require,digest,lower,methods,schema,H

def keyed_overwrite_append(m):
 """Generic narrow IR shape: finite key scan, guarded map lookup, fixed
 writes to that referent, then one append of the input reference."""
 require(len(m['ir'])==2,'one loop plus one tail append required')
 loop,tail=m['ir']
 require(loop[0]=='for' and len(loop)==4,'qualified list loop')
 _,key,it,body=loop
 require(it[0]=='attr' and it[1][0]=='read' and it[1][1]!='self','input list field')
 arg=it[1][1];members=it[2]
 require(len(body)==1 and body[0][0]=='if','one guarded loop body')
 _,guard,inside=body[0]
 require(guard[0]=='in' and guard[1]==('read',key),'same current key membership guard')
 mp=guard[2]
 require(mp[0]=='attr' and mp[1]==('read','self'),'owner dictionary')
 require(len(inside)>=2 and inside[0][0]=='assign','map referent binding')
 local=inside[0][1]
 require(inside[0][2]==('subscript',mp,('read',key)),'same checked map/key lookup')
 updates=[]
 for st in inside[1:]:
  require(len(st)==4 and st[0]=='write' and st[1]==('read',local),'unqualified loop effect')
  field,value=st[2:]
  require(value[0]=='lit' or (value[0]=='attr' and value[1]==('read',arg)),'unstable overwrite value')
  updates.append((field,value))
 require(len({k for k,_ in updates})==len(updates),'repeated field not admitted')
 require(len(tail)==3 and tail[0]=='append' and tail[1][0]=='attr' and tail[1][1]==('read','self') and tail[2]==('read',arg),'one append of input after loop')
 return {'key_binder':key,'input':arg,'input_list_field':members,'owner_map':mp[2],
         'target_binding':local,'updates':updates,'owner_tail_list':tail[1][2],
         'semantic_key':m['semantic_key'],'source_sha256':m['source_sha256'],'anchors':m['anchors'],
         'proof_rule':'keyed constant/immutable-input overwrite; skip missing; suffix append once'}

def add_page_cut(storage):
 m=methods(storage)['add_page'];b=m.body
 def eq(n,s):return ast.dump(n,include_attributes=False)==ast.dump(ast.parse(s).body[0],include_attributes=False)
 require(len(b)==3 and eq(b[0],'self.pages.append(page)') and eq(b[1],'self.pages_by_id[page.id] = page') and isinstance(b[2],ast.For),'unexpected add_page prefix')
 require(ast.unparse(b[2].iter)=='page.keywords' and not b[2].orelse,'empty-iteration guard needed')
 return {'writes':['append pages referent','map update at input.id'],'scope':'exact empty built-in keywords list; body executes zero times','source_sha256':H(ast.get_source_segment(storage,m).encode()),'semantic_key':digest([ast.dump(n,include_attributes=False) for n in b])}

def observer(m):
 ir=m['ir']
 if len(ir)==1 and ir[0][0]=='return':
  comp=ir[0][1];extra=None
 elif len(ir)==2 and ir[0][0]=='assign':
  comp=ir[0][2];name=ir[0][1];ret=ir[1]
  require(ret==('return',('tuple',(('attr',('read','self'),'index_pages'),('read',name)))),'unknown compound observer return')
  extra='owner index_pages reference'
 else:raise ValueError('unsupported observer')
 require(len(comp)==5 and comp[0]=='listcomp' and comp[2]==('attr',('read','self'),'pages') and comp[4]==('read',comp[1]),'observer not an identity-preserving filter')
 x=comp[1]
 require(len(comp[3])==1,'unqualified predicate list')
 cond=comp[3][0]
 if cond==('not',('attr',('read',x),'indexed')):pred='not_indexed'
 elif cond==('is_none',('attr',('read',x),'parent_index_id')):pred='parent_none'
 else:raise ValueError('unqualified observer predicate')
 return {'predicate':pred,'preserves_order_and_multiplicity':True,'fresh_outer_list_shared_elements':True,'other_return':extra,'semantic_key':m['semantic_key'],'source_sha256':m['source_sha256']}

ASSUMPTIONS={'heap':'finite ordinary builtin list/dict and original dataclasses; typed distinct owner collections and no structural alias to input member lists; reference aliases between Page occurrences/map values allowed',
 'execution':'sequential terminating normal actions; no external callbacks, concurrent/interleaving writes, exceptions, memory failures or mutable descriptors',
 'input':'arbitrary finite string-key member list; stable input IndexPage.id is a non-None str; input reference and member list stable during call; existing Page flags bool/Optional[str]',
 'fixed_map_block':'owner map and ordered owner page references unchanged across add_index actions; no external writes; every finite key word permitted; input index lists/objects chosen in admitted ordinary heap',
 'mixed_actions':'add_index_page as above; add_page with exactly empty keywords and incoming coherent Page; clear fresh owner slots; arbitrary finite legal sequences',
 'observation':'Page reference identity, not display ID/dataclass equality, with order/multiplicity; separate returned index-list and transient trace ports'}

def qualify(storage,models):
 spec=schema(storage,models);ms=lower(storage,models)
 rule=keyed_overwrite_append(ms['add_index_page'])
 require(spec['PageStore'][rule['owner_map']]=='Dict[str,Page]' and spec['IndexPage'][rule['input_list_field']]=='List[str]' and spec['PageStore'][rule['owner_tail_list']]=='List[IndexPage]','typed port mismatch')
 want=[('indexed',('lit',True)),('parent_index_id',('attr',('read',rule['input']),'id'))]
 # Both writes are essential; ordering relevant to transient trace, but
 # endpoints only require both exactly once. Actual source order recorded.
 coherent=dict(rule['updates'])==dict(want) and spec['Page']['indexed']=='bool' and spec['Page']['parent_index_id']=='Optional[str]' and spec['IndexPage']['id']=='str'
 clear=ms['clear']
 require(len(clear['ir'])==5 and set(clear['ir'])=={('fresh_slot',k,'list' if t.startswith('List[') else 'dict') for k,t in spec['PageStore'].items()},'fresh distinct owner epoch required')
 ap=add_page_cut(storage)
 oo={k:observer(ms[k]) for k in ('get_retrieval_candidates','get_search_pool')}
 filters={x['predicate'] for x in oo.values()}
 comparison='identical_predicates' if len(filters)==1 else 'coherence_equivalent'
 return {'assumptions':ASSUMPTIONS,'rule':rule,'coherence_action':coherent,'fresh_epoch':{'semantic_key':clear['semantic_key'],'source_sha256':clear['source_sha256'],'ir':clear['ir']},
 'add_page_cut':ap,'observers':oo,'comparison':comparison,'coarsest_repair_quotient_admitted':coherent and comparison=='coherence_equivalent',
 'mixed_invariant_admitted':coherent,'model_schema_sha256':digest(spec)}

def proof_keys(cert):
 # These are source qualification dependencies, not universal proof hashes.
 r=cert['rule'];a=cert['assumptions'];schema_key=cert['model_schema_sha256']
 base=digest([r['semantic_key'],r['source_sha256'],schema_key,a['heap'],a['execution'],a['input'],a['fixed_map_block']])
 mixed=digest([base,cert['coherence_action'],cert['fresh_epoch']['semantic_key'],cert['fresh_epoch']['source_sha256'],cert['add_page_cut'],a['mixed_actions']])
 obs=digest([base,cert['comparison'],cert['observers'],a['observation']])
 return {'parametric_endpoint_summary':base,'mixed_coherence':mixed,
         'observer_equivalence_and_repair_quotient':obs}
