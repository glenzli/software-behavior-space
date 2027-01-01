"""Factorized bounded scheduling certificate and exact legal path counts."""
import math,itertools
from compose import *

def schedule(N,cap,C,local_words):
    """A fixed scheduler graph of counter budgets; edges P/S/idle. Each
    local projected path length contributes its known exact local path count.
    Cap on local steps is part of admission, not an inferred wall-clock law."""
    keys=list(cap);S=list(itertools.product(*(range(cap[k]+1) for k in keys)))
    D={tuple(0 for k in keys):1};total_paths={}
    max_steps=tuple(0 for k in keys)
    for n in range(N+1):
        # Schedule paths count only shuffle placements; multiply by independent
        # local prefix path counts after reaching each counter vector.
        count=sum(z*math.prod(local_words[k][s[j]] for j,k in enumerate(keys)) for s,z in D.items())
        total_paths[str(n)]=count;max_steps=tuple(max(max_steps[j],max(s[j] for s in D)) for j in range(len(keys)))
        T={}
        for s,z in D.items():
            T[s]=T.get(s,0)+z
            for j,k in enumerate(keys):
                if s[j]<cap[k]:
                    t=s[:j]+(s[j]+1,)+s[j+1:];T[t]=T.get(t,0)+z
        D=T
    expected=0
    for s in S:
        if sum(s)>N:continue
        words=math.factorial(N)//math.prod(math.factorial(v) for v in (*s,N-sum(s)))
        expected+=words*math.prod(local_words[k][s[j]] for j,k in enumerate(keys))
    need(expected==total_paths[str(N)],'independent multinomial count')
    need(all(max_steps[j]<=C[k]['horizon'] for j,k in enumerate(keys)),'local projected horizon insufficient')
    return {'global_horizon':N,'scheduler_states':len(S),'law':'independent local projected steps; each non-idle action increments exactly its module counter, guard admits only if below cap; idle frames all modules',
            'cap':cap,'max_local_steps':dict(zip(keys,max_steps)),'local_horizons':{k:C[k]['horizon'] for k in keys},
            'exact_local_path_counts':local_words,'exact_global_paths_at_N':expected,'exact_prefix_paths_le_N':sum(total_paths.values()),
            'not_observed_product_schedule':True}
