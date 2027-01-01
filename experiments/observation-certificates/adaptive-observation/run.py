#!/usr/bin/env python3
"""Generate/check the deterministic adaptive-observation experiment; no Git/network/compiler."""
from argparse import ArgumentParser
import json,sys
from pathlib import Path
from fractions import Fraction
from adaptive import solve, validate, digest, require, atom
from checker import verify
from fixtures import real_games,default_dir,selector,PINS
from checks import stats,oracle_sweep,controls,slack,tiny_oracle


def data(x):return (json.dumps(x,sort_keys=True,ensure_ascii=True,allow_nan=False,separators=(',',':'))+'\n').encode()
def summaries(games,ps):
    out={}
    for name,(g,fixed) in games.items():
        p=ps[name];verify(g,p)
        v={'binding':p['binding'],'status':p['status'],'rows':len(g['rows']),'fixed_optimal_cost':fixed,
           'proof_sha256':digest(p),'domain':g['binding']}
        if p['status']=='CERTIFIED_OPTIMUM':
            v.update({'adaptive_optimal_worst':p['worst'],'min_total_at_that_budget':p['mass_total_cost'],
                      'mass':p['mass'],'min_mean_at_that_budget':str(Fraction(p['mass_total_cost'],p['mass'])),
                      'path_cost_histogram':stats(g,p['policy']),'lower_proof_nodes':len(p['nodes']),'policy':p['policy']})
        else:
            v['concrete_rows_without_any_action']=sum(not r['allowed'] for r in g['rows'])
            require(fixed is None,'lost feasible static policy')
        if name in {'selector-2','selector-3'}:
            k=int(name[-1]);require((fixed,p['worst'])==(2**k+k,k+1),'selector optimality mismatch')
        out[name]=v
    return out

def case_inputs(base):
    g=real_games(base)
    for k in (2,3):g['selector-'+str(k)]=(selector(k),2**k+k)
    x=slack()
    # Static projections for tiny independent fixture; not a claim about an app.
    from itertools import combinations
    from collections import defaultdict
    feasible=[]
    for k in range(1+len(x['cost'])):
        for S in combinations(x['cost'],k):
            d=defaultdict(list)
            for r in x['rows']:d[tuple(r['obs'][f] for f in S)].append(r)
            if all(set.intersection(*(set(r['allowed']) for r in c)) for c in d.values()):feasible.append(sum(x['cost'][f] for f in S))
    g['global-budget-slack']=(x,min(feasible));return g

def main():
    ap=ArgumentParser(description=__doc__)
    ap.add_argument('--generic',type=Path,default=default_dir(),help='pinned predecessor generic-query directory')
    m=ap.add_mutually_exclusive_group(required=True)
    m.add_argument('--emit',type=Path,metavar='EXISTING_DIR',help='write two files in this explicit directory')
    m.add_argument('--verify',type=Path,metavar='EXISTING_DIR',help='independently replay previously saved proofs + regenerate bytes; no writes')
    m.add_argument('--game',type=Path,help='answer one explicitly supplied frozen finite action table (no source promotion)')
    ap.add_argument('--check-policy',type=Path,help='--game only; verify supplied certificate without solver')
    a=ap.parse_args()
    if a.game:
        g=json.loads(a.game.read_text())
        if a.check_policy:
            p=json.loads(a.check_policy.read_text());verify(g,p)
            print('verified '+p['status']+' in supplied finite game only');return
        p=solve(g);verify(g,p);sys.stdout.buffer.write(data(p));return
    if a.check_policy:ap.error('--check-policy requires --game')
    g=case_inputs(a.generic);dest=a.emit or a.verify
    if a.verify:
        old=json.loads((dest/'certificates.json').read_text())
        require(set(g)==set(old),'incomplete certificate suite')
        # Validate bytes from disk using independent local-proof checks, before regenerating.
        for k,(x,_) in g.items():verify(x,old[k])
    cert={k:solve(x) for k,(x,_) in g.items()}; summ=summaries(g,cert)
    sl=slack();front,wrong=tiny_oracle(sl)
    require((cert['global-budget-slack']['worst'],cert['global-budget-slack']['mass_total_cost'])==min(front)==(4,30)
            and wrong==((4,31),),'wrong global slack control')
    result={'schema':'sbs-adaptive-observation-v1','predecessor_pins':PINS,'cases':summ,
            'scope':'Only declared complete finite stable-cut relations, integer probe costs and specified row weights. No source re-lowering, native app execution, predictive traffic cost or universal speedup.',
            'oracle_crosscheck':oracle_sweep(),'controls':controls(g,cert),
            'budget_slack_control':{'oracle_all_nondominated':[list(z) for z in front],'naive_recursive_lexicographic':list(wrong[0]),
                                    'global_budget_dp':[cert['global-budget-slack']['worst'],cert['global-budget-slack']['mass_total_cost']]}}
    for f,obj in [('certificates.json',cert),('results.json',result)]:
        b=data(obj)
        if a.emit:
            (dest/f).write_bytes(b)
        else:
            require((dest/f).read_bytes()==b,'not byte-exact: '+f)
    print(('wrote' if a.emit else 'verified stored proofs and replayed')+' 13 cases, 448 independent tiny oracles, '+str(len(result['controls']))+' controls')
if __name__=='__main__':main()
