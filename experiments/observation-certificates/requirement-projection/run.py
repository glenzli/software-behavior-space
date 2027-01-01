"""Source-derived, requirement-driven finite observation projection experiment."""
import copy,json,itertools
from collections import defaultdict
from shadow_case import *
from projection import *
from bounded import attach
def run():
 issuer=Issuer();data,accepted=prior(issuer);result={};cache={};queries=['SAFE_WORD_L','DESIGN_TRACE'];HORIZON=101
 for facet,(m,v) in data.items():
  result[facet]={}
  for q in queries:
   rel=admit(issuer,m,v,QUERIES[q]);P,cert=layers(issuer,rel,HORIZON);check_partitions(issuer,rel,P,cert)
   # Closed-form independently specified projection: exact equality of all
   # blocks at all reported depths, not just matching numbers of classes.
   for n in range(HORIZON+1):
    by=defaultdict(list)
    for x in rel['states']:by[mathematical_projection(q,facet,n,x)].append(x)
    require(canonical(by.values())==P[n],'independent exact projection formula')
   want=([1]+[min(n+1,101)*(2 if facet=='private_drop_enabled' else 1) for n in range(1,HORIZON+1)]) if q=='SAFE_WORD_L' else ([1]+[303 if facet=='private_drop_enabled' else 202]*HORIZON)
   require(cert['counts']==want,'class count')
   fields=['p','e','b','a'];candidates=[]
   for n in range(len(fields)+1):
    for subset in itertools.combinations(fields,n):candidates.append(projection_check(rel,P,list(subset),observe,100))
   good=[set(c['candidate_fields']) for c in candidates if c['sufficient']]
   minima=[sorted(s) for s in good if not any(t<s for t in good)]
   expected={'a'} if q=='SAFE_WORD_L' else {'p','a'}
   if facet=='private_drop_enabled':expected.add('e')
   require(minima==[sorted(expected)],'unique minimal raw field subset')
   support={'candidate_subsets':candidates,'unique_inclusion_minimal_raw_fields':sorted(expected),
      'note':'raw field subsets only; query-specific derived amount threshold may be strictly coarser. Individual coordinate minimality established by shortest fiber witnesses, not general unrestricted minimal support claim.'}
   # A specific far/boundary neighbor is only distinguishable after 100 steps;
   # this confirms the exact horizon-dependent amount threshold, not immediate
   # raw field completeness. Use same p/e/b and only amounts 0,1.
   slow=distinguish(rel,P,'0:0','0:1',100)
   require(slow['length']==(100 if q=='SAFE_WORD_L' else 1),'horizon-specific witness')
   record={'query_relation_receipt':rel['query_receipt'],'query_relation_sha256':digest(rel),'partition_certificate':cert,'final_partition':P[HORIZON],
      'qualified_state_count':len(rel['states']),'qualified_state_action_count':len(rel['rows']),'unmapped_structural_state_count':len(rel['excluded_unmapped_pre_states']),
      'outside_scope_unknown':rel['outside_unknown'],'field_support':support,'amount_zero_one_distinguishing_word':slow,
      'independent_projection':'min(101-a,h+1) plus enabled bit for private mutant when h>=1' if q=='SAFE_WORD_L' else 'physical present,exact amount; add enabled bit for private mutant when h>=1',
      'exact_partition_scope':'all 505 canonical mapped source owner states for every listed horizon (not just actual seed); no initial observation, every action result observed as defined; outside unmapped domain unknown'}
   if q=='SAFE_WORD_L':
    q100=safe_quotient(issuer,rel,P,cert,100);q101=safe_quotient(issuer,rel,P,cert,101)
    old=accepted['results'][facet]['total_normal_bounded']
    require(q101['safe_prefix_lower']==old['universally_safe_prefix_lower_bound'] and q101['exact_first_bad']==old['exact_first_bad_length'],'bounded source agreement')
    require(q100['safe_prefix_lower']==(100 if facet=='actual' else 1),'bounded quotient hundred')
    record['reachable_quotient_100']=q100;record['reachable_quotient_101']=q101
    record['prior_physical_recurrence_101_row_visits']=old['relation_row_visits_across_lengths']
   result[facet][q]=record;cache[facet,q]=(rel,P,cert)
 # Check transition-observer support on the qualified finite cut, independently
 # of state support. Typed terminal payload and effect list can be factored as
 # known constants conditioned on observed tag, not silently assumed elsewhere.
 edge_support={}
 for facet,(m,v) in data.items():
  rel,P,cert=cache[facet,'DESIGN_TRACE'];codes={}
  for k,row in rel['rows'].items():
   label=row['observation'];tag=label[0]
   code=(tag,label[1]) if tag=='RETURN' else (tag,)
   if code in codes:require(codes[code]==label,'removed effect parameter not determined')
   else:codes[code]=label
  restored={k:codes[(row['observation'][0],row['observation'][1]) if row['observation'][0]=='RETURN' else (row['observation'][0],)] for k,row in rel['rows'].items()}
  require(restored=={k:row['observation'] for k,row in rel['rows'].items()},'full edge observation not recoverable')
  term=codes[('EXPECTED_TERMINAL',)];require(term==['EXPECTED_TERMINAL','InvalidRawFoundationDenoiseAmount',101,[]],'typed terminal constants not recovered')
  # Endpoints can coincide if terminal is illicitly modeled as unchanged owner.
  # 99+1 returns amount100, while 100+1 has NO returned owner. Even though a
  # "last remembered physical state" could be 100 in both, labels differ.
  l=rel['rows']['0:99|increment_one'];r=rel['rows']['0:100|increment_one']
  require(l['observation']==['RETURN','0:100',[]] and r['observation']==term and r['next'] is None,'terminal edge contrast')
  edge_support[facet]={'checked_edges':len(rel['rows']),'reconstruction_classes':len(codes),
   'retained_channels':'return-outcome tag with coarse post (on RETURN) or violation/unknown; terminal tag cannot be replaced by value',
   'recoverable_constants':{'terminal_error':'InvalidRawFoundationDenoiseAmount','terminal_argument':101,'qualified_external_event_list':[]},
   'proof':'all qualified mapped edges checked for exact factorization; these are source obligations, not assumed ambient semantics',
   'terminal_vs_return_pair':{'same_action':'increment_one','left_pre':'0:99','right_pre':'0:100','left':l,'right':r,
    'warning':'remembered last state may look 0:100 in both but terminal has no returned owner; dropping outcome tag changes safety'},
   'canonical_check_needed_for_mutant':'raw (p,a) does not detect the phased violation; canonical validity is necessary edge guard in the source→coarse bridge'}
 # Explicitly partial control uses the prior bounded issuer model, with a
 # qualification deliberately withheld. UNKNOWN must remain distinct from FAIL.
 ma,va=data['actual'];unknown_base=copy.deepcopy(ma['source_basis']);unknown_base['facet']='CONTROL_WITHHELD_SOURCE_EDGE';unknown_base['qualification']='NEGATIVE_CONTROL_PARTIAL_RELATION'
 unknown_edges=copy.deepcopy(ma['edges']);unknown_edges['0:0|increment_one']={'tag':'UNKNOWN','reason':'negative control qualification deliberately withheld'}
 mpartial=attach(issuer,ma['scope'],unknown_base,ma['states'],ma['actions'],ma['initial'],unknown_edges,ma['coarse_design'])
 vpartial=validate_manifest(issuer,mpartial);urel=admit(issuer,mpartial,vpartial,QUERIES['SAFE_WORD_L']);up,uc=layers(issuer,urel,2)
 uq=safe_quotient(issuer,urel,up,uc,2)
 require(uq['safe_prefix_lower']==0 and uq['unknown_first']==1 and uq['exact_first_bad'] is None and uq['known_bad_upper'] is None,'unknown incorrectly promoted')
 # Exact original query has one reachable class at every depth with residual H=100.
 # Full physical source relation must first be qualified and partition built.
 z=result['actual']['SAFE_WORD_L']['reachable_quotient_100']
 require(z['max_width']==1 and z['query_class_action_visits_excluding_qualification_and_partition']==700,'initial-scope residual quotient width')
 probe=hidden_history_probe(issuer,data['actual'],data['private_drop_enabled'])
 ctr={}
 def reject(name,fn):
  try:fn()
  except Refused as e:ctr[name]=str(e)
  else:raise Refused('false acceptance '+name)
 ra,pa,ca=cache['actual','SAFE_WORD_L'];rb,pb,cb=cache['private_drop_enabled','SAFE_WORD_L']
 rt,pt,ct=cache['actual','DESIGN_TRACE']
 # Inadequacy: safe-word partition alone cannot preserve complete trace.
 reject('safe_partition_promoted_to_full_trace',lambda:check_layer(rt,pt[0],pa[1]))
 # Mutant projection omitting enabled is indistinguishable under original amount
 # classes but not sufficient for mutant requirement.
 reject('old_projection_hides_enabled_mutation',lambda:check_layer(rb,pb[0],pa[1]))
 # A full raw identity partition is sufficient when checking one-step signatures,
 # but not coarsest for this requirement. Never conflate sufficient and minimal.
 identity={x:x for x in ra['states']}
 require(check_layer(ra,pa[0],identity,False)==505,'fine identity sufficient')
 reject('overfine_projection_claimed_minimal',lambda:check_layer(ra,pa[0],identity,True))
 fake=copy.deepcopy(ra);fake['rows'].pop(next(iter(fake['rows'])))
 reject('missing_qualified_query_edge',lambda:verify_rel(issuer,fake))
 fake=copy.deepcopy(ra);fake['query']['observation_time']='final endpoint only'
 reject('changed_observation_time_old_receipt',lambda:verify_rel(issuer,fake))
 reject('ordered_write_observer_not_qualified',lambda:admit(issuer,*data['actual'],{**QUERIES['DESIGN_TRACE'],'observer':'exact ordered native writes'}))
 reject('prior_source_partition_on_mutant',lambda:check_partitions(issuer,rb,pa,ca))
 reject('partition_100_relabelled_101',lambda:check_partitions(issuer,ra,pa[:101],ca))
 forged=copy.deepcopy(ca);forged['counts'][1]=1
 reject('self_sealed_claim_without_registered_receipt',lambda:check_partitions(issuer,ra,pa,forged))
 ufake=copy.deepcopy(urel);ufake['rows']['0:0|increment_one']={'observation':['GOOD_RETURN'],'next':'0:1'}
 reject('withheld_qualification_promoted_to_normal',lambda:verify_rel(issuer,ufake))
 reject('unknown_outside_scope_promoted',lambda:admit(issuer,*data['actual'],{**QUERIES['SAFE_WORD_L'],'observer':'including entire product events'}))
 # Bind exact native diagnostic to requirement and source provenance; endpoint-only
 # comparison has no power by construction, and must not be admitted as verifying
 # complete trace correctness for this witness.
 require(probe['steps'][-1]['left']==probe['steps'][-1]['right'] and not probe['minimal_observation_plan']['full_exact_final_state_discrimination'],'endpoint-only cannot distinguish')
 return {'schema':'SBS.RequirementProjectionExperiment.1','prior_pins':PINS,'results':result,'masked_history_probe':probe,'transition_observation_support':edge_support,'explicit_partial_qualification_control':{'negative_control_only':True,'query_classes_by_depth':uc['counts'],'bounded_result':uq,'qualification_reason':unknown_edges['0:0|increment_one']['reason']},'rejection_controls':ctr,
   'source_case':'real Shadow isolated Rust owner record/setters plus explicitly constructed synthetic increment macro, private mutation only',
   'scope':'previous exact source relation freshly replayed; no shared edit, UI assumption, production reachability, durable effects, full compiler, general minimality or measured performance claims',
   'reduction_note':'reachable class action visits exclude initial source qualification, query lowering and full partition construction; no runtime speedup implied, but reusable query-specific classes make repeated bounded checks much smaller'}
if __name__=='__main__':print(json.dumps(run(),indent=2,sort_keys=True))
