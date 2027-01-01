"""Source-bound relation constructors over accepted immutable archives only.
No Git or native/source execution. Query kernel is independent of this module."""
import hashlib,itertools,json,types
from pathlib import Path
from core import need,Unknown,validate_relation
ARCH=Path.home()/'lab/code-formalization/experiments/observation-certificates'
PINS={
 'refinement-pipeline/check.py':'cb8afecd250f19904ea354531a39fd3ccbd3647a3b4af57c0672011da06e527e',
 'refinement-pipeline/manifest.json':'c83f9bcd8ca23644b269bf95d495970be2b23e54caf44b2ca8ae26c99d40e9de',
 'refinement-pipeline/results.json':'c1aaba3d90d7bb153f3c1a418fb0493493087334bfee72dc568993493b6294f1',
 'rust-fresh/check.py':'316849ff8a679d7e0cf316896d97bf7f7bb59474bc068194692234e9aa0199bf',
 'rust-fresh/requirement.json':'147c6a48d0067515d5a57daccedef3f0623465195ff8e8b6700210bb7bff3916',
 'rust-fresh/results.json':'a8814cec619f3228d22ff07b61e0b891049f04ca0a15112196e30488539c5915'
}
def pinned(file):
    b=(ARCH/file).read_bytes();need(hashlib.sha256(b).hexdigest()==PINS[file],'unaccepted adapter artifact '+file);return b
def tbool():return {'kind':'bool'}
def tint(lo,hi):return {'kind':'int','min':lo,'max':hi}
def tenum(values):return {'kind':'enum','values':values}
def tword(kind):return {'kind':kind,'alphabet':list('abcd'),'max_len':3,'unique':True}
def tevents(tags):return {'kind':'eventset','universe':tags}
_cache={}
def previous():
    if 'previous' in _cache:return _cache['previous']
    raw=pinned('refinement-pipeline/check.py')
    # Avoid importlib .pyc/cache writes in accepted artifact directory.
    old=types.ModuleType('accepted_refinement')
    old.__file__=str(ARCH/'refinement-pipeline/check.py')
    exec(compile(raw,old.__file__,'exec'),old.__dict__)
    m=json.loads(pinned('refinement-pipeline/manifest.json'))
    prior=json.loads(pinned('refinement-pipeline/results.json'))
    ev=old.archives(m);need(prior['archive_pins']==m['artifact_pins'],'prior source bindings')
    _cache['previous']=(old,m,prior,ev);return _cache['previous']
def from_previous(name):
    old,m,prior,ev=previous();md=m['models'][name]
    rows,ty=old.instantiate(name,md);count=old.verify_source_lowering(name,md,rows,ty)
    need(count==prior['independent_source_lowering_outcomes_checked'][name],'lowering count changed')
    def convert(t):
        if t=='bool':return tbool()
        if t=='int':return tint(0,3)
        if t in ('word','maybe_word'):return tword(t)
        if t=='symbol':return tenum(['normal','rejected'])
        if t=='eventset':return tevents(['preview_commit','foreign_commit','requested_commit','write_request'])
        raise Unknown('unsupported prior source type')
    out=[]
    for row in rows:
        x=row['values']
        suffix={a['name']:old.lower_outcomes(md,a,x,ty) for a in md['actions']}
        out.append({'id':row['id'],'input':x,'suffixes':suffix,'evidence':row['evidence']})
    return validate_relation({'meta':{'id':name,'origin':'registered-source-summary','coverage':'exact-on-declared-domain',
      'scope':md['scope'],'cut':md['cut'],'provenance':{'source_revision':md['source_revision'],'premises':md['premises'],
       'archive':PINS['refinement-pipeline/results.json'],'underlying_artifacts':m['artifact_pins'],'lowering_outcomes_rechecked':count}},
      'input_types':{k:convert(t) for k,t in ty.items()},'outcome_types':{k:convert(t) for k,t in md['outcome_types'].items()},
      'actions':[a['name'] for a in md['actions']],'rows':out},registered=True)

def rust_variant():
    x=json.loads(pinned('rust-fresh/results.json'));pinned('rust-fresh/check.py');pinned('rust-fresh/requirement.json')
    v=x['variants']['fixed'];si=v['source_identity'];ir=v['ir']
    need(si['revision']=='cbc18af56eeef1a584e92fabc4081fe6d8af2423' and si['facet']=='historical-fixed' and
         si['method_sha256']=='e7a100ffe75596b04044f6068f03befd795651bc70a62eba9943421de7e85309','Rust source facet mismatch')
    need(v['ir_sha256']=='eccf5546b2392e56ea27018f44a4e54b37243f17407f5badd2bb25af4960d8cb' and
         v['runtime_mir_sha256']=='33eb178a139c276870b68054733be1c292decf1815b6d36f2d964c5f35a58925','owned IR identity mismatch')
    need(set(ir)=={'action','blocks','effects','entry','enum','frame_fields','record'} and
        ir['action']=={'present':'bool'} and ir['effects']==[] and
        ir['record']=={'amount_percent':'u8','bypassed':'bool','enabled':'bool','model':'RawFoundationDenoiseModel','present':'bool'} and
        ir['frame_fields']==['model','amount_percent'],'unsupported owned record/owner effects')
    need(ir['enum']=={'RawFoundationDenoiseModel':['RawNindPublicBayerRelease5_6_0']},'unsupported record enum')
    blocks=ir['blocks'];visiting=set();visited=set()
    def expr(e):
        return isinstance(e,list) and (e==['action','present'] or (len(e)==2 and e[0]=='lit' and type(e[1]) is bool))
    def walk(k):
        need(k in blocks and k not in visiting,'cyclic/open Rust CFG')
        if k in visited:return
        visiting.add(k);b=blocks[k];need(set(b)=={'steps','term'},'unknown block fields')
        returned=False
        for i,s in enumerate(b['steps']):
            if s==['return-owned-copy']:
                need(i==len(b['steps'])-1,'early copy');returned=True
            else:need(len(s)==3 and s[0]=='set-owned-field' and s[1] in ('present','enabled','bypassed') and expr(s[2]),'unsupported effect')
        t=b['term']
        if t==['return']:need(returned,'missing returned copy')
        elif len(t)==2 and t[0]=='jump':need(not returned,'copy with branch');walk(t[1])
        elif len(t)==4 and t[0]=='branch':
            need(not returned and expr(t[1]),'unsupported branch');walk(t[2]);walk(t[3])
        else:raise Unknown('unsupported terminator')
        visiting.remove(k);visited.add(k)
    walk(ir['entry']);need(visited==set(blocks),'unrecognized unreachable block')
    def run(pre,requested):
        r=dict(pre);k=ir['entry']
        def val(e):return requested if e[0]=='action' else e[1]
        while True:
            b=blocks[k]
            for s in b['steps']:
                if s[0]=='set-owned-field':r[s[1]]=val(s[2])
            t=b['term']
            if t==['return']:return r
            k=t[1] if t[0]=='jump' else (t[2] if val(t[1]) else t[3])
    typ={'present':tbool(),'bypassed':tbool(),'enabled':tbool(),'model':tenum(ir['enum']['RawFoundationDenoiseModel']),'amount_percent':tint(0,255)}
    at={'requestedPresent':tbool()}
    pred={k:tbool() for k in ('predPresent','predBypassed','predEnabled')}
    choices=list(itertools.product((False,True),repeat=3))
    names=['validate']+['predict-'+''.join(str(int(z)) for z in x) for x in choices]
    rows=[]
    for i,(pre_p,pre_b,pre_e,request,amount) in enumerate(itertools.product((False,True),(False,True),(False,True),(False,True),range(256))):
        pre={'present':pre_p,'bypassed':pre_b,'enabled':pre_e,'model':ir['enum']['RawFoundationDenoiseModel'][0],'amount_percent':amount}
        post=run(pre,request)
        # Independent source contract recurrence (do not inherit old verdict).
        need(post=={**pre,'present':request,'bypassed':pre_b if request else False,'enabled':pre_e if request else False},'MIR owned-field interpreter mismatch')
        def outcome(bits):
            return {**post,**dict(zip(pred,bits)),'events':[]}
        suffix={'validate':[outcome((False,False,False))]}
        for label,bits in zip(names[1:],choices):suffix[label]=[outcome(bits)]
        evidence='rust-fresh changed-contract controlled witness; compiler MIR/const evidence, not native runtime' if (pre_p,pre_b,pre_e,request,amount)==(True,False,True,False,100) else None
        rows.append({'id':f'rust-{i:04d}','input':{**pre,'requestedPresent':request},'suffixes':suffix,'evidence':evidence})
    return validate_relation({'meta':{'id':'rust','origin':'registered-source-summary','coverage':'exact-on-declared-domain',
       'scope':'archived isolated Rust owned-record structural domain only; no production or serde validity','cut':'owned-record-return',
       'provenance':{'revision':si['revision'],'method_sha256':v['method_sha256'],'ir_sha256':v['ir_sha256'],
                     'runtime_mir_sha256':v['runtime_mir_sha256'],'archive':PINS['rust-fresh/results.json'],
                     'premises':['isolated owned scalar projection','frozen source facet','complete acyclic typed bool field MIR','no external effects']}},
       'input_types':{**typ,**at},'outcome_types':{**typ,**pred,'events':tevents([])},'actions':names,'rows':rows},registered=True)
def get_registered(name):
    if name in _cache:return _cache[name]
    try:
        if name in ('paint','storybook'):r=from_previous(name)
        elif name=='rust':r=rust_variant()
        else:raise Unknown('no registered adapter '+str(name))
    except (OSError,KeyError,TypeError,ValueError) as e:
        raise Unknown('source adapter not closed: '+str(e)) from e
    _cache[name]=r;return r
