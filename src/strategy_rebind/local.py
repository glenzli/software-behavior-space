"""Revalidate a changed upper branch using a previously checked lower proof.

Same deterministic observation relation and catalogue, tighter row-wise
allowed sets. No lower-bound search; only the old worst-cost lower bound
transfers automatically. Retained upper subtrees have exact source rows.
"""
from collections import Counter
from dataclasses import dataclass
from ..obligation.machine import need
from ..readout_reuse import admission,reuse


@dataclass(frozen=True)
class _Checked:
    lower: object
    tree_ref: str
    index: dict
    work: dict


def _support(adaptive,game,indices):
    return adaptive.digest([game['rows'][i] for i in indices])


def _stats_summary(count,parts):
    return {'worst':max(x['worst'] for x in parts),'total':sum(x['total'] for x in parts),
            'nodes':1+sum(x['nodes'] for x in parts),'leafRows':sum(x['leafRows'] for x in parts),
            'rowTraversals':count+sum(x['rowTraversals'] for x in parts),
            'readFields':sorted(set().union(*(set(x['readFields']) for x in parts)))}


def _full(game,tree,indices,path,paid,stats,index,adaptive):
    need(type(tree) is dict and len(path)<=len(game['cost']),'STRATEGY_TREE_SHAPE')
    stats['nodes']+=1;rows=game['rows'];node_ref=adaptive.digest(tree)
    base={'supportRef':_support(adaptive,game,indices),'treeRef':node_ref,'indices':list(indices),'paid':paid}
    if set(tree)=={'act'}:
        need(tree['act'] in game['actions'] and all(tree['act'] in rows[i]['allowed'] for i in indices),'STRATEGY_UNQUALIFIED_LEAF')
        stats['leafRows']+=len(indices)
        result={'worst':paid,'total':paid*sum(rows[i]['mass'] for i in indices),
                'nodes':1,'leafRows':len(indices),'rowTraversals':0,'readFields':[]}
        record={**base,'result':result,'action':tree['act']}
    else:
        need(set(tree)=={'read','if'} and tree['read'] in game['cost'] and type(tree['if']) is dict,'STRATEGY_TREE_SHAPE')
        f=tree['read'];groups={}
        for i in indices:groups.setdefault(adaptive.atom(rows[i]['obs'][f]),[]).append(i)
        need(len(groups)>1 and set(groups)==set(tree['if']),'STRATEGY_BRANCH_COVERAGE')
        stats['rowTraversals']+=len(indices)
        res=[_full(game,tree['if'][o],B,path+((f,o),),paid+game['cost'][f],stats,index,adaptive) for o,B in groups.items()]
        result=_stats_summary(len(indices),res);result['readFields']=sorted(set(result['readFields'])|{f})
        record={**base,'result':result,'read':f,'groups':groups}
    if index is not None:index[path]=record
    return result


def accept(old,proof):
    adaptive,_=admission.native();lower=reuse.accept(old,proof);index={};stats=Counter()
    top=_full(old,proof['policy'],list(range(len(old['rows']))),(),0,stats,index,adaptive)
    need((top['worst'],top['total'])==(proof['worst'],proof['mass_total_cost']),'STRATEGY_PRIOR_UPPER')
    return _Checked(lower,adaptive.digest(proof['policy']),index,dict(stats))


def bind(old,new):
    adaptive,_=admission.native();adaptive.validate(old);adaptive.validate(new)
    need(old['qualification']==new['qualification']=='complete-stable-cut','STRATEGY_MUTABLE_OR_OPEN')
    need(adaptive.canon({k:v for k,v in old['binding'].items() if k!='query'})==
         adaptive.canon({k:v for k,v in new['binding'].items() if k!='query'}),'STRATEGY_SCOPE_DRIFT')
    need(old['actions']==new['actions'] and old['cost']==new['cost'],'STRATEGY_MENU_OR_PRICE_DRIFT')
    need(len(old['rows'])==len(new['rows']),'STRATEGY_DOMAIN_DRIFT')
    changed=[]
    for x,y in zip(old['rows'],new['rows']):
        need(adaptive.canon({k:v for k,v in x.items() if k!='allowed'})==
             adaptive.canon({k:v for k,v in y.items() if k!='allowed'}),'STRATEGY_ROW_DRIFT')
        need(set(y['allowed'])<=set(x['allowed']),'STRATEGY_NOT_STRENGTHENING')
        if x['allowed']!=y['allowed']:changed.append(y['id'])
    return changed


def _path(path):return [list(x) for x in path]


def fresh_upper(game,tree):
    adaptive,_=admission.native();adaptive.validate(game);stats=Counter()
    return {'result':_full(game,tree,list(range(len(game['rows']))),(),0,stats,None,adaptive),'work':dict(stats)}


def verify(old,proof,new,tree,checked):
    adaptive,_=admission.native()
    need(type(checked) is _Checked and checked.lower.game==adaptive.validate(old)
         and checked.lower.proof==adaptive.digest(proof) and checked.tree_ref==adaptive.digest(proof['policy']),
         'STRATEGY_UNCHECKED_OR_CHANGED_PRIOR')
    changed=bind(old,new);stats=Counter();retained=[];repaired=[];splits=[]
    def walk(indices,path,paid,t):
        prior=checked.index.get(path)
        ident=_support(adaptive,new,indices)
        if prior and prior['indices']==indices and prior['paid']==paid:
            if prior['supportRef']==ident and prior['treeRef']==adaptive.digest(t):
                stats['retainedChecks']+=1
                retained.append({'path':_path(path),'supportRef':ident,'treeRef':prior['treeRef'],
                                 'nodes':prior['result']['nodes'],'readFields':prior['result']['readFields']})
                return prior['result']
            if type(t) is dict and set(t)=={'read','if'} and t['read']==prior.get('read'):
                # bind() proved identical rows/typed observations/menu. The
                # old checked split partitions exactly this same row set.
                f=t['read'];groups=prior['groups']
                need(type(t['if']) is dict and groups.keys()==t['if'].keys(),'STRATEGY_BRANCH_COVERAGE')
                stats['retainedSplitChecks']+=1;splits.append(_path(path))
                children=[walk(B,path+((f,o),),paid+new['cost'][f],t['if'][o]) for o,B in groups.items()]
                result=_stats_summary(len(indices),children);result['readFields']=sorted(set(result['readFields'])|{f});return result
        # An affected subtree is checked afresh, not accepted from its old
        # lower value or the fact the old policy previously had a leaf here.
        fresh_stats=Counter();upper=_full(new,t,indices,path,paid,fresh_stats,None,adaptive)
        stats.update({'fresh'+k[0].upper()+k[1:]:v for k,v in fresh_stats.items()})
        repaired.append({'path':_path(path),'rows':[new['rows'][i]['id'] for i in indices],
                         'oldTreeRef':None if prior is None else prior['treeRef'],'newTreeRef':adaptive.digest(t),
                         'oldHeadroom':proof['worst']-paid,'newHeadroomUsed':upper['worst']-paid,
                         'oldReadFields':[] if prior is None else prior['result']['readFields'],
                         'newReadFields':upper['readFields']})
        return upper
    total=walk(list(range(len(new['rows']))),(),0,tree)
    need(total['leafRows']==len(new['rows']) and total['worst']==proof['worst'],'STRATEGY_WORST_NOT_CERTIFIED')
    need(total['total']>=proof['mass_total_cost'],'STRATEGY_PRIOR_TOTAL_CONTRADICTION')
    return {'status':'CERTIFIED_MINIMUM_WORST_ON_DECLARED_FIXTURE','oldBinding':checked.lower.game,
            'oldProofRef':checked.lower.proof,'newBinding':adaptive.validate(new),'changedRows':changed,
            'oldLowerNodes':checked.lower.nodes,'newLowerNodes':0,'oldIndexWork':checked.work,
            'newWork':dict(stats),'retained':retained,'retainedSplits':splits,'repaired':repaired,
            'oldReadFields':checked.index[()]['result']['readFields'],'newReadFields':total['readFields'],
            'upper':total,'oldWorstLower':proof['worst'],'oldTotalLower':proof['mass_total_cost'],
            'newTotalInterval':[proof['mass_total_cost'],total['total']],
            'sameLexOptimum':total['total']==proof['mass_total_cost'],'liveRuntime':'UNKNOWN'}
