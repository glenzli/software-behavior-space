"""One new exact observation: equality of qualified final retired list to a literal.
Only selected completed target cells are eligible; source roster and prior quotient
remain immutable. This is not general array/identity or transition refinement.
"""
from collections import defaultdict
from src.feedback.runtime import canonical,digest
from src.obligation.machine import need
from src.assessment import wave_chain_roster as native
from . import core as p

def refine(req,cert):
    native.requirement(req)
    if req['goal']==native.CONTINUE:raise p.RefinementRequired('forbidden','continuation has no target')
    expr=req['forbidden']
    path=['read','afterPrefix','final','retired']
    matches=[]
    if len(expr)==3 and expr[0] in ('eq','ne'):
        for a,b in ((expr[1],expr[2]),(expr[2],expr[1])):
            if a==path and len(b)==2 and b[0]=='lit' and type(b[1]) is list and b[1]:
                matches.append(b[1])
    if len(matches)!=1:raise p.RefinementRequired('forbidden','only exact final-retired nonempty-list literal equality')
    literal=matches[0]
    target=canonical(literal)
    keys=[k for k in cert.cells if k[3] in req['slots']]
    where,wa=p._decision_groups(keys,req['where'],'where')
    selected=[k for k in keys if where[k][0] is True and k[2]]
    members=defaultdict(list);newkeys={};newwhere={}
    inspected=0;saved_empty=0;obligations=[]
    for k,ks in cert.cells.items():
        if k not in selected:
            members[k].extend(ks)
            for q in ks:newkeys[q]=k
            if k in where:newwhere[k]=where[k]
            continue
        block=defaultdict(list);emptiness=p._values(k)['finalB'] is False
        for q in ks:
            if emptiness:
                # Certificate established exactly empty, so nonempty literal cannot match.
                match=False;saved_empty+=1
            else:
                chain=cert.points[q][1]
                final=cert.states[chain['collect']['afterStateRef']]['state']
                need(type(final['retired'])is list and bool(final['retired']),'REFINE_FINAL_RETIRED')
                match=canonical(final['retired'])==target;inspected+=1
            k2=(*k,match);members[k2].append(q);newkeys[q]=k2
            block[match].append(cert.points[q][0]['pointRef'])
            newwhere[k2]=where[k]
        obligations.append({'baseCell':list(k),'authority':'PRIOR_EMPTYNESS_CERTIFICATE' if emptiness else 'DIRECT_QUALIFIED_FINAL_PORT_LITERAL_EQUALITY',
                            'members':[{'equalsLiteral':v,'pointRefs':refs,'weight':len(refs)} for v,refs in sorted(block.items())]})
    need(set(newkeys)==set(cert.keys) and sum(map(len,members.values()))==504,'REFINE_MEMBER_COVER')
    body={'format':'wave.fixed-goal-local-observation-refinement/1','baseCarrierCertificateRef':cert.certificate['seal'],
          'sourceScopeRef':cert.certificate['scopeRef'],'relationRef':cert.certificate['relationRef'],
          'goalWhereRef':digest(req['where']),'requirementRef':digest(req),'slots':req['slots'],
          'atom':{'path':path[1:],'literal':literal,'semantics':'EXACT_TYPED_CANONICAL_JSON_EQUALITY'},
          'baseCells':len(cert.cells),'refinedCells':len(members),
          'nonemptyLiteralSourcePointsInspected':inspected,'emptyCertificatePointsNotInspected':saved_empty,
          'selectedCompletedObligations':obligations,'actualRuntime':'UNKNOWN','newActualRows':0,'repeatedSeam':'OPEN'}
    fresh=p.Certified(cert.states,cert.points,newkeys,dict(members),{**body,'seal':digest(body)})
    reached=[k for k in fresh.cells if len(k)==5]
    transformed=[expr[0],['read','params','refinedMatch'],['lit',True]] if expr[1]==path else [expr[0],['lit',True],['read','params','refinedMatch']]
    fa={'phase':'forbidden','notEvaluated':'NO_ENTERED_TARGET_COMPLETION','inputCells':0,'monitorCalls':0}
    forbidden={}
    if reached:
        forbidden,fa=p._group_compiled(reached,transformed,('refinedMatch',),
          [{'path':path[1:],'scalar':'refinedMatch','proof':'LOCALLY_CERTIFIED_LITERAL_EQUALITY','certificateRef':fresh.certificate['seal']}],'forbidden')
    labels,audit=p._finalize(req,fresh,newwhere,wa,forbidden,fa)
    audit['route']='CERTIFIED_SELECTED_FINAL_LIST_LITERAL_REFINEMENT'
    return fresh,labels,audit
