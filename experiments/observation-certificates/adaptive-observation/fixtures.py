"""Source-bound semantic tables from the pinned predecessor; no compiler/app executions."""
import json, itertools, hashlib, importlib.util, sys
from pathlib import Path
from adaptive import digest, require, atom

PINS={'adapters.py':'5c71ae05593927fc40b29156ec8ca83f4fff84439cf6cf2a52a1b1dfe51aa6d5',
      'core.py':'a8870e1a71684028f6dbbef0dc684b7206a5a93bcfdd70091e795ebac0a8e2ed',
      'manifest.json':'0e7b8fe2aa65f7a8924cadec16289f153f83070999495d1fc891f7fa20015223',
      'results.json':'1bc200a66985c2f92d67713d057a258116575e564a8a0554446fce4725aaaff9'}
def default_dir():
    paths=[Path(__file__).resolve().parent.parent/'generic-query',
           Path.home()/'lab/code-formalization/experiments/observation-certificates/generic-query',
           Path('/tmp/sbs-generic-query-jan01.wbw40Xro')]
    return next((p for p in paths if (p/'manifest.json').is_file()),paths[0])

def load(base):
    inputs={}
    for f,h in PINS.items():
        b=(base/f).read_bytes();require(hashlib.sha256(b).hexdigest()==h,'predecessor pin mismatch: '+f)
        inputs[f]=b
    import types
    for name in ['core','adapters']:
        mod=types.ModuleType(name);mod.__file__=str(base/(name+'.py'))
        sys.modules[name]=mod
        exec(compile(inputs[name+'.py'],mod.__file__,'exec'),mod.__dict__)
    return sys.modules['core'],sys.modules['adapters'],json.loads(inputs['manifest.json']),json.loads(inputs['results.json'])

def eval_ref(e,inputs,o):
    # Independent interpreter restricted to the actual accepted source-bound queries.
    op,*a=e
    if op=='get':return o[a[0][2:]] if a[0].startswith('o.') else inputs[a[0]]
    if op=='lit':return tuple(a[1]) if isinstance(a[1],list) else a[1]
    v=[eval_ref(b,inputs,o) for b in a]
    if op=='eq':return v[0]==v[1]
    if op=='and':return all(v)
    if op=='contains':return v[1] in v[0]
    if op=='not':return not v[0]
    if op=='if':return v[1] if v[0] else v[2]
    raise ValueError('unsupported independent query operator: '+op)

def real_games(base):
    core,adapters,m,gold=load(base);out={}
    for name in ('paint','storybook','rust'):
        rel=adapters.get_registered(name);relsha=digest(rel)
        for job in m['queries']:
            if job['relation']!=name:continue
            q=job['query'];cost=q['costs'];old=gold['results'][q['id']]['certificate']
            core.replay(gold['results'][q['id']],rel,q)
            validated=core.validate_query(rel,q)
            ra,ns=core.form_allowed(rel,q,validated)
            rows=[];suffix_count=0
            for row,d in zip(rel['rows'],ra):
                vals=row['input'];safe=[]
                for a in q['actions']:
                    oo=row['suffixes'][a];suffix_count+=len(oo)
                    if (oo or not q['require_nonempty']) and all(eval_ref(q['requirement'],vals,o) for o in oo):safe.append(a)
                require(sorted(safe)==d['allowed'] and row['id']==d['id'],'independent action relation mismatch')
                rows.append({'id':d['id'],'mass':1,'obs':{f:vals[f] for f in cost},'allowed':safe})
            require(suffix_count==ns,'coverage mismatch')
            binding={'case':q['id'],'relation':name,'relation_digest':relsha,'query_digest':digest(q),
                     'scope':rel['meta']['scope'],'cut':rel['meta']['cut'],'qualification':'archived fixed-state structural rows; no live-read atomicity asserted',
                     'measure':'equal weight per declared source-model row; not measured traffic','outcomes_checked':ns,
                     'predecessor':PINS}
            g={'qualification':'complete-stable-cut','binding':binding,'cost':cost,'actions':q['actions'],'rows':rows}
            out[q['id']]=(g,old.get('cost'))
    return out

def manual(label,cost,actions,data):
    rows=[{'id':str(i),'mass':m,'obs':v,'allowed':acts} for i,(v,acts,m) in enumerate(data)]
    return {'binding':{'case':label,'scope':'explicit supplied finite fixture only'},'qualification':'complete-stable-cut','cost':cost,'actions':actions,'rows':rows}

def selector(k):
    a=[f'address{i}' for i in range(k)];d=[f'payload{i}' for i in range(2**k)]
    data=[]
    for bits in itertools.product(range(2),repeat=len(a+d)):
        v=dict(zip(a+d,bits))
        idx=sum(v[f]*2**i for i,f in enumerate(a))
        data.append((v,[str(v[d[idx]])],1))
    return manual('selector-'+str(k),{x:1 for x in a+d},['0','1'],data)
