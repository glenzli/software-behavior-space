"""One serial timing for the tiny synthetic fixture, no runtime execution."""
from pathlib import Path
from time import perf_counter_ns
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from src.strategy_rebind import certificate,local
from src.readout_reuse.admission import native
from src.feedback.runtime import canonical,digest


def elapsed(fn):
    start=perf_counter_ns();x=fn();return x,perf_counter_ns()-start


def main():
    (f,scope,old,new,ps),admit=elapsed(certificate.admitted);prior=ps['old'];adaptive,checker=native()
    accepted,accept_time=elapsed(lambda:local.accept(old,prior));tree,build=elapsed(lambda:certificate.repaired_tree(prior))
    rebind,rebind_time=elapsed(lambda:local.verify(old,prior,new,tree,accepted))
    fresh,full_upper_time=elapsed(lambda:local.fresh_upper(new,tree))
    proof,solve_time=elapsed(lambda:adaptive.solve(new,max_subproblems=1000))
    _,full_check_time=elapsed(lambda:checker.verify(new,proof))
    assert proof==ps['new-reference'] and fresh['result']==rebind['upper']
    print(canonical({'scopeRef':digest(scope),'clock':'local monotonic wall nanoseconds, one serial tiny synthetic observation',
       'liveRuntime':'UNKNOWN','counts':{'oldLowerNodes':accepted.lower.nodes,'oldIndex':accepted.work,
            'newLocal':rebind['newWork'],'newUpperFull':fresh['work'],'newLowerRebuilt':len(proof['nodes']),
            'newLowerRebind':0},'nanoseconds':{'archiveAdmission':admit,'oldProofCheckAndIndex':accept_time,'graftConstruction':build,
           'localRebind':rebind_time,'fullUpperOnly':full_upper_time,'freshNativeSolve':solve_time,'freshNativeVerify':full_check_time}}))

if __name__=='__main__':main()
