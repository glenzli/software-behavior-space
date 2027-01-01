"""Same optimum by exact projection and an independently checked tight tree.

No search for new lower bounds; the accepted native proof is the only lower
bound authority. A failed candidate is not evidence that all alternatives fail.
"""
from collections import Counter
from dataclasses import dataclass
from ..feedback.runtime import sha
from ..obligation.machine import need
from .admission import native


@dataclass(frozen=True)
class _Accepted:
    game: str
    proof: str
    nodes: int


def accept(old,cert):
    adaptive,checker=native()
    checker.verify(old,cert)
    need(cert['status']=='CERTIFIED_OPTIMUM',"OLD_OPTIMUM_UNPROVED")
    return _Accepted(adaptive.validate(old),adaptive.digest(cert),len(cert['nodes']))


def bind(old,new,projection):
    adaptive,_=native()
    adaptive.validate(old);adaptive.validate(new)
    need(old['qualification']==new['qualification']=='complete-stable-cut',"CHANGING_OR_INCOMPLETE_CUT")
    need(adaptive.canon({k:v for k,v in old['binding'].items() if k!='query'})==
         adaptive.canon({k:v for k,v in new['binding'].items() if k!='query'}),"SOURCE_SCOPE_DRIFT")
    need(old['cost']==new['cost'],"PRICE_DRIFT")
    need(len(old['rows'])==len(new['rows']),"SUPPORT_DRIFT")
    for r,s in zip(old['rows'],new['rows']):
        need(r['id']==s['id'] and adaptive.canon(r['obs'])==adaptive.canon(s['obs']),"ROW_OBSERVATION_DRIFT")
        need(r['mass']==s['mass'],"MASS_DRIFT")
        need(len(r['allowed'])==len(s['allowed'])==1 and projection(s['allowed'][0])==r['allowed'][0],"NOT_REFINEMENT")
    return len(old['rows'])


def audit(game,tree,*,diagnostic=False):
    adaptive,_=native();adaptive.validate(game)
    need(game['qualification']=='complete-stable-cut',"CHANGING_OR_INCOMPLETE_CUT")
    stats=Counter();mixed=[]
    def walk(rows,t,cost,depth):
        need(type(t) is dict and depth<=len(game['cost']),"TREE_STRUCTURE")
        stats['treeNodes']+=1
        if set(t)=={'act'}:
            stats['leaves']+=1;stats['leafRowChecks']+=len(rows)
            labels={}
            for r in rows:
                need(len(r['allowed'])==1,"NONEXACT_LEAF_DOMAIN")
                labels.setdefault(r['allowed'][0],r['id'])
            if len(labels)!=1:
                mixed.append({'labels':labels,'oldAct':t['act']})
            elif not diagnostic:
                need(t['act']==next(iter(labels)),"WRONG_LEAF_LABEL")
            return cost,cost*sum(r['mass'] for r in rows)
        need(set(t)=={'read','if'} and t['read'] in game['cost'] and type(t['if']) is dict,"TREE_STRUCTURE")
        f=t['read'];groups={}
        for r in rows:groups.setdefault(adaptive.atom(r['obs'][f]),[]).append(r)
        need(len(groups)>1 and groups.keys()==t['if'].keys(),"TREE_BRANCH_COVERAGE")
        stats['readNodes']+=1;stats['rowReadTraversals']+=len(rows)
        out=[walk(rr,t['if'][v],cost+game['cost'][f],depth+1) for v,rr in groups.items()]
        return max(w for w,_ in out),sum(c for _,c in out)
    w,total=walk(game['rows'],tree,0,0)
    need(diagnostic or not mixed,"MIXED_JOINT_LEAF")
    return {'worst':w,'total':total,'counter':dict(stats),'mixedLeaves':mixed}


def tight(old,cert,tree):
    adaptive,_=native();rows=old['rows'];n=len(rows);tab=cert['nodes'];stats=Counter();seen=set()
    def walk(B,b,node,t):
        k=str(b)+':'+sha(sum(1<<i for i in B).to_bytes((n+7)//8,'little'))
        need(node==k and node in tab,"TIGHT_NODE_BINDING")
        stats['proofNodeVisits']+=1;seen.add(node);entry=tab[node];lower=entry['lower']
        need(lower is not None,"TIGHT_IMPOSSIBLE_NODE")
        if set(t)=={'act'}:
            need(lower==0,"POSITIVE_LOWER_LEAF");stats['zeroFrontierLeaves']+=1;return
        f=t['read'];c=old['cost'][f];stats['alternativeChecks']+=1
        need(lower>0 and c<=b and f in entry['alternatives'],"TIGHT_UNLISTED_ALTERNATIVE")
        e=entry['alternatives'][f];need(set(e)=={'all'},"TIGHT_IMPOSSIBLE_ALTERNATIVE")
        groups={}
        for i in B:groups.setdefault(adaptive.atom(rows[i]['obs'][f]),[]).append(i)
        need(len(groups)>1 and groups.keys()==e['all'].keys()==t['if'].keys(),"TIGHT_BRANCH_COVERAGE")
        vals=[tab[j]['lower'] for j in e['all'].values()]
        need(None not in vals and c*sum(rows[i]['mass'] for i in B)+sum(vals)==lower,"NONZERO_SLACK")
        for v,BB in groups.items():
            stats['childReferences']+=1;walk(BB,b-c,e['all'][v],t['if'][v])
    walk(list(range(n)),cert['worst'],cert['lower_at_worst'],tree)
    return {**stats,'uniqueProofNodes':len(seen)}


def verify(old,cert,new,tree,accepted,projection):
    adaptive,_=native()
    need(type(accepted) is _Accepted and accepted.game==adaptive.validate(old) and
         accepted.proof==adaptive.digest(cert),"UNCHECKED_OR_CHANGED_OLD_PROOF")
    count=bind(old,new,projection)
    upper=audit(new,tree)
    need((upper['worst'],upper['total'])==(cert['worst'],cert['mass_total_cost']),"NOT_EQUAL_OLD_OPTIMUM")
    return {'status':'CERTIFIED_SAME_OPTIMUM_ON_ARCHIVE','oldBinding':accepted.game,'oldProofRef':accepted.proof,
            'newBinding':adaptive.validate(new),'projectionRows':count,'freshLowerNodes':0,
            'oldLowerNodes':accepted.nodes,'candidate':upper,'candidateRef':adaptive.digest(tree),
            'tightPath':tight(old,cert,tree), 'liveRuntime':'UNKNOWN'}
