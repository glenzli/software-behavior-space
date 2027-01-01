"""Finite acyclic receipt repair, with exact consumed semantic port selectors.

Rule bodies are reviewed local implications, not executable callbacks supplied
by a receipt. Primitive facts are admitted by caller-specific source checkers.
"""
from dataclasses import dataclass
from ..feedback.runtime import canonical,digest
from ..obligation.machine import need
from . import ports

MAX_NODES=64


@dataclass(frozen=True)
class Rule:
    name:str
    inputs:tuple
    outputs:tuple
    evaluate:object
    context:object=None


@dataclass
class Checked:
    rulebook:str
    records:dict
    receipt:dict


def primitive(exports,binding):
    need(type(exports) is dict and 0<len(exports)<=16 and type(binding) is dict and binding,'DAG_PRIMITIVE')
    for v in exports.values():ports.valid(v)
    body={'ports':exports,'binding':binding}
    return {**body,'ref':digest(body)}


def _rulebook(rules):
    return digest([{'name':r.name,'consume':r.inputs,'produces':r.outputs,'fixedContext':r.context} for r in rules])


def _build(epoch,primitives,rules,old=None,submitted=None):
    need(type(epoch) is dict and bool(epoch) and type(primitives) is dict and 0<len(primitives)<=MAX_NODES
         and 0<len(rules)<=MAX_NODES and len(primitives)+len(rules)<=MAX_NODES,'DAG_BUDGET')
    book=_rulebook(rules)
    if old is not None:need(isinstance(old,Checked) and old.rulebook==book,'DAG_RULEBOOK_CHANGED')
    records={}
    for name,p in primitives.items():
        need(type(name) is str and type(p) is dict and set(p)=={'ports','binding','ref'}
             and canonical(p)==canonical(primitive(p['ports'],p['binding'])),'DAG_PRIMITIVE_BINDING')
        records[name]=p
    rebuilt=[];reused=[];changed={};edge_count=0
    for rule in rules:
        name=rule.name;need(name not in records and type(rule.inputs) is tuple and rule.inputs,'DAG_RULE_ORDER')
        facts=[];refs=[]
        for node,key,spec in rule.inputs:
            need(node in records and key in records[node]['ports'],'DAG_UNAVAILABLE_OR_CYCLIC_DEPENDENCY')
            fact=ports.select(records[node]['ports'][key],spec);facts.append(fact)
            refs.append({'provider':node,'port':key,'currentRef':records[node]['ref']});edge_count+=1
        cached=old.records.get(name) if old is not None else None
        if cached is not None and canonical(cached['consumed'])==canonical(facts):
            outputs=cached['ports'];reused.append(name)
        else:
            outputs=rule.evaluate(*facts);rebuilt.append(name)
        need(type(outputs) is dict and {k:v['kind'] for k,v in outputs.items()}==dict(rule.outputs),'DAG_RULE_OUTPUT_TYPES')
        for p in outputs.values():ports.valid(p)
        if cached is not None:changed[name]=sorted(k for k,v in outputs.items() if canonical(v)!=canonical(cached['ports'][k]))
        # Always bind the current provider receipt identities, even where only
        # a value projection is unchanged. A replay port consumes witness data.
        body={'rule':name,'rulebook':book,'epoch':epoch,'consumed':facts,'providers':refs,'ports':outputs}
        records[name]={**body,'ref':digest(body)}
    receipt={'rulebook':book,'epoch':epoch,'primitives':{k:v['ref'] for k,v in primitives.items()},
             'nodes':{k:records[k] for k in [r.name for r in rules]},
             'work':{'reused':reused,'rebuilt':rebuilt,'changedPorts':changed,'checkedDependencyEdges':edge_count}}
    if submitted is not None:
        need(canonical(submitted)==canonical(receipt),'DAG_RECEIPT_DIFFERS')
    return Checked(book,records,receipt)


def issue(epoch,primitive_facts,rules,old=None):return _build(epoch,primitive_facts,rules,old)


def check(epoch,primitive_facts,rules,proof,old=None):return _build(epoch,primitive_facts,rules,old,proof)
