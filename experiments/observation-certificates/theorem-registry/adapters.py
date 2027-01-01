"""Narrow historical evidence decoders, not AST parsers or native replay.
All input bytes pinned by pins.load. Derive semantic receipts with independent
checks of row/IR content; unknown source scopes stay unknown.
"""
from itertools import product
from pins import FILES,need
from copy import deepcopy

def scope(id,unit,role,env,authority,refs,limit=None):
 return {'id':id,'unit':unit,'role':role,'environment':env,'authority':authority,
         'source_receipt':{k:FILES[k][1] for k in refs},'limit':limit}
def norm(before,after,delta,extra=None):
 return {'p':before,'q':after,'count':delta,**(extra or {})}
def paint(D,mut=False):
 E=D['paint'];T=D['paint-ledger'];need(T['sourceEvidenceSha256']==FILES['paint'][1],'ledger pin')
 X=E['mutant' if mut else 'original']; rows=X['rows']
 need(len(rows)==8 and len({(r['state'],r['query'],r['lock']) for r in rows})==8,'paint classes')
 guard=True;credit=[];frame=True
 for r in rows:
  s,q,l=r['state'],r['query'],r['lock']
  need(s in ['none','present'] and q in ['same','different'] and l in ['normal','poison'],'domain')
  need(r['result'] in ['success_take','reject'],'paint result kind');z=r['result']=='success_take';required=s=='present' and q=='same' and l=='normal'
  guard &= z==required
  need(r['next'] in ['none','present'] and r['successIncrement']==int(z),'transition')
  frame &= z or (r['next']==s and not r['writes'])
  credit.append(norm(int(s=='present'),int(r['next']=='present'),r['successIncrement']))
 sc=scope('paint-mutant' if mut else 'paint-fixed-slot','call','success_take',
    'same concrete Mutex/slot/epoch, no replenish, standard primitives; poisoned rejection admitted','SOURCE_CONDITIONAL' if not mut else 'CONTROLLED_MUTANT',['paint','paint-ledger'])
 return {'scope':sc,'credit':{'rows':credit,'initial_upper':1,'upper_complete':True},'guard':guard,'frame':frame,
   'key_scope':'exact current ticket guard (not hidden generation)','bridge':None,'identity':None}
def cas(D,mut=False):
 E=D['cas'];T=D['cas-ledger'];need(T['sourceEvidenceSha256']==FILES['cas'][1],'CAS ledger pin')
 X=E['mutant' if mut else 'original'];rows=X['rows']
 phases=['cancel','claim1','claim2'];states=['ACTIVE','CANCELLED','TERMINAL_CLAIMED']
 expect=set(product(phases,states));need({(r['phase'],r['before']) for r in rows}==expect and len(rows)==9,'CAS classes')
 credit=[];mono=True;prior=True;phase2=False
 for r in rows:
  p,s=r['phase'],r['before']
  if p=='claim2' and s=='ACTIVE':
   phase2=r['availability']=='UNREACHABLE_IF_MONOTONIC';continue
  need(r['availability']=='LEGAL' and r['after'] in states and r['terminalIncrement'] in [0,1],'CAS row')
  need((r['next']=='claim2')==(p=='claim1' and s=='CANCELLED'),'CAS phase closure')
  need(r['next'] in ['done','claim2'],'CAS continuation')
  t=r['after'];mono &= states.index(t)>=states.index(s)
  prior &= not(s!='ACTIVE' and r['result']=='Completed')
  credit.append(norm(int(s!='TERMINAL_CLAIMED'),int(t!='TERMINAL_CLAIMED'),r['terminalIncrement']))
 need(phase2 and mono,'unjustified phase omission')
 need(any(r['phase']=='claim1' and r['before']=='CANCELLED' and r['next']=='claim2' and r['terminalIncrement']==0 for r in rows),'phase2 entry')
 sc=scope('shadow-cas-mutant' if mut else 'shadow-cas-fixed-arc','microstep','successful terminal CAS',
   'same Arc allocation/lineage, no reset/external writers; strong CAS, same-object read-read coherence; phase2 reached only after observed C','SOURCE_CONDITIONAL' if not mut else 'CONTROLLED_MUTANT',['cas','cas-ledger'])
 return {'scope':sc,'credit':{'rows':credit,'initial_upper':1,'upper_complete':True},'phase_order':mono and prior,'guard':None,'frame':None,'bridge':None,'identity':None}
def cpp(D,mut=False):
 E=D['cpp'];T=D['cpp-ledger'];need(T['sourceEvidenceSha256']==FILES['cpp'][1],'C++ ledger pin')
 F=E['mutant' if mut else 'original']['functions']
 # Only consume the admitted normalized IR pattern; no inference merely from
 # QUALIFIED, printed result counts, native samples or hash alone.
 enum=lambda x:['enum','EditRawFoundationPhase',x]
 ae=lambda x:['enum','EditRawFoundationJobAcceptance',x]
 f=lambda x:['field',x];p=lambda x:['param',x]
 fold=lambda *x: __import__('functools').reduce(lambda a,b:['or',a,b],x)
 term=fold(*[['eq',p('phase'),enum(x)] for x in ['Ready','Unavailable','Cancelled','Failed']])
 job=fold(*[['eq',p('phase'),enum(x)] for x in ['Queued','Planning','Running']],['helper','is_terminal',p('phase')])
 need(F['is_terminal']['ir']==[['return',term]] and F['is_job_phase']['ir']==[['return',job]],'phase helpers')
 common=[['not',f('active_')],['ne',p('context_generation'),f('context_generation_')],['not',['present',f('active_job_token_')]],['ne',['get',f('active_job_token_')],p('job_token')]]
 guard0=fold(*common)
 guard1=fold(*common,['not',['helper','is_job_phase',p('phase')]])
 Fa=F['accept_job_status']; Fb=F['fail_active_job']
 need(Fa['paramTypes']['completed_basis_points']=='const std::uint16_t' and Fa['fieldBindings']['completed_basis_points_']['type']=='std::uint16_t','u16 bound premise')
 need(Fa['paramTypes']['context_generation']=='const std::uint64_t' and Fa['paramTypes']['job_token']=='const std::uint64_t' and Fa['fieldBindings']['active_job_token_']['type']=='std::optional<std::uint64_t>','exact key types')
 need(Fa['fieldBindings']['cancellation_requested_']['type']=='bool' and Fa['fieldBindings']['materialized_ready_']['type']=='bool','sticky types')
 A=Fa['ir'];B=Fb['ir']
 accept_tail=[['set','phase_',p('phase')],['set','completed_basis_points_',['max',f('completed_basis_points_'),p('completed_basis_points')]],
 ['set','cancellation_requested_',['or',f('cancellation_requested_'),p('cancellation_requested')]],
 ['if',['not',['helper','is_terminal',f('phase_')]], [['return',ae('Active')]]],['reset','active_job_token_'],
 ['if',['eq',f('phase_'),enum('Ready')],[['set','materialized_ready_',['lit',True]]]],['return',ae('Terminal')]]
 fail_tail=[['reset','active_job_token_'],['set','phase_',['choose',f('cancellation_requested_'),enum('Cancelled'),enum('Failed')]],['return',['lit',True]]]
 need(A[1:]==accept_tail and B[1:]==fail_tail,'C++ effects not recognized')
 guardA=A[0]==['if',guard1,[['return',ae('Stale')]]]; guardB=B[0]==['if',guard0,[['return',['lit',False]]]];guard=guardA and guardB
 reduced=[common[i] for i in [0,2,3]]
 if not guard:
  need(A[0]==['if',fold(*reduced,['not',['helper','is_job_phase',p('phase')]]),[['return',ae('Stale')]]] and (guardB or B[0]==['if',fold(*reduced),[['return',['lit',False]]]]),'unknown guard')
 # All occupancy/key/active/valid-phase equality classes. Progress and sticky
 # depend on typed max/OR IR, not testing few u16 values.
 credit=[]
 for active,present,gen,ticket,kind in product([False,True],[False,True],[False,True],[False,True],['invalid','nonterminal','terminal','fail']):
  accepted=active and present and (gen or not (guardB if kind=='fail' else guardA)) and ticket and kind!='invalid'
  spend=accepted and kind in ['terminal','fail']
  credit.append(norm(int(present),int(present and not spend),int(spend)))
 sc=scope('cpp-job-mutant' if mut else 'cpp-job-fixed-epoch','call','terminal-or-fail consumption',
   'same serialized controller/context/job epoch, no reset or regrant, no concurrent mutation, typed enum/u16 max','SOURCE_CONDITIONAL' if not mut else 'CONTROLLED_MUTANT',['cpp','cpp-ledger'])
 return {'scope':sc,'credit':{'rows':credit,'initial_upper':1,'upper_complete':True},'guard':guard,'frame':True,
         'numeric':{'transfer':'max','type_upper':65535,'sticky':['cancellation_requested_','materialized_ready_']},
         'key_scope':'exact current generation+token guard, not hidden lineage','bridge':None,'identity':None}
def graph(D,origin,case):
 X=next(c for c in D[origin]['cases'] if c['name']==case);G=X['graph']
 roles={'warmup':'single-check monitor violation','retry':'isolated controller retry violation','python':'same-identity partial-cache rejection'}
 limit=X.get('query',{}).get('horizon') if origin=='warmup' else None
 sc=scope(origin+':'+case,'action',roles[origin],
  {'warmup':'archived single complete Boolean contract trace; encoded self-loop not repeated native execution',
   'retry':'isolated controller and declared external error stub; not actual Qt scheduler',
   'python':'isolated request loop, synthetic paths/loader scripts, no actual model/network/reentrancy'}[origin],
   'DECLARED_MODEL_AND_SCOPED_OBSERVATIONS',['warmup' if origin=='warmup' else 'retry' if origin=='retry' else 'python'],limit)
 return {'scope':sc,'graph':G,'identity':None,'bridge':None}
