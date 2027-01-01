"""Update the whole-carrier stationary masks on a local source refinement.

A safe invariant is not a greatest solution if there are omitted states.
This shortcut deliberately refuses that case rather than rerun a solver.
"""
from ..environment import check,policy
from ..obligation.machine import need
from ..feedback.runtime import canonical,digest


def _admissible(edge,optimistic):
    # All actual states are in the fixed candidate carrier.
    return edge['kind']=='pass' or optimistic and edge['kind']=='unknown'


def update(old,new,prior):
    check._arena(old);check._arena(new)
    need(check.verify(old,prior),'WORD_OLD_BOUND')
    need({k:v for k,v in old.items() if k!='rows'}=={k:v for k,v in new.items() if k!='rows'}
         and old['rows'].keys()==new['rows'].keys() and old['H']==new['H']=='all','WORD_SCOPE_OR_AUTHORITY_CHANGED')
    need(all(prior[side]['stable'] and set(prior[side]['layers'][-1])==set(old['rows']) for side in ('lower','upper')),
         'WORD_NOT_WHOLE_CARRIER_REQUIRES_LOSS_RANKS')
    changed=[(s,a) for s in sorted(old['rows']) for a in old['actions'] if canonical(old['rows'][s][a])!=canonical(new['rows'][s][a])]
    result={};effects={};work={}
    for side in ('lower','upper'):
        before=prior[side]['layers'][-1];after={s:list(row) for s,row in before.items()};events=[]
        for s,a in changed:
            b=a in before[s];now=_admissible(new['rows'][s][a],side=='upper')
            need(b==_admissible(old['rows'][s][a],side=='upper'),'WORD_OLD_ROW_FACT')
            if now and not b:after[s].append(a)
            elif b and not now:after[s].remove(a)
            events.append({'state':s,'action':a,'oldAllowed':b,'newAllowed':now,
                           'effect':'ADD' if now and not b else 'REMOVE' if b and not now else 'UNCHANGED'})
        for s in after:
            after[s]=[a for a in old['actions'] if a in after[s]]
            need(after[s] and set(new['required'][s])<=set(after[s]),'WORD_NEW_NOT_WHOLE_CARRIER_CLOSED')
        # At first iteration from the entire carrier these exact offers keep
        # all states; this proves the greatest stationary bound, not merely
        # a postfixed subset. Old unchanged facts were checked by old native.
        result[side]={'layers':[after],'stable':True}
        effects[side]=events;work[side]={'changedOfferFacts':len(changed),'reusedOfferFacts':len(old['rows'])*len(old['actions'])-len(changed),
                                      'nonemptyAndMandatoryChecks':len(after),'wholeCarrierStable':True}
    result['status']='SAT'
    oldmask=prior['lower']['layers'][-1];freshmask=result['lower']['layers'][-1]
    paths,failure=policy._reachable(old,oldmask);need(failure is None,'WORD_OLD_SELECTED_OPEN')
    selected=[(s,a) for s in sorted(paths) for a in oldmask[s]]
    need(all(old['rows'][s][a]==new['rows'][s][a] and new['rows'][s][a]['kind']=='pass' for s,a in selected),
         'WORD_SELECTED_EDGE_SCOPE_DRIFT')
    newpaths,problem=policy._reachable(new,oldmask)
    need(problem is None and paths==newpaths,'WORD_OLD_POLICY_NOT_RETAINED')
    need(all(set(oldmask[s])<=set(freshmask[s]) for s in oldmask),'WORD_LOWER_NOT_INCLUDED')
    return result,{'changedSlots':[list(x) for x in changed],'offerEffects':effects,'work':work,
       'oldSafety':{'status':'RETAINED_FIXED_POLICY','selectedPassFacts':len(selected),'reachableStates':len(paths),'requiredAndNonempty':'CHECKED'},
       'oldMaximality':{'status':'REBOUND_NOT_ASSUMED','lowerMaskChanged':oldmask!=freshmask,
                        'upperMaskChanged':prior['upper']['layers'][-1]!=result['upper']['layers'][-1],
                        'wholeCarrierStable':True},'priorRef':digest(prior),'newRef':digest(result)}
