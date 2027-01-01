"""Single serial measurement: admission, full old check, candidate and reference.

No new dynamic-program solve or app execution. The fresh joint *archive* is
checked only for experimental comparison, not used to certify the candidate.
"""
from pathlib import Path
from time import perf_counter_ns
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from src.readout_reuse import admission,case,chain,reuse,certificate
from src.feedback.runtime import canonical,digest


def elapsed(fn):
    start=perf_counter_ns();value=fn();return value,perf_counter_ns()-start


def main():
    (old,cert,new,L,scope,wave,reference,comparison),admit=elapsed(certificate.admitted)
    accepted,old_check=elapsed(lambda:reuse.accept(old,cert))
    factor,structure=elapsed(lambda:chain.factor(L,new))
    tree,build=elapsed(lambda:chain.tree(L,factor['jointOrder']))
    result,shortcut=elapsed(lambda:reuse.verify(old,cert,new,tree,accepted,lambda x:x[-1]))
    adaptive,checker=admission.native()
    _,reference_check=elapsed(lambda:checker.verify(new,reference))
    assert (reference['worst'],reference['mass_total_cost'])==(result['candidate']['worst'],result['candidate']['total'])
    print(canonical({'scopeRef':digest(scope),'clock':'local monotonic wall nanoseconds, one serial observation',
          'liveRuntime':'UNKNOWN','counts':{'oldNativeNodes':accepted.nodes,'freshJointArchivedNodes':len(reference['nodes']),
          'candidate':result['candidate']['counter'],'tightPath':result['tightPath'],'projectionRows':result['projectionRows'],'freshLowerNodes':0},
          'nanoseconds':{'archiveAdmission':admit,'oldNativeProofVerification':old_check,'factorization':structure,
                         'candidateTreeBuilding':build,'candidateReuseCheck':shortcut,'archivedJointNativeVerification':reference_check}}))


if __name__=='__main__':main()
