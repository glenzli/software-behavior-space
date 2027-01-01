"""Two fixed previously checked archive adapters for mathematical preimages.
Exact byte pins reuse source evidence; this is not another source qualifier,
arbitrary caller-provided adapter, or a native language-wire bridge.
"""
from pathlib import Path
import json,hashlib,re
from .core import Set,EMPTY,ALL,finite,minus,union,meet
ROOT=Path(__file__).resolve().parents[2]
if not __debug__:
    raise ValueError('SYMBOLIC_PREIMAGE_OPTIMIZED_RUNTIME')
PINS={
 'experiments/erased-string/receipts/proof.json':'8cf90342771ba9f7bfcb33d8a94c7f602fbee475fe9ee9499416f218b3528fa4',
 'experiments/safe-int/receipts/proof.json':'cbee175a9a3b36e47db94902a8e653031d0146abfd644980c2b83fac7c8ba309',
 'experiments/python-qualification/receipts/proof.json':'76c36fbf1bb2d8a6be2264dcb8cc71a9dc0daa56dc8cc9eee37112fab1252efc',
 'experiments/typescript-qualification/receipts/proof.json':'e7a018673ec2d13f1cfa445a77ad3aa70606ab8cd07a12ee05a42fd16b9d0124',
 'experiments/symbolic-roster/receipts/proof.json':'a325ae1b2d8df60e2f1aa312c1ecabde1bf15edf01cdf308f9244c54d0a9a959',
 'src/feedback/monitor.py':'ac763722f4f174e20f053c9e573d0e6dbc7b97c082aef0e62c1df82bfabc1ff4',
}
def pinned(path):
    assert path in PINS,'SYMBOLIC_PREIMAGE_UNKNOWN_PIN'
    f=ROOT/path;assert f.is_file() and f.stat().st_size<=2_097_152,'SYMBOLIC_PREIMAGE_PIN_LIMIT'
    with f.open('rb') as stream:b=stream.read(2_097_153)
    assert 0<len(b)<=2_097_152 and hashlib.sha256(b).hexdigest()==PINS[path],('PIN_DRIFT',path)
    return b
def load(path):return json.loads(pinned(path))
TS='EXACT_PRIMITIVE_STRING_CODE_UNITS';PY='EXACT_BUILTIN_PYTHON_INT_SAFE_DECIMAL';TEXT='PROTOCOL_OR_PYTHON_EXACT_TEXT_ASCII';BOOL='BOOL'
MAX=2**53-1;MIN=-MAX;N=MAX-MIN+1
# Only mathematical typed literals; no raw source string or JSON-number bridge.
def wire(x):
    k,v=x
    return {'sort':k,('units' if k==TS else 'decimal' if k==PY else 'value'):list(v) if k==TS else str(v) if k==PY else v}
def codeunits(s):
    # This is used ONLY to project old archived all-ASCII source values into TS
    # domain, not arbitrary native JSON/surrogate text.
    assert type(s) is str and s.isascii();return (TS,tuple(map(ord,s)))
def ascii_text(s):assert type(s) is str and s.isascii();return (TEXT,s)
def pyint(x):assert type(x) is int and MIN<=x<=MAX;return (PY,x)
def canonical_decimal(s):
    if type(s) is not str or len(s)>17 or re.fullmatch(r'0|-?[1-9][0-9]*',s,flags=re.ASCII) is None:return None
    x=int(s);return x if MIN<=x<=MAX and str(x)==s else None

class Provider:
    def __init__(self,language,newpath,oldpath,case,scope,sort):
        self.language=language;self.sort=sort;self.case=case
        self.new=load(newpath);old=load(oldpath);sym=load('experiments/symbolic-roster/receipts/proof.json')
        self.old=next(a['relation'] for a in old['relations'] if a['id']==case)
        self.sym=next(a for a in sym['relations'] if a['id']==case)
        I=self.new['identity'];op=self.new['originalProjection'];assert I['scopeRef']==scope and I['scopeRef']!=self.old['scopeRef']
        assert I['sourceRef']==self.old['sourceRef']==op['oldSourceRef'] and op['oldScopeRef']==self.old['scopeRef']
        assert op['oldReceiptSeal']==old['seal'] and op['newActualRows']==0 and self.new['newActualSourceRows']==0
        assert self.new['liveRuntime']=='UNKNOWN' and self.new['mayPromoteLive'] is False
        assert self.new['relation']['identity']==I and self.new['relation']['actualRuntime']=='UNKNOWN'
        assert self.new['relation']['physicalObservations']==0 and self.new['relation']['composition']=='NOT_QUALIFIED' and self.new['relation']['mayPromoteLive'] is False
        assert self.new['scope']['clockKind']==self.old['scope']['clockKind']=='SERIAL_FUNCTION_CALL_COMPLETION'
        assert self.sym['semanticRosterClosed'] and self.sym['openPoints']==[]
        self.param=self.old['request']['caller']['parameter']
        self.oldpoints=self.old['rows'];by={x['oldPointRef']:x for x in op['rows']}
        sy={x['pointRef']:x for c in self.sym['cells'] for x in c['points']}
        assert set(by)==set(sy)=={x['pointRef'] for x in self.oldpoints}
        self.cells=[];P=self.new['partition'];lits=[]
        for c in P['cells']:
            g=c['guard']
            if g['kind'] in ('EXACT_CODE_UNIT_SINGLETON','EXACT_TYPED_INT_SINGLETON'):
                x=self.literal(g['literal']);assert self.in_domain(x);lits.append(x);S=finite(x)
            else:
                assert g['kind'] in ('EXACT_DOMAIN_COMPLEMENT','EXACT_TYPED_INTERVAL_COMPLEMENT') and [self.literal(x) for x in g['excluded']]==lits
                S=Set(True,frozenset(lits))
            assert self.count(S)==c['cardinality'] and S.has(self.literal(c['nonemptyWitness']))
            self.cells.append((c,S))
            assert c['clockConsumption']==1 and c['exit']['completedBoundary'] is True
        assert len(lits)==len(set(lits));self.keys=tuple(lits)
        assert self.equal(self.cells[-1][1],Set(True,frozenset(lits)))
        assert len(self.cells)==len(lits)+1
        for row in self.oldpoints:
            q=by[row['pointRef']];z=sy[row['pointRef']];assert q['projectionMatches'] is True and q['historicalTransfer']=='NONE_NEW_SCOPE_DISTINCT'
            assert q['oldRelationRef']==z['relationRef']==row['relationRef'] and q['oldJournalRef']==z['journalRef']
            assert row['status']=='QUALIFIED_CONDITIONAL_EXACT' and self.old_value(row['params'][self.param])==self.literal(q['input'])
            cell=[c for c,C in self.cells if C.has(self.literal(q['input']))];assert len(cell)==1 and cell[0]['id']==q['cell']
            # Independently materialize permitted exit fields then compare to old values.
            self.check_old_outcome(cell[0],row,self.literal(q['input']))
    def literal(self,o):
        assert type(o) is dict and type(o.get('sort')) is str,'TYPED_LITERAL'
        k=o['sort']
        if k==self.sort==TS:
            assert set(o)=={'sort','units'} and type(o['units']) is list and len(o['units'])<=1024 and all(type(v) is int and 0<=v<=65535 for v in o['units']),'CODE_UNITS'
            return (TS,tuple(o['units']))
        if k==self.sort==PY:
            assert set(o)=={'sort','decimal'};v=canonical_decimal(o['decimal']);assert v is not None,'CANONICAL_SAFE_INT';return (PY,v)
        if k==BOOL:
            assert set(o)=={'sort','value'} and type(o['value']) is bool;return (BOOL,o['value'])
        if k==TEXT:
            assert set(o)=={'sort','value'} and type(o['value']) is str and len(o['value'])<=4096 and o['value'].isascii(),'TEXT_SCOPE';return (TEXT,o['value'])
        raise AssertionError('UNQUALIFIED_LITERAL_SORT')
    def old_value(self,x):return codeunits(x) if self.sort==TS else pyint(x)
    def in_domain(self,x):
        if type(x) is not tuple or len(x)!=2 or x[0]!=self.sort:return False
        v=x[1]
        return type(v) is tuple and all(type(u) is int and 0<=u<=65535 for u in v) if self.sort==TS else type(v) is int and MIN<=v<=MAX
    def count(self,S):
        assert all(self.in_domain(x) for x in S.support)
        if not S.tail:return str(len(S.support))
        return 'COUNTABLY_INFINITE_ABSTRACT' if self.sort==TS else str(N-len(S.support))
    def empty(self,S):return self.count(S)=='0'
    def equal(self,A,B):return self.empty(union(minus(A,B),minus(B,A)))
    def witness(self,S):
        if self.empty(S):return None
        if not S.tail:return min(S.support,key=lambda x:x[1])
        if self.sort==TS:return (TS,(0,)*(1+max([0]+[len(x[1]) for x in S.support])))
        v=MIN
        while (PY,v) in S.support:v+=1
        assert v<=MAX;return (PY,v)
    def read(self,c,path):
        if path==('params',self.param):return ('SYMBOLIC',('ARG',self.sort))
        # Exact complete exit observation only, never imply after/other read.
        if path[0]!='outcome' or path[1:] not in [('kind',),('type',),('value',),('exception','type'),('exception','message')]:
            return ('MISSING','OBSERVATION_AUTHORITY_GAP')
        o=c.get('outcome',c.get('outcomeTemplate'))
        for field in path[1:]:
            if not isinstance(o,dict) or field not in o:return ('MISSING','KNOWN_ABSENT_FIELD')
            o=o[field]
        if type(o) is bool:return ('CONST',(BOOL,o))
        if type(o) is str:return ('CONST',ascii_text(o))
        if type(o) is dict and o.get('term')=='STANDARD_DECIMAL_MESSAGE':
            assert self.sort==PY and o['argumentSort']==PY and o['prefix'].isascii();return ('SYMBOLIC',('MSG',o['prefix']))
        if type(o) is dict:return ('CONST',self.literal(o))
        raise AssertionError('UNQUALIFIED_EXIT_FIELD')
    def check_old_outcome(self,c,row,x):
        for path in [('kind',),('type',),('value',),('exception','type'),('exception','message')]:
            o=row['outcome'];t=self.read(c,('outcome',*path));missing=False
            for f in path:
                if not isinstance(o,dict) or f not in o:missing=True;break
                o=o[f]
            if missing:assert t==('MISSING','KNOWN_ABSENT_FIELD')
            else:
                if t[0]=='SYMBOLIC':
                    assert t[1][0]=='MSG' and t[1][1]+str(x[1])==o
                else:assert t[0]=='CONST' and self.legacy_scalar(t[1])==o and type(self.legacy_scalar(t[1])) is type(o)
    def scalar_equality(self,a,b):
        ka,va=a;kb,vb=b
        if ka=='SYMBOLIC':ka,va=va
        if kb=='SYMBOLIC':kb,vb=vb
        sa=va[0] if ka=='CONST' else self.sort if ka=='ARG' else TEXT if ka=='MSG' else None
        sb=vb[0] if kb=='CONST' else self.sort if kb=='ARG' else TEXT if kb=='MSG' else None
        assert sa and sb
        if sa!=sb:
            # Same raw JSON string family (TS primitive vs protocol exact ASCII
            # text) deliberately has NO comparator in this fragment.
            if {sa,sb}=={TS,TEXT}:return None
            # Known disjoint raw JSON scalar families bool/int/text.
            return EMPTY
        if ka==kb=='CONST':return ALL if va==vb else EMPTY
        if ka==kb=='ARG':return ALL
        if ka==kb=='MSG':return ALL if va==vb else EMPTY
        if ka=='CONST':return self.scalar_equality(b,a)
        if ka=='ARG' and kb=='CONST':return finite(vb) if self.in_domain(vb) else EMPTY
        if ka=='MSG' and kb=='CONST':
            txt=vb[1];x=canonical_decimal(txt[len(va):]) if txt.startswith(va) else None
            return finite((PY,x)) if x is not None else EMPTY
        return None
    def legacy_scalar(self,v):
        # Narrow projection for comparisons on pinned old rows: never use this
        # to claim a runtime wire bridge for widened code-unit/decimal scopes.
        k,x=v
        if k==TS:
            assert all(0<=u<128 for u in x),'UNQUALIFIED_LEGACY_SURROGATE_BRIDGE';return ''.join(map(chr,x))
        if k in (PY,TEXT,BOOL):return x
        raise AssertionError('UNQUALIFIED_LEGACY_LITERAL')
    def legacy(self,expr):
        # This projection is only for the independently archived finite caller
        # points. Refuse any comparison not qualified in both typed/raw-scalar
        # fragments; it is not a generic monitor wire conversion.
        from .core import validate,term,defined,equality
        validate(expr,self)
        def audit(e):
            op,*a=e
            if op in ('and','not'):
                for x in a:audit(x)
            elif op in ('eq','ne','contains'):
                for c,_ in self.cells:
                    l,r=term(a[0],self,c),term(a[1],self,c)
                    if not defined(l) or not defined(r):continue
                    if op=='contains':
                        if l[0]=='ARRAY':assert all(equality(x,r,self) is not None for x in l[1]),'UNQUALIFIED_LEGACY_COMPARATOR'
                    else:assert equality(l,r,self) is not None,'UNQUALIFIED_LEGACY_COMPARATOR'
        audit(expr)
        def lower(e):
            op,*a=e
            if op=='lit':return [op,self.legacy_scalar(self.literal(a[0]))]
            if op=='read':return e
            return [op,*map(lower,a)]
        return lower(expr)

def providers():
    return [Provider('Python','experiments/safe-int/receipts/proof.json','experiments/python-qualification/receipts/proof.json','shadow-orientation','30d009e6df2aa8e786083421d3a27c5c8c2f7f79f05ab281337e2df06e082327',PY),
            Provider('TypeScript','experiments/erased-string/receipts/proof.json','experiments/typescript-qualification/receipts/proof.json','paint-selection','7f74d5ab12ada62d8d314fbd4d592b95a4ff9ef67e22277adc902863674c54ba',TS)]
