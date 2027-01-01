"""Bounded nonnegative transfer arithmetic, with explicit checkable power tables.

The issuer never needs integers larger than the declared cap except one bounded
product. The checker validates base and all zero/nonzero entries of each square.
"""
from dataclasses import dataclass
from ..feedback.runtime import digest,canonical
from ..obligation.machine import need

MAX_WIDTH=96
MAX_H=10**12
MAX_CAP_BITS=128
MAX_CELLS=180000


def limits(cap,H):
    need(type(cap) is int and 1<=cap and cap.bit_length()<=MAX_CAP_BITS
         and type(H) is int and 0<=H<=MAX_H,'TRANSFER_BUDGET')


def encode(A):return [[[j,v] for j,v in sorted(row.items())] for row in A]


def decode(rows,n,cap):
    need(type(rows) is list and len(rows)==n and 1<=n<=MAX_WIDTH,'TRANSFER_MATRIX_WIDTH')
    out=[]
    for row in rows:
        need(type(row) is list and len(row)<=n and all(type(r) is list and len(r)==2 and type(r[0]) is int
             and 0<=r[0]<n and type(r[1]) is int and 1<=r[1]<=cap for r in row),'TRANSFER_MATRIX_ENTRY')
        d=dict(row);need(len(d)==len(row) and row==[[i,v] for i,v in sorted(d.items())],'TRANSFER_MATRIX_ORDER')
        out.append(d)
    return out


def cast(A,cap):return [{j:min(v,cap) for j,v in row.items()} for row in A]


def mul(A,B,cap):
    C=[];terms=0
    for row in A:
        out={}
        for k,a in row.items():
            for j,b in B[k].items():
                out[j]=min(cap,out.get(j,0)+a*b);terms+=1
        C.append(out)
    return C,terms


def dot(row,B,j,cap):
    acc=0
    for k,a in row.items():acc=min(cap,acc+a*B[k].get(j,0))
    return acc


def vecmul(v,A,cap):
    out={};terms=0
    for i,x in v.items():
        for j,a in A[i].items():
            out[j]=min(cap,out.get(j,0)+x*a);terms+=1
    return out,terms


def build(base,scope,cap,H):
    limits(cap,H);n=len(base);need(1<=n<=MAX_WIDTH,'TRANSFER_MATRIX_WIDTH')
    A=cast(base,cap);nodes=[encode(A)];terms=0;cells=sum(map(len,A))
    for _ in range(max(1,H.bit_length())-1):
        A,t=mul(A,A,cap);terms+=t;cells+=sum(map(len,A));need(cells<=MAX_CELLS,'TRANSFER_DAG_BUDGET')
        nodes.append(encode(A))
    return {'format':'sbs.capped-powers/1','scopeRef':digest(scope),'H':H,'cap':cap,'nodes':nodes,
            'buildTerms':terms}


@dataclass
class Checked:
    """In-process result of verify; not an independently admissible receipt."""
    scope: dict
    cap: int
    H: int
    powers: list
    work: dict


def verify(base,scope,cap,H,proof):
    limits(cap,H);n=len(base)
    need(1<=n<=MAX_WIDTH and type(proof) is dict and set(proof)=={'format','scopeRef','H','cap','nodes','buildTerms'}
         and proof['format']=='sbs.capped-powers/1' and proof['scopeRef']==digest(scope)
         and type(proof['cap']) is int and proof['cap']==cap and type(proof['H']) is int and proof['H']==H,
         'TRANSFER_DAG_BINDING')
    nodes=proof['nodes'];need(type(nodes) is list and len(nodes)==max(1,H.bit_length()),'TRANSFER_DAG_LEVELS')
    levels=[];cells=terms=dots=0
    for encoded in nodes:
        A=decode(encoded,n,cap);cells+=sum(map(len,A));need(cells<=MAX_CELLS,'TRANSFER_DAG_BUDGET')
        if not levels:need(A==cast(base,cap),'TRANSFER_BASE_MISMATCH')
        else:
            old=levels[-1]
            for i,row in enumerate(old):
                support={j for k in row for j in old[k]}
                terms+=sum(len(old[k]) for k in row)
                need(set(A[i])==support,'TRANSFER_SQUARE_SUPPORT')
                for j in support:
                    need(A[i][j]==dot(row,old,j,cap),'TRANSFER_SQUARE_VALUE');dots+=1
        levels.append(A)
    need(type(proof['buildTerms']) is int and proof['buildTerms']==terms,'TRANSFER_TERM_COUNT')
    return Checked(scope,cap,H,levels,{'matrixSquares':len(levels)-1,'matrixNonzeroTerms':terms,
                   'squareVerifierDots':dots,'storedCells':cells})


def endpoint(verified,scope,initial,H,cap):
    limits(cap,H)
    need(isinstance(verified,Checked) and canonical(verified.scope)==canonical(scope) and cap<=verified.cap
         and H<=verified.H and canonical(sorted(initial.items()))==canonical(scope.get('initial')),'TRANSFER_REUSE_SCOPE')
    need(all(type(i) is int and 0<=i<len(verified.powers[0]) and type(x) is int and x>0 for i,x in initial.items()),'TRANSFER_INITIAL')
    v={i:min(cap,x) for i,x in initial.items() if x};terms=steps=0
    for j,A in enumerate(verified.powers):
        if H&(1<<j):
            # Downward saturation commutes with all products; no need to
            # recalculate powers. The vector operation itself saturates.
            v,t=vecmul(v,A,cap);terms+=t;steps+=1
    return v,{'vectorSteps':steps,'vectorNonzeroTerms':terms,'newMatrixSquares':0}


def dirty(A,B,A2,B2):
    affected=set()
    for i,row in enumerate(A):
        for k in row.keys()|A2[i].keys():
            if row.get(k,0)!=A2[i].get(k,0):
                affected.update((i,j) for j in B[k].keys()|B2[k].keys())
    for k,row in enumerate(B):
        for j in row.keys()|B2[k].keys():
            if row.get(j,0)!=B2[k].get(j,0):
                affected.update((i,j) for i in range(len(A)) if A[i].get(k,0) or A2[i].get(k,0))
    return affected


def _dirty_square(old,A2,C,cap):
    scope=dirty(old,old,A2,A2);out=[dict(row) for row in C];change=[]
    for i,j in sorted(scope):
        x=dot(A2[i],A2,j,cap)
        if x!=C[i].get(j,0):
            if x:out[i][j]=x
            else:out[i].pop(j,None)
            change.append([i,j,x])
    return out,{'dirtyCells':len(scope),'changed':change}


def repair(verified,old_scope,new_base,new_scope):
    need(isinstance(verified,Checked) and canonical(verified.scope)==canonical(old_scope)
         and len(new_base)==len(verified.powers[0]),'TRANSFER_PATCH_BINDING')
    A2=cast(new_base,verified.cap);patches=[]
    for j,old in enumerate(verified.powers[:-1]):
        A2,row=_dirty_square(old,A2,verified.powers[j+1],verified.cap);patches.append(row)
    return {'format':'sbs.capped-power-patch/1','oldScopeRef':digest(old_scope),'newScopeRef':digest(new_scope),
            'cap':verified.cap,'H':verified.H,'levels':patches}


def verify_repair(verified,old_scope,new_base,new_scope,proof):
    """Old layers already checked. Recompute exactly dirty dots and reuse rest."""
    need(isinstance(verified,Checked) and canonical(verified.scope)==canonical(old_scope)
         and len(new_base)==len(verified.powers[0]),'TRANSFER_PATCH_BINDING')
    need(type(proof) is dict and set(proof)=={'format','oldScopeRef','newScopeRef','cap','H','levels'}
         and proof['format']=='sbs.capped-power-patch/1' and proof['oldScopeRef']==digest(old_scope)
         and proof['newScopeRef']==digest(new_scope) and type(proof['cap']) is int and proof['cap']==verified.cap
         and type(proof['H']) is int and proof['H']==verified.H,'TRANSFER_PATCH_BINDING')
    rows=proof['levels'];need(type(rows) is list and len(rows)==len(verified.powers)-1,'TRANSFER_PATCH_LENGTH')
    A2=cast(new_base,verified.cap);levels=[A2];cells=sum(map(len,A2));dirty_count=changed_count=0
    for j,row in enumerate(rows):
        # This checks coverage from both old AND new support, not a submitted
        # list of dirty cells. Unchanged zeros are included in the theorem.
        A2,want=_dirty_square(verified.powers[j],A2,verified.powers[j+1],verified.cap)
        need(canonical(row)==canonical(want),'TRANSFER_PATCH_DIRTY_MISMATCH')
        cells+=sum(map(len,A2));need(cells<=MAX_CELLS,'TRANSFER_DAG_BUDGET')
        levels.append(A2);dirty_count+=want['dirtyCells'];changed_count+=len(want['changed'])
    return Checked(new_scope,verified.cap,verified.H,levels,{'dirtyVerifierDots':dirty_count,
                   'changedCells':changed_count,'storedCells':cells,'reusedNonDirtyCells':len(rows)*len(new_base)**2-dirty_count})
