"""Exact distinct-word support and separate model-path multiplicity.

A retained deterministic graph permits absent continuations (empty support).
An attempted nondeterministic graph makes absent branches sticky BLOCKED and
represents explicit unqualified outcomes by an absorbing UNKNOWN state.
"""
from collections import Counter
from ..feedback.runtime import canonical,digest
from ..obligation.machine import need

MAX_CELLS=16384
MAX_STATES=64
MAX_TYPES=16


def prepare(g):
    need(type(g) is dict and set(g)=={'mode','actions','states','initial','rows','terminal','types','blocked','unknown'},'HIST_GRAPH_SCHEMA')
    actions,states,types,initial,rows,terminal=(g[k] for k in ('actions','states','types','initial','rows','terminal'))
    for domain,cap in ((actions,16),(states,MAX_STATES),(types,MAX_TYPES)):
        need(type(domain) is list and 0<len(domain)<=cap and all(type(x) is str and x for x in domain)
             and len(set(domain))==len(domain),'HIST_GRAPH_DOMAIN')
    need(type(initial) is list and initial==sorted(set(initial)) and initial and set(initial)<=set(states)
         and type(rows) is dict and rows.keys()==set(states) and type(terminal) is dict and terminal.keys()==set(states)
         and all(type(x) is int and 0<=x<len(types) for x in terminal.values()),'HIST_GRAPH_BINDING')
    mode=g['mode'];need(mode in ('RETAINED_DETERMINISTIC','ATTEMPTED_STICKY'),'HIST_GRAPH_MODE')
    if mode=='RETAINED_DETERMINISTIC':
        need(len(initial)==1 and g['blocked'] is None and g['unknown'] is None,'HIST_RETAINED_SCOPE')
    else:
        need(g['blocked'] in states and (g['unknown'] is None or g['unknown'] in states and g['unknown']!=g['blocked']),
             'HIST_ATTEMPTED_MARKS')
        special=[g['blocked']]+([g['unknown']] if g['unknown'] is not None else [])
        need(len({terminal[s] for s in special})==len(special) and
             all(terminal[x]!=terminal[s] for s in special for x in states if x!=s),'HIST_SPECIAL_TERMINAL_ALIAS')
        need(all(rows[s]=={a:[s] for a in actions} for s in special),'HIST_NONSTICKY_MARK')
    ids={s:i for i,s in enumerate(states)};edges={};incoming={s:[] for s in states}
    for s,row in rows.items():
        need(type(row) is dict and row.keys()==set(actions),'HIST_ACTION_COVERAGE')
        edges[s]={}
        for a,out in row.items():
            need(type(out) is list and all(type(t) is str and t in ids for t in out)
                 and len(set(out))==len(out),'HIST_BRANCH_SET')
            if mode=='RETAINED_DETERMINISTIC':need(len(out)<=1,'HIST_NONDETERMINISTIC_DROP_REFUSED')
            targets=out or ([g['blocked']] if mode=='ATTEMPTED_STICKY' else [])
            edges[s][a]=sum(1<<ids[t] for t in targets)
            for t in targets:incoming[t].append(s)
    return ids,edges,incoming


def _members(mask,states):return [s for i,s in enumerate(states) if mask&(1<<i)]
def _pair(data):return [[k,v] for k,v in sorted(data.items()) if v]


def _advance(mask,a,states,edges):
    nxt=0
    for s in _members(mask,states):nxt|=edges[s][a]
    return nxt


def _finish(g,words,paths):
    states=g['states'];types=g['terminal'];h=Counter();p=Counter()
    for mask,mass in words.items():
        support=0
        for s in _members(mask,states):support|=1<<types[s]
        h[support]+=mass
    for s,mass in paths.items():p[types[s]]+=mass
    return _pair(h),_pair(p)


def run(g,H):
    ids,edges,incoming=prepare(g)
    need(type(H) is int and 0<=H<=100,'HIST_HORIZON')
    states,actions=g['states'],g['actions']
    words={sum(1<<ids[s] for s in g['initial']):1};paths={s:1 for s in g['initial']}
    wl=[_pair(words)];pl=[_pair(paths)];cells=len(words);expansions=path_terms=0
    for _ in range(H):
        after=Counter()
        for mask,mass in words.items():
            for a in actions:
                target=_advance(mask,a,states,edges)
                if target not in after:need(cells+len(after)<MAX_CELLS,'HIST_SUPPORT_BUDGET')
                after[target]+=mass;expansions+=1
        later={s:sum(paths.get(t,0) for t in incoming[s]) for s in states}
        path_terms+=sum(len(x) for x in incoming.values())
        paths={s:n for s,n in later.items() if n};words=dict(after);cells+=len(words)
        need(cells<=MAX_CELLS,'HIST_SUPPORT_BUDGET')
        wl.append(_pair(words));pl.append(_pair(paths))
    h,p=_finish(g,words,paths);total=len(actions)**H
    need(sum(n for _,n in h)==total,'HIST_WORD_MASS')
    return {'graphRef':digest(g),'H':H,'wordUniverse':total,'wordLayers':wl,'pathLayers':pl,
            'histogram':h,'pathTypes':p,'modelPaths':sum(n for _,n in p),
            'work':{'subsetCells':cells,'wordExtensions':expansions,'pathRecurrenceTerms':path_terms}}


def _unpack(rows,keys,name):
    need(type(rows) is list and all(type(r) is list and len(r)==2 and keys(r[0]) and type(r[1]) is int and r[1]>0 for r in rows),name)
    d=dict((k,v) for k,v in rows)
    need(len(d)==len(rows) and rows==_pair(d),name)
    return d


def verify(g,H,proof):
    """Check stored distributions by local recurrence and terminal projection.

    A distinct word contributes one mass unit to its subset, not one per
    reached state or monitor type. Path recurrence is independent.
    """
    ids,edges,incoming=prepare(g);states,actions=g['states'],g['actions'];full=(1<<len(states))-1
    keys={'graphRef','H','wordUniverse','wordLayers','pathLayers','histogram','pathTypes','modelPaths','work'}
    need(type(H) is int and 0<=H<=100 and type(proof) is dict and set(proof)==keys and proof['graphRef']==digest(g)
         and type(proof['H']) is int and proof['H']==H and type(proof['wordUniverse']) is int and proof['wordUniverse']==len(actions)**H,'HIST_PROOF_BINDING')
    wl,pl=proof['wordLayers'],proof['pathLayers'];need(type(wl) is list and type(pl) is list and len(wl)==len(pl)==H+1,'HIST_LAYER_COUNT')
    cells=expansions=path_terms=0;prevw=prevp=None
    for i in range(H+1):
        need(type(wl[i]) is list and type(pl[i]) is list,'HIST_LAYER_FORMAT')
        cells+=len(wl[i]);need(cells<=MAX_CELLS,'HIST_SUPPORT_BUDGET')
        w=_unpack(wl[i],lambda k:type(k) is int and 0<=k<=full,'HIST_WORD_LAYER')
        p=_unpack(pl[i],lambda k:type(k) is str and k in ids,'HIST_PATH_LAYER')
        need(sum(w.values())==len(actions)**i,'HIST_LAYER_WORD_MASS')
        if i==0:
            need(w=={sum(1<<ids[s] for s in g['initial']):1} and p=={s:1 for s in g['initial']},'HIST_INITIAL')
        else:
            sums=Counter()
            for mask,mass in prevw.items():
                for a in actions:
                    # Reconstruct exact union from the admitted labelled
                    # relation. Multiple reached branches do not add mass.
                    target=0
                    for s in _members(mask,states):target|=edges[s][a]
                    need(target in w,'HIST_MISSING_SUBSET');sums[target]+=mass;expansions+=1
            need(dict(sums)==w,'HIST_FALSE_WORD_RECURRENCE')
            for s in states:
                need(p.get(s,0)==sum(prevp.get(t,0) for t in incoming[s]),'HIST_FALSE_PATH_RECURRENCE')
                path_terms+=len(incoming[s])
        prevw,prevp=w,p
    h,p=_finish(g,prevw,prevp)
    need(canonical(proof['histogram'])==canonical(h) and canonical(proof['pathTypes'])==canonical(p)
         and type(proof['modelPaths']) is int and proof['modelPaths']==sum(n for _,n in p),'HIST_TERMINAL_PROJECTION')
    need(canonical(proof['work'])==canonical({'subsetCells':cells,'wordExtensions':expansions,'pathRecurrenceTerms':path_terms}),'HIST_WORK_COUNTS')
    return True


def queries(hist,n,good,unknown=0):
    need(type(n) is int and 0<n<=MAX_TYPES,'HIST_TYPE_LIMIT');full=(1<<n)-1
    need(type(good) is int and type(unknown) is int and 0<=good<=full and 0<=unknown<=full and not good&unknown,'HIST_PREDICATE_MASK')
    h=_unpack(hist,lambda k:type(k) is int and 0<=k<=full,'HIST_SUPPORT_TABLE')
    possible=good|unknown
    return {'existential':[sum(v for k,v in h.items() if k&good),sum(v for k,v in h.items() if k&possible)],
            'allNonempty':[sum(v for k,v in h.items() if k and k&good==k),sum(v for k,v in h.items() if k and k&possible==k)]}


def recover(exist,n,total):
    """Recover exact support histogram from a complete existential table."""
    need(type(n) is int and 0<n<=MAX_TYPES and type(total) is int and total>=0,'HIST_TYPE_LIMIT')
    size=1<<n;full=size-1
    need(type(exist) is list and len(exist)==size and all(type(v) is int and 0<=v<=total for v in exist),
         'HIST_EXISTENTIAL_TABLE')
    recovered=[total-exist[full^m] for m in range(size)]
    for i in range(n):
        bit=1<<i
        for m in range(size):
            if m&bit:recovered[m]-=recovered[m^bit]
    need(all(x>=0 for x in recovered) and sum(recovered)==total,'HIST_MOBIUS_INVALID')
    return [[k,x] for k,x in enumerate(recovered) if x]


def invert(hist,n):
    """All arbitrary existential predicates via one zeta transform; Möbius inverse.

    Time O(n*2^n), two dense tables at most 65536 integers each; never
    enumerate all words or traverse their support for each predicate.
    """
    need(type(n) is int and 0<n<=MAX_TYPES,'HIST_TYPE_LIMIT');size=1<<n;full=size-1
    h=_unpack(hist,lambda k:type(k) is int and 0<=k<size,'HIST_SUPPORT_TABLE')
    total=sum(h.values());z=[h.get(k,0) for k in range(size)]
    for i in range(n):
        bit=1<<i
        for m in range(size):
            if m&bit:z[m]+=z[m^bit]
    exist=[total-z[full^G] for G in range(size)]
    del z
    # Recover from existential counts alone, not the original z table.
    recovered_sparse=recover(exist,n,total)
    need(recovered_sparse==hist,'HIST_MOBIUS_DIFFERS')
    return {'predicates':size,'existentialTableRef':digest(exist),'recovered':recovered_sparse,'zetaAdditions':n*(size//2),
            'mobiusSubtractions':n*(size//2),'total':total}
