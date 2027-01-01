"""Independent driver25 antichain rank checker on pinned warmup artifact.
No source compiler, native or BFS, nor the original proof solver."""
from pathlib import Path
import json,hashlib,os
from cert import *
r=Path(os.environ.get('SBS_REPO_ROOT',str(Path.home()/'lab/code-formalization')))
a=r/'experiments/observation-certificates/shadow-warmup-quotient'
raw=(a/'artifact.json').read_bytes();assert hashlib.sha256(raw).hexdigest()=='f7b39a6680d179a7c8e90a6c5df2e239d55d6dc5571c59afa3b8da5707aed4de'
artifact=json.loads(raw);records=[]
for c in artifact['cases']:
    assert c['query']['horizon']==c['source']['horizon']==1
    states=c['graph']['states'];ids={r['id']:i for i,r in enumerate(states)}
    rows=[]
    for s in states:
        e=s['edges']
        if not e:rows.append([{'kind':'unknown'}]);continue
        assert len(e)==1 and e[0]['action']=='check'
        edge=e[0]
        if edge['kind']=='pass':assert edge['to']==s['id'];rows.append([{'kind':'pass','to':ids[edge['to']]}])
        else:rows.append([{'kind':edge['kind']}])
    g={'identity':c['graph']['identity'],'actions':['check'],'rows':rows}
    for p in c['partitions']:
        q=p['minMap'];m=summary(g,q);ranks={t:{'lower':p['distanceByBlock'][t],'upper':p['distanceByBlock'][t]} for t in T}
        proof=check_certificate(g,q,m,ranks);assert proof['authority']=='EXACT_DISTANCE_PAIR'
        first=first_actions(g,q,ranks)
        for i,row in enumerate(p['liftedDistances']):
            for t in T:
                assert row[t]==ranks[t]['lower'][q[i]] and row[t+'First']==first[i][t]
            assert row['id']==states[i]['id']
            verdict='bad' if row['bad']==1 else ('unknown' if row['unknown']==1 else 'safe')
            assert verdict==row['verdict']
        pairs={(p['seed'][i],row['bad'],row['unknown']) for i,row in enumerate(p['liftedDistances'])}
        assert len(pairs)==len(set(q))==p['minimumClasses']
        assert all(len({p['seed'][i] for i,c in enumerate(q) if c==b})==1 for b in set(q))
        records.append({'name':c['name'],'seed_fields':p['seedFields'],'classes':len(set(q)),
            'fine_edges':512,'may_token_obligations_per_tag':sum(len(b['may']) for b in m['blocks']),
            'upper_minimal_profiles':sum(len(b['minimal_profiles']) for b in m['blocks']),
            'proof':proof,'first_sha256':digest(first)})
print(json.dumps({'status':'ALL_TEN_EXACT_DISTANCE_CERTIFICATES_WITHOUT_BFS','scope':'proof of already qualified abstract one-check graph only; no repeated runtime inference; source metadata separately rebound','records':records},indent=2,sort_keys=True))
