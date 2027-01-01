"""Requalify only changed stage; derive sufficient composed status/effect support."""
from wave_case import *
from link import check_link
import math
def report_facet(issuer,first,second,r,proof):
 channels=['append_accepted','prior_nonempty','append_journal','prior_contents']
 # Local observation available from source stage before Rust import; extra
 # property of shared retained vector is not part of local new-block summary.
 def obs(x,k):
  d,q=x;y=first.relation.rows[x]
  if k=='append_accepted':return y.tag=='VALUE'
  if k=='prior_nonempty':return bool(d)
  if k=='append_journal':return y.journal
  if k=='prior_contents':return d
  raise Refused('unqualified observer')
 def target(x,y,query):
  if query=='TERMINAL_STATUS':return y.tag
  if query=='TRACE_VALUE_JOURNAL':return y.tag,y.value,y.journal
  if query=='FULL_LOCAL_OWNER_TRACE':
   # Native source returns actual retained destination on both success/failure;
   # reconstruct via checked journal of only local appends.
   return y.tag,y.value,y.journal,x[0]+tuple(z[1] for z in y.journal)
  raise Refused('unknown query')
 queries=['TERMINAL_STATUS','TRACE_VALUE_JOURNAL','FULL_LOCAL_OWNER_TRACE']
 output={}
 for k in queries:
  receipt=admit_query(issuer,first,r,proof,k,channels,obs,target)
  allc=[]
  for n in range(5):
   for fs in itertools.combinations(channels,n):
    allc.append(fibers(issuer,r,proof,k,list(fs),receipt))
  sufficient=[set(v['fields']) for v in allc if v['sufficient']]
  mins=[sorted(s) for s in sufficient if not any(t<s for t in sufficient)]
  output[k]={'qualified_query_receipt':receipt,'candidate_channels':channels,'all_candidate_supports':allc,'inclusion_minimal_supports':mins,
       'meaning':'exact finite observer-fiber sufficiency within these scoped channels; not universal minimum software state'}
 return output
def main():
 issuer=Issuer();first,second,broad,evidence=produce(issuer)
 a,ca=compose(issuer,first['actual'],second);b,cb=compose(issuer,first['fresh_guard'],second)
 aa=report_facet(issuer,first['actual'],second,a,ca);bb=report_facet(issuer,first['fresh_guard'],second,b,cb)
 base={k:Counter(y.tag for y in r.rows.values()) for k,r in [('actual',a),('fresh_guard',b)]}
 require(base=={'actual':Counter({'CppReject':4290,'RustShape':100,'VALUE':10}),'fresh_guard':Counter({'CppReject':4390,'VALUE':10})},'source composition status counts')
 # Independent formula extending actual native fixture to all valid active blocks
 # and empty or one previously complete valid active list as retained prefix.
 # d_nonempty -> two Master tokens in d||q, so Rust cannot accept.
 V=sum(math.prod(range(22-k+1,22)) for k in range(1,23))
 require(V==138879579704209680022,'accepted valid prefix count')
 for x,y in a.rows.items():
  d,q=x;acc=good(q)
  require(y.tag==('CppReject' if not acc else 'RustShape' if d else 'VALUE'),'independent composed terminal formula')
  if y.tag=='VALUE':require(y.value==canon(q),'coarse returned q')
 for x,y in b.rows.items():
  d,q=x;require(y.tag==('VALUE' if not d and good(q) else 'CppReject'),'controlled guard formula')
 # Only local acceptance+journal does not determine downstream status in actual.
 local=next(x for x in aa['TERMINAL_STATUS']['all_candidate_supports'] if x['fields']==['append_accepted','append_journal'])
 require(not local['sufficient'],'incorrect local support')
 corrected=next(x for x in aa['TERMINAL_STATUS']['all_candidate_supports'] if x['fields']==['append_accepted','prior_nonempty'])
 require(corrected['sufficient'],'single extra bit support')
 require(['append_accepted','prior_nonempty'] in aa['TERMINAL_STATUS']['inclusion_minimal_supports'] and bb['TERMINAL_STATUS']['inclusion_minimal_supports']==[['append_accepted']],'status minimal supports')
 require(['append_accepted','append_journal','prior_nonempty'] in aa['TRACE_VALUE_JOURNAL']['inclusion_minimal_supports'],'trace support')
 require(['append_accepted','append_journal','prior_contents'] in aa['FULL_LOCAL_OWNER_TRACE']['inclusion_minimal_supports'],'owner support')
 # Source-meaningful smallest pair q=(Master), retained prefix either [] or
 # (Master). Both local append success and same journal; actual Rust sees [4]
 # vs [4,4]. No shorter admitted nonempty valid list exists.
 x=((),(4,));y=((4,),(4,))
 require(first['actual'].relation.rows[x].journal==first['actual'].relation.rows[y].journal==(('local_append',4),) and a.rows[x].tag=='VALUE' and a.rows[y].tag=='RustShape','concrete shared-state probe')
 # One extra bit separates this pair; if broader initial domain arbitrary, same
 # bit is inadequate. Extra pair verified independently with actual native source.
 require(broad[0]['journal']==broad[1]['journal'] and bool(broad[0]['initial'])==bool(broad[1]['initial']) and broad[0]['rust']!=broad[1]['rust'],'precondition-essential extra bit')
 changed=[x for x in a.rows if a.rows[x]!=b.rows[x]]
 changed_first=[x for x in a.rows if first['actual'].relation.rows[x]!=first['fresh_guard'].relation.rows[x]]
 status_changed=[x for x in a.rows if a.rows[x].tag!=b.rows[x].tag]
 journ_changed=[x for x in a.rows if a.rows[x].journal!=b.rows[x].journal]
 require(set(changed)==set(changed_first) and len(status_changed)==100 and all(x[0] for x in changed),'localized stage impact')
 fa=[x for x in a.rows if not x[0]];require(all(a.rows[x]==b.rows[x] for x in fa) and len(fa)==400,'fresh caller domain unaffected')
 require(ca['second_receipt']==cb['second_receipt']==second.receipt and ca['image_cardinality']==110 and cb['image_cardinality']==10,'downstream reuse')
 ctr={}
 def refuse(name,fn):
  try:fn()
  except (Refused,bil.Refused) as e:ctr[name]=str(e)
  else:raise Refused('false acceptance '+name)
 stale=copy.copy(first['fresh_guard']);stale.receipt=first['actual'].receipt
 refuse('reuse_old_cpp_receipt_on_guard_variant',lambda:compose(issuer,stale,second))
 wrong=copy.copy(second);wrong.source_port={**second.source_port,'value':'newly appended q only'}
 refuse('new_block_as_entire_wire_port',lambda:compose(issuer,first['actual'],wrong))
 missing=copy.copy(second);missing.relation=copy.copy(second.relation);missing.relation.rows=dict(second.relation.rows);missing.relation.rows.pop((4,4))
 refuse('missing_downstream_evidence',lambda:compose(issuer,first['actual'],missing))
 bad_link=copy.deepcopy(ca);bad_link['relation_sha256']=digest(serial(b))
 refuse('reuse_old_composed_link_on_new_source',lambda:check_link(issuer,b,bad_link))
 refuse('old_composed_query_on_guard_source',lambda:fibers(issuer,b,cb,'TERMINAL_STATUS',['append_accepted'],aa['TERMINAL_STATUS']['qualified_query_receipt']))
 refuse('unsupported_observation_channel',lambda:fibers(issuer,a,ca,'TERMINAL_STATUS',['whole_app_durable'],aa['TERMINAL_STATUS']['qualified_query_receipt']))
 refuse('terminal_with_hidden_prefix_mutation_claimed_pure',lambda:require(all(not y.journal for y in a.rows.values() if y.tag=='CppReject'),'actual source rejecting local journal is nonempty'))
 refuse('one_bit_claim_outside_valid_retained_prior',lambda:require(broad[0]['rust']==broad[1]['rust'],'same extra bit but different downstream outcomes'))
 # Honest partial new downstream source certificate computed by narrowing its
 # declared evidence domain, not forging its original ticket. Missing (4,4)
 # is UNKNOWN, never a Rust rejection derived from source absence.
 rr=copy.copy(second.relation);rr.rows=dict(rr.rows);rr.rows.pop((4,4));domain=tuple(z for z in second.domain if z!=(4,4))
 narrow=qualify(issuer,rr,second.source_port,second.target_port,{**second.basis,'facet':'negative control narrower downstream certificate, no (4,4) authority','retained_qualified_rows':109},domain)
 refuse('qualified_narrowed_downstream_domain_unknown',lambda:compose(issuer,first['actual'],narrow))
 # Same narrowed domain remains adequate for guard variant's success image.
 narrowed,nc=compose(issuer,first['fresh_guard'],narrow);require(serial(narrowed)==serial(b),'unneeded downstream row should not invalidate guard link')
 return {'schema':'SBS.ComposedRequirementSupport.1','evidence':evidence,'stage_certificates':{
    'actual_cpp':{'receipt':first['actual'].receipt,'basis':first['actual'].basis},'guard_cpp':{'receipt':first['fresh_guard'].receipt,'basis':first['fresh_guard'].basis},'unchanged_rust':{'receipt':second.receipt,'basis':second.basis}},
  'links':{'actual':ca,'fresh_guard':cb},'composition_status_counts':base,'source_domain':{'initial_dest_choices':11,'request_choices':400,'rows':4400,'independent_module_wire_domain':110,'scope':'exact finite integer fixture, not production states'},
  'symbolic_valid_list_family':{'V':V,'initial_domains':V+1,'valid_request_domains':V,'total_input_pairs':V*(V+1),'actual_values':V,'actual_RustShape':V*V,
    'guard_values':V,'guard_CppReject':V*V,'proof':'each valid list ends in Master and contains it exactly once; retained valid nonempty + new valid => duplicate Master (possibly oversize), whole Rust constructor rejects; empty destination passes unique valid q; actual native fixture is independent confirmation, not extrapolated enumeration.'},
  'supports':{'actual':aa,'fresh_guard':bb},'minimal_probe':{'same local accepted and journal':True,
    'actual_cpp_outputs':[first['actual'].relation.rows[((),(4,))].value,first['actual'].relation.rows[((4,),(4,))].value],
    'actual_composed_outcome_tags':[a.rows[((),(4,))].tag,a.rows[((4,),(4,))].tag],
    'left_exact_input':((),(4,)),'right_exact_input':((4,),(4,)),
    'minimality':'valid request min length1; retained nonempty valid list min length1; local result + ordered append journal identical, prior_nonempty bit distinguishes; no native product reachability claim'},
  'outside_initial_domain_counterexample':broad,
  'incremental':{'same_downstream_receipt':True,'downstream_native_runs':1,'old_downstream_domain':110,'new_intermediate_image':10,'cached_qualified_Rust_rows_retained':110,'reachable_Rust_rows_used_under_guard':10,'new_Rust_rows_requalified':0,
    'changed_first_rows':len(changed_first),'changed_composed_rows':len(changed),'changed_status_rows':len(status_changed),'changed_local_journal_rows':len(journ_changed),
    'unchanged_fresh_domain_rows':len(fa),'source_sensitive_observation':'guard variant changes terminal origin and can suppress local prefix writes; same normal output count alone is inadequate',
    'narrowed_downstream_control':'base link unknown on omitted (4,4); guarded link unaffected because its image excludes (4,4)'},
  'rejection_controls':ctr,'scope_limit':'synthetic isolated typed source link, no Qt/CXX ABI, app lifetime or DSP, no actual user product reuse claim; unknown outside initial retained valid list and finite fixture except independently proved all-valid symbolic family'}
if __name__=='__main__':print(json.dumps(main(),sort_keys=True,indent=2))
