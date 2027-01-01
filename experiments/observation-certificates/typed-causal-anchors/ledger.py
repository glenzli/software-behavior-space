"""Mathematical certificate kernel for fixed finite causal-anchor envelopes.
No source extraction, runtime trust, or claim of actual assignment provenance.
"""
from collections import defaultdict
from fractions import Fraction as F

def require(x,msg):
 if not x:raise ValueError(msg)

def prepare(c):
 require(c['schema']=='causal-anchor/1','schema')
 req=c['claim']; require(req['horizon_unit']=='event' and isinstance(req['H'],int) and req['H']>=0,'horizon')
 require(c['worlds'] in ['row-product','qualified-capacity'],'world relation')
 require(c['coverage'] in ['qualified-upper','unqualified'],'coverage')
 A={s['id']:s for s in c['anchors']}; E={e['id']:e for e in c['effects']}
 require(len(A)==len(c['anchors']) and len(E)==len(c['effects']),'duplicate event identity')
 edges={e:[] for e in E}
 for i,s in A.items():
  require(s['role'] in ['linear-grant','changed-version','history-anchor','reusable-observation'],'anchor role')
  require(s['capacity'] is None or isinstance(s['capacity'],int) and s['capacity']>=0,'capacity')
  require(s['step']>=0 and s['step']<=req['H'],'anchor birth')
  require(s['role'] not in ['history-anchor','reusable-observation'] or s['capacity'] is None,'reusable role capacity')
  require(s['role']!='linear-grant' or s['capacity']==1,'linear grant')
 for i,e in E.items():
  require(e['step']>=0 and e['step']<=req['H'],'effect step')
 for x in c['edges']:
  i,j=x['effect'],x['anchor']
  require(i in E and j in A,'unknown endpoint')
  require(E[i]['step']>=A[j]['step'],'future anchor cannot justify past effect')
  require(j not in [y['anchor'] for y in edges[i]],'duplicate edge')
  require(x['identity'] in ['proved','violated','unknown'],'identity')
  if x['error_upper'] is not None:require(F(x['error_upper'])>=0,'numeric bound')
  edges[i].append(x)
 return req,A,E,edges

def maximum_matching(A,E,edges,forced=None):
 # Expand capacities only up to m; finite proof fixture. A compressed flow
 # network is preferable if many anchors or large m.
 E=list(E);m=len(E)
 caps={j:(m if s['capacity'] is None else min(m,s['capacity'])) for j,s in A.items()}
 fixed={}
 if forced is not None:
  i,j=forced
  if i not in E or j not in [x['anchor'] for x in edges[i]] or caps[j]<=0:return None
  caps[j]-=1;E.remove(i);fixed[i]=j
 matched={}
 def visit(i,seen):
  for x in edges[i]:
   j=x['anchor']
   for k in range(caps[j]):
    slot=(j,k)
    if slot in seen:continue
    seen.add(slot)
    if slot not in matched or visit(matched[slot],seen):
     matched[slot]=i;return True
  return False
 for i in E:
  if not visit(i,set()):return None
 return {**fixed,**{i:j for (j,k),i in matched.items()}}

def evaluate(c):
 req,A,E,edges=prepare(c)
 if c['coverage']!='qualified-upper':
  return {'status':'UNKNOWN_UNQUALIFIED_COVERAGE','feasible':None,'supported':None}
 # require nonempty row for each effect. If no modeled assignment, distinguish
 # inconsistency of declared relation, not vacuously safe source.
 if any(not v for v in edges.values()):
  return {'status':'INCONSISTENT_EMPTY_ROW','feasible':False,'supported':[]}
 calls=0
 if c['worlds']=='qualified-capacity':
  witness=maximum_matching(A,E,edges);calls+=1
  if witness is None:return {'status':'INCONSISTENT_CAPACITY','feasible':False,'supported':[],'matching_calls':calls}
  supported=[]
  for i,v in edges.items():
   for x in v:
    if maximum_matching(A,E,edges,(i,x['anchor'])) is not None:supported.append(x)
    calls+=1
  # Exact max demand for each finite anchor over feasible capacity-respecting
  # assignments isn't needed to certify at-most-capacity; capacity itself is premise.
  count={'basis':'qualified-capacity','robust':True,'max_independent':None}
 else:
  supported=[x for v in edges.values() for x in v]
  demand={j:sum(x['anchor']==j for x in supported) for j in A}
  violation={j:n for j,n in demand.items() if A[j]['capacity'] is not None and n>A[j]['capacity']}
  count={'basis':'row-product','robust':not violation,'max_independent':demand,'violations':violation}
  witness={i:v[0]['anchor'] for i,v in edges.items()}
 bad_id=[(x['effect'],x['anchor']) for x in supported if x['identity']=='violated']
 unk_id=[(x['effect'],x['anchor']) for x in supported if x['identity']=='unknown']
 tol=F(req['error_tolerance']) if req.get('error_tolerance') is not None else None
 ub=[F(x['error_upper']) for x in supported if x['error_upper'] is not None]
 bad_bound=[(x['effect'],x['anchor']) for x in supported if tol is not None and x['error_upper'] is not None and F(x['error_upper'])>tol]
 unknown_bound=[(x['effect'],x['anchor']) for x in supported if tol is not None and x['error_upper'] is None]
 # Failure of an upper error bound to fit tolerance is evidence gap, not a
 # concrete counterexample; no lower claim unless actual source witness qualified.
 obligations={'capacity':count,'identity_violating_candidates':bad_id,'identity_unknown_candidates':unk_id,
              'numeric_bound_exceeds':bad_bound,'numeric_unknown':unknown_bound,
              'numeric_max_upper':str(max(ub,default=F(0))) if all(x['error_upper'] is not None for x in supported) else None}
 safe=count['robust'] and (not req['need_identity'] or not bad_id and not unk_id) and not bad_bound and not unknown_bound
 return {'status':'PROVED_ON_DECLARED_UPPER_IF_PREMISES' if safe else 'NOT_CERTIFIED_ON_DECLARED_UPPER',
         'feasible':True,'one_model_assignment':witness,'supported':sorted((x['effect'],x['anchor']) for x in supported),
         'obligations':obligations,'matching_calls':calls}
