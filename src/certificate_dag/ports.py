"""Typed semantic projections; integrity and current provenance are separate."""
from ..feedback.runtime import canonical
from ..obligation.machine import need

KINDS={'BOOL','EXACT_INT','LOWER_INT','UPPER_INT','INTERVAL','PREFIX','ROW','CLOSED_CALL','COVERAGE','WITNESS','GAPS','STATUS','CONTRIBUTORS'}


def port(kind,scope,value=None,*,known=True):
    need(kind in KINDS and type(scope) is dict and bool(scope) and type(known) is bool,'PORT_TYPE')
    need(known or value is None,'PORT_UNKNOWN_VALUE')
    if known:
        if kind=='BOOL':need(type(value) is bool,'PORT_BOOL')
        elif kind in ('EXACT_INT','LOWER_INT','UPPER_INT'):need(type(value) is int,'PORT_NUMBER')
        elif kind=='INTERVAL':
            need(type(value) is list and len(value)==2 and all(x is None or type(x) is int for x in value)
                 and (None in value or value[0]<=value[1]),'PORT_INTERVAL')
        else:need(value is not None,'PORT_KNOWN_VALUE')
    return {'kind':kind,'scope':scope,'status':'KNOWN' if known else 'UNKNOWN','value':value}


def valid(p):
    need(type(p) is dict and set(p)=={'kind','scope','status','value'} and p['status'] in ('KNOWN','UNKNOWN'),'PORT_SHAPE')
    need(canonical(p)==canonical(port(p['kind'],p['scope'],p['value'],known=p['status']=='KNOWN')),'PORT_INVALID')
    return p


def entails(provider,required):
    """Only independently qualified facts in identical semantic scope may imply.

    Exact equality is not weaker than numeric lower/upper; no reversal.
    UNKNOWN is lack of a proof, not a logical proof of a negative fact.
    """
    a,b=valid(provider),valid(required)
    if a['status']!='KNOWN' or b['status']!='KNOWN' or canonical(a['scope'])!=canonical(b['scope']):return False
    if b['kind']=='LOWER_INT':return a['kind'] in ('LOWER_INT','EXACT_INT') and a['value']>=b['value']
    if b['kind']=='UPPER_INT':return a['kind'] in ('UPPER_INT','EXACT_INT') and a['value']<=b['value']
    return canonical(a)==canonical(b)


def select(p,spec):
    p=valid(p)
    if type(spec) is str:
        need(p['kind']==spec,'PORT_CONSUMER_TYPE');return p
    # Rule may require an explicit directed fact, not a stronger exact data
    # value. Scope comes from the verified provider and travels with the claim.
    need(type(spec) is tuple and len(spec)==2 and spec[0] in ('LOWER_INT','UPPER_INT') and type(spec[1]) is int,
         'PORT_SELECTOR_SCHEMA')
    requirement=port(spec[0],p['scope'],spec[1])
    return requirement if entails(p,requirement) else port(spec[0],p['scope'],known=False)
