"""Deterministic three-case recipes, called only inside granted perf window.
No app/native code as part of graph extraction; exact pinned accepted relation.
"""
import hashlib,json,struct
from pathlib import Path
LAB=Path.home()/'lab'
ARCHIVE=LAB/'code-formalization/experiments/observation-certificates/bounded-evaluability/results.json'
SHADOW=LAB/'shadow/crates/shadow-domain/src/recipe/raw_foundation_denoise.rs'
ARCHIVE_SHA='fff0a7cf69e84484c06b56bb7a494be7b698cd0795c9a7cc1e61d205b653c7c7'
SOURCE_SHA='f151dd4a960c2879a9abb07b1143e15372155014611c97a929c8a645a8017177'
RECEIPT='5e993f31288d8e7eb827caba02e1bf2de11a10901a954130e4187c0daefa9235'
LENGTH=17
def sha(x):return hashlib.sha256(x).hexdigest()
def digest(x):return sha(json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode())
def need(b,msg):
    if not b:raise ValueError(msg)
def u32(x):return struct.pack('<I',x)
def u64(x):return struct.pack('<Q',x)
def pack(adj,goal,k=LENGTH):
    n=len(adj);need(1<=n<=512 and 0<k<2**64,'case envelope')
    need(sum(map(len,adj))<=32768,'edge cap')
    out=bytearray(b'SBSPOW01'+u32(n)+u32(1)+u64(k))
    for r in adj:
        need(all(0<=j<n for j in r),'edge bounds')
        out+=u32(len(r));out+=b''.join(u32(j) for j in r)
    for i in range((n+63)//64):
        out+=u64(sum(1<<(j-i*64) for j in goal if i*64<=j<(i+1)*64))
    need(len(out)<=133000,'binary cap')
    return bytes(out)
def admitted_case(name,adj,goal,basis):
    raw=pack(adj,goal)
    return {'name':name,'n':len(adj),'length_decimal':str(LENGTH),
            'listed_edges':sum(map(len,adj)),'distinct_edges':sum(len(set(r)) for r in adj),
            'initial_distinct_image_rows':len(set(tuple(sorted(set(r))) for r in adj)),
            'goal_size':len(goal),'input_bytes':len(raw),'input_sha256':sha(raw),'basis':basis},raw

def qualified_relation():
    raw=ARCHIVE.read_bytes()
    need(sha(raw)==ARCHIVE_SHA,'accepted upstream artifact drift')
    need(sha(SHADOW.read_bytes())==SOURCE_SHA,'live qualified Rust source drift')
    a=json.loads(raw);m=a['manifests']['actual'];ticket=a['trusted_relation_receipts'][RECEIPT]
    fields=('scope','source_basis','states','actions','initial','edges')
    need(m['relation_receipt']==RECEIPT and digest(ticket)==RECEIPT,'trusted archived ticket identity')
    need(ticket['kind']=='FINITE_OWNED_SOURCE_RELATION' and ticket['authority']=='SCOPED_FINITE_TRANSITION','qualification mismatch')
    need(ticket['binding']==digest({k:m[k] for k in fields}) and ticket['source_basis_sha256']==digest(m['source_basis']),'receipt binding')
    need(m['source_basis']['source_sha256']==SOURCE_SHA and m['source_basis']['qualification']=='COMPLETE_EXACT_SCOPED_SOURCE_RELATION','source basis mismatch')
    need(m['scope']['authority_limit']=='ISOLATED_DECLARED_SOURCE_SCOPE_NO_PRODUCTION_PROOF','scope promotion')
    need(m['states']==[f'{f}:{a}' for f in range(8) for a in range(101)],'state inventory drift')
    acts=['present0','present1','enabled0','enabled1','bypassed0','bypassed1','increment_one']
    need(m['actions']==acts and len(m['edges'])==808*7,'action inventory drift')
    # Source bit semantics: present=4, enabled=2, bypassed=1.
    # Canonical physical records have present OR (neither enabled nor bypassed).
    # All normal results of admitted actions stay in this subdomain; typed
    # terminal stops with no returned owner and contributes no normal edge.
    states=[s for s in m['states'] if int(s.split(':')[0]) in (0,4,5,6,7)]
    idx={s:i for i,s in enumerate(states)};need(len(states)==505,'canonical domain size')
    terminal=[];adj=[]
    for s in states:
        row=[]
        for act in acts:
            ed=m['edges'][s+'|'+act]
            if ed['tag']=='TERMINAL':
                need(set(ed)=={'tag','error','amount','external_events'} and ed['error']=='InvalidRawFoundationDenoiseAmount' and ed['amount']==101 and ed['external_events']==[] and act=='increment_one' and s.endswith(':100'),'unexpected terminal')
                terminal.append((s,act))
            else:
                need(set(ed)=={'tag','state','external_events'} and ed['tag']=='VALUE' and ed['external_events']==[] and ed['state'] in idx,'normal relation not closed')
                row.append(idx[ed['state']])
        adj.append(row)
    need(len(terminal)==5 and sum(map(len,adj))==3530,'terminal/count drift')
    goal=[i for i,s in enumerate(states) if int(s.split(':')[0])&4 and s.endswith(':100')]
    need(len(goal)==4,'goal inventory drift')
    qualification={'kind':'ARCHIVED_SCOPED_SOURCE_QUALIFIED_NORMAL_SUBRELATION',
       'prior_artifact_sha256':ARCHIVE_SHA,'live_source_sha256':SOURCE_SHA,
       'prior_trusted_relation_receipt':RECEIPT,'upstream_scope':m['scope']['authority_limit'],
       'states_sha256':digest(states),'action_order':acts,
       'terminal_excluded':terminal,'normal_closure_checked':True,
       'projection':'forget action names, retain directed normal-return edges only; typed terminal has no successor',
       'goal':'present && amount == 100',
       'universal_scope':'exact length 17 all admitted normal paths from each canonical structural state, not all product histories; terminal and failure observability absent; not a safety/liveness claim'}
    return admitted_case('qualified-shadow-normal-505',adj,goal,qualification)

def cases():
    n=256
    # Sparse ring stays sparse under relation composition; no duplicate rows.
    ring=[[(i+1)%n] for i in range(n)];goal=list(range(0,n,5))
    yield admitted_case('synthetic-ring-256',ring,goal,{'kind':'SYNTHETIC_SPARSE','recipe':'one next cyclic successor per row'})
    # Dense: two repeated row equivalence classes of 128 edges each.
    # Both algorithms retain exact duplicate-left-image caching policy.
    block=[list(range(i//128*128,i//128*128+128)) for i in range(n)]
    yield admitted_case('synthetic-dense-block-256',block,goal,{'kind':'SYNTHETIC_DENSE_REPEATED','recipe':'two 128-node complete directed components including self edges'})
    yield qualified_relation()
