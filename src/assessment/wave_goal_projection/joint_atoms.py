"""Fixed, source-qualified ordered diagonal and final member atoms.
No generic joint observer, source admission, or arbitrary array read.
"""
from collections import defaultdict,Counter
from dataclasses import dataclass
from ...feedback.runtime import canonical,digest,sha,ROOT
from ...obligation.machine import need
from .. import wave_chain_roster as native
from . import core

JOINT='JOINT_ORDERED_RETIRED_EQUAL_V1'
MEMBER='FINAL_RETIRED_LITERAL_MEMBER_V1'
RULE_SOURCE='src/raii_release/relation.mjs'
RULE_SHA='64d85db573add3bc40394f2b5e41a009c858a7ceedf404981ada247fb44ea44a'
PRIOR='preserve fuel/current/callback/ordered retired/other slot'
POST='preserve fuel/current/callback/readers/both slots; only vector clear when count zero'
COLLECT_RULE='old projected collect rule under same retained owner/epoch and standard qualified vector clear/empty; whole ordered vector clears only if n=0, otherwise unchanged; other modeled fields unchanged'
BEFORE=('before','retired')
FINAL=('afterPrefix','final','retired')

@dataclass
class Frame:
    base: core.Certified
    proof: dict

def certify_frame(relation,base,qualification):
    """Consume the already independently qualified complete ordered source rule.
    The original trusted checker regenerated cloned before→reset→collect values
    and target identity, including ordered vector and explicit frame. This
    additional check binds that exact rule and every offered paired context,
    NOT just equality of emptiness bits. No new identity atom reads here.
    """
    scope=relation['scope'];loc=relation['locations']
    need(sha((ROOT/RULE_SOURCE).read_bytes())==RULE_SHA
         and qualification['sourceRuleSHA']==RULE_SHA and qualification['relationRef']==base.certificate['relationRef']
         and qualification['scopeRef']==relation['scopeRef']
         and qualification['ownerRef']==relation['ownerRef'] and qualification['epochRef']==relation['epochRef']
         and qualification['joinRef']==relation['joinRef'] and qualification['sourceRef']==relation['sourceRef']
         and qualification['qualificationRef']==relation['qualificationRef']
         and qualification['clock']==native.CLOCK and qualification['authority']==scope['authority']
         and scope['assumptions']['collect']==COLLECT_RULE
         and 'retired (ordered A/B vector)' in scope['projections']
         and relation['theorem']['releaseRetiredUnchanged'] is True
         and relation['theorem']['collectRetiredNonempty']=='b AND n>1'
         and relation['composition']==native.SCOPE and relation['actualRuntime']=='UNKNOWN'
         and loc['retired']!=loc['readers'],'JOINT_SOURCE_ORDERED_FRAME')
    branches=Counter();contexts=defaultdict(list)
    for key,(a,chain) in base.points.items():
        k=base.keys[key];o,b,e,i=k
        if chain is None:
            need(not e and a['Rminus']==[] and a['Rplus']=={'kind':'OPEN','carrierClosed':False}
                 and a['completedClock'] is None,'JOINT_OPEN_NOT_COMPLETED')
            branches['OPEN']+=1;continue
        x,y,j=(chain[s] for s in ('release','collect','bridge'))
        need(e and x is a and x['frame']==PRIOR and y['frame']==POST
             and x['afterStateRef']==y['stateRef']==j['intermediateStateRef']
             and x['ownerRef']==y['ownerRef']==j['ownerRef']==qualification['ownerRef']
             and x['epochRef']==y['epochRef']==j['epochRef']==qualification['epochRef']
             and j['joinRef']==qualification['joinRef'] and j['completedClock']==2,
             'JOINT_PAIRED_ORDERED_FRAME')
        # Independently bind branch guard and ordered effect shape. Values of
        # the original arrays were checked by old source qualification; we do
        # not use identities of those arrays to compute J here.
        journal=y['journal'];n=core._values(k)['n']
        need([(z['kind'],z.get('operation')) for z in x['journal']]==[
                ('CALLER_GUARD',None),('ATOMIC_RMW','fetch_sub'),('RESET_COMPLETION',None)]
             and x['journal'][1]['locationRef']==loc['readers']
             and x['journal'][1]['old']==n and x['journal'][1]['new']==n-1,
             'JOINT_RELEASE_FRAME_JOURNAL')
        expected=[('READ','atomic load')]+([('WRITE','vector clear')] if o else [])+[('READ','vector empty'),('EXIT',None)]
        need([(z['kind'],z.get('operation')) for z in journal]==expected
             and journal[0]['locationRef']==loc['readers'] and journal[0]['observed']==n-1
             and journal[-2]['locationRef']==loc['retired']
             and (not o or journal[1]['locationRef']==loc['retired'] and journal[1]['after']==[]),
             'JOINT_COLLECT_FRAME_JOURNAL')
        branch='CLEAR_TO_EMPTY' if o else 'JOINT_DIAGONAL_FRAME'
        branches[branch]+=1
        contexts[branch].append({'pointRef':a['pointRef'],'beforeStateRef':key[0],
                                 'middleStateRef':x['afterStateRef'],'finalStateRef':y['afterStateRef'],
                                 'jointRelationRef':chain['jointRelationRef'],'slot':i})
    need(dict(branches)=={'CLEAR_TO_EMPTY':104,'JOINT_DIAGONAL_FRAME':248,'OPEN':152},'JOINT_FRAME_COVER')
    body={'format':'sbs.wave-fixed-pair-ordered-frame/1','sourceAuthority':qualification,
          'baseCarrierCertificateRef':base.certificate['seal'],'relationRef':base.certificate['relationRef'],
          'ruleSource':RULE_SOURCE,'ruleSHA':RULE_SHA,
          'rule':'V_mid=V; V_final=[] if readers_after_reset=0, otherwise V_final=V (ordered projected A/B values); clear expression iff count zero',
          'sourceAlphabetProof':'Existing pinned relation.mjs valid(s) verifies every carrier retired element is string A or B; exact qualified target preserves this alphabet',
          'sourceFrameAssumptions':{k:scope['assumptions'][k] for k in ('owner','frame','collect','seam')},
          'scopeRef':relation['scopeRef'],'ownerRef':relation['ownerRef'],'epochRef':relation['epochRef'],
          'clock':native.CLOCK,'observation':native.OBS,
          'authority':'EXISTING_QUALIFIED_ORDERED_FRAME_NOT_EMPTYNESS_ONLY',
          'branches':dict(branches),'completePairedContexts':dict(contexts),
          'additionalGoalIdentityReads':0,'actualRuntime':'UNKNOWN','newActualRows':0,'repeatedSeam':'OPEN'}
    return Frame(base,{**body,'seal':digest(body)})

def _path(expr):
    return tuple(expr[1:]) if type(expr)is list and expr and expr[0]=='read' else None

def recognize(expr,mode):
    if mode==JOINT and len(expr)==3 and expr[0] in ('eq','ne') and {_path(expr[1]),_path(expr[2])}=={BEFORE,FINAL}:
        return {'operation':expr[0],'literal':None,'roles':[list(_path(a)) for a in expr[1:]],'rule':JOINT}
    if mode==MEMBER and len(expr)==3 and expr[0]=='contains' and _path(expr[1])==FINAL and len(expr[2])==2 and expr[2][0]=='lit':
        return {'operation':'contains','literal':expr[2][1],'roles':[list(FINAL)],'rule':MEMBER}
    raise core.RefinementRequired('forbidden','only selected exact ordered before/final eq/ne or final retired contains typed literal')

def calculate(req,frame,mode):
    """Independent where first, then only supported entered terminal atoms."""
    native.requirement(req);base=frame.base
    need(mode in (JOINT,MEMBER),'JOINT_ATOM_MODE')
    if req['goal']==native.CONTINUE:
        labels,audit=core.calculate(req,base)
        audit['route']='JOINT_OBSERVATION_NO_COMPLETE_TARGET'
        return base,labels,audit,None
    keys=[k for k in base.cells if k[3] in req['slots']]
    where,wa=core._decision_groups(keys,req['where'],'where')
    reached=[k for k in keys if where[k][0] is True and k[2]]
    if not reached:
        labels,audit=core._finalize(req,base,where,wa,{},
            {'phase':'forbidden','notEvaluated':'NO_ENTERED_TARGET_COMPLETION','inputCells':0,'monitorCalls':0})
        audit['route']='JOINT_OBSERVATION_NO_COMPLETE_TARGET'
        return base,labels,audit,None
    atom=recognize(req['forbidden'],mode)
    literal=atom['literal'];typed_member=type(literal)is str and literal in ('A','B')
    members=defaultdict(list);newkeys={};newwhere={};observations={};obligations=[]
    relevant_points=0;constant_points=0
    for k,ks in base.cells.items():
        if k not in reached:
            members[k].extend(ks)
            for q in ks:newkeys[q]=k
            if k in where:newwhere[k]=where[k]
            continue
        o,b,e,i=k;block=defaultdict(list)
        if mode==JOINT:
            derivation='CLEAR_TO_EMPTY' if o else 'JOINT_DIAGONAL_FRAME'
        elif o or not b:
            derivation='QUALIFIED_FINAL_EMPTY'
        elif not typed_member:
            derivation='OUTSIDE_EXACT_TYPED_AB_ALPHABET'
        else:
            derivation='MEMBER_TRANSFER_VIA_QUALIFIED_JOINT_DIAGONAL'
        for q in ks:
            s,slot=q;a,chain=base.points[q]
            need(e and chain is not None and slot==i and s==a['stateRef'],'JOINT_ATOM_SELECTED_CONTEXT')
            if mode==JOINT:
                result=not(o and b);constant_points+=1
            elif o or not b or not typed_member:
                result=False;constant_points+=1
            else:
                relevant_points+=1
                if s not in observations:
                    # Single exact qualified before stateRef read at a time,
                    # not one final membership per slot. Only this typed literal.
                    v=base.states[s]['state']['retired']
                    need(type(v)is list and bool(v) and all(type(x)is str and x in ('A','B') for x in v),
                         'JOINT_MEMBER_SOURCE_VALUE')
                    observations[s]={'stateRef':s,'value':literal in v,'beforeVectorRef':digest(v),'consumingPoints':[]}
                obs=observations[s];result=obs['value']
                obs['consumingPoints'].append({'slot':slot,'pointRef':a['pointRef'],'jointRelationRef':chain['jointRelationRef']})
            k2=(*k,result);members[k2].append(q);newkeys[q]=k2;newwhere[k2]=where[k]
            block[result].append(a['pointRef'])
        obligations.append({'baseCell':list(k),'derivation':derivation,
                            'members':[{'atomValue':v,'pointRefs':refs,'weight':len(refs)} for v,refs in sorted(block.items())]})
    need(set(newkeys)==set(base.keys) and sum(map(len,members.values()))==504
         and relevant_points+constant_points==sum(len(base.cells[k]) for k in reached)
         and relevant_points==sum(len(x['consumingPoints']) for x in observations.values())
         and len({p['pointRef'] for x in observations.values() for p in x['consumingPoints']})==relevant_points,
         'JOINT_ATOM_MEMBER_COVER')
    body={'format':'sbs.wave-fixed-joint-atom-readout/1','frameCertificateRef':frame.proof['seal'],
          'baseCarrierCertificateRef':base.certificate['seal'],'sourceScopeRef':base.certificate['scopeRef'],
          'relationRef':base.certificate['relationRef'],'requirementRef':digest(req),'whereRef':digest(req['where']),
          'slots':req['slots'],'clock':native.CLOCK,'atom':atom,'recognizedExpression':req['forbidden'],
          'phase':'QUALIFIED_COMPLETE_PAIR_TERMINAL_ONLY','baseCells':len(base.cells),'refinedCells':len(members),
          'selectedCompletedPointCount':relevant_points+constant_points,'constantAtomPoints':constant_points,
          'additionalIdentityStateReads':len(observations),'transferredMemberPointCount':relevant_points,
          'stateMembership':[observations[s] for s in sorted(observations)],
          'selectedCompletedObligations':obligations,'actualRuntime':'UNKNOWN','newActualRows':0,'repeatedSeam':'OPEN'}
    atomcert={**body,'seal':digest(body)}
    fresh=core.Certified(base.states,base.points,newkeys,dict(members),atomcert)
    active=[k for k in fresh.cells if len(k)==5]
    # Bool atom is the original expression's exact value for contains, or
    # exact ordered-vector-equal for eq/ne. Native monitor handles final logic.
    op='ne' if atom['operation']=='ne' else 'eq'
    expr=[op,['read','params','refinedMatch'],['lit',True]]
    forbidden,fa=core._group_compiled(active,expr,('refinedMatch',),
       [{'path':atom['roles'],'scalar':'refinedMatch','proof':mode,'certificateRef':atomcert['seal']}],'forbidden')
    labels,audit=core._finalize(req,fresh,newwhere,wa,forbidden,fa)
    audit['route']='QUALIFIED_JOINT_ATOM_SELECTED_TERMINAL_READOUT'
    return fresh,labels,audit,atomcert
