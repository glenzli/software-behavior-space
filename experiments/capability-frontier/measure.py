"""One serial timing pass; compare the old oracle and certificate components.

No runtime source acquisition, compilation, or app execution. Wall time is
not part of deterministic proof; observed counts from the independent oracle
are compared against its archived output. Common admission is timed separately.
"""
import importlib.util
import json
from pathlib import Path
import sys
from time import perf_counter_ns
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from src.capability_frontier import certificate, cover, storybook
from src.feedback.runtime import ROOT,canonical,digest


def elapsed(fn):
    started=perf_counter_ns(); value=fn(); return value,perf_counter_ns()-started


def main():
    (boundary,scope,archive),admit_ns=elapsed(certificate.admitted)
    # Use the exact independent experimental oracle, not a new implementation.
    spec=importlib.util.spec_from_file_location('frontier_oracle',ROOT/'experiments/capability-frontier/archive/oracle.py')
    oracle=importlib.util.module_from_spec(spec);spec.loader.exec_module(oracle);oracle.ROOT=ROOT
    old_boundary,old_admit_ns=elapsed(oracle.init)
    rows,full_ns=elapsed(lambda:[oracle.oracle(m,old_boundary) for m in range(32)])
    chosen,boundary_ns=elapsed(lambda:[oracle.oracle(m,old_boundary) for m in certificate.PROPOSED])
    native,native_ns=elapsed(lambda:[storybook.query(boundary,m) for m in certificate.PROPOSED])
    (pos,neg,pending),point_check_ns=elapsed(lambda:certificate.classify(boundary,native))
    tree,build_ns=elapsed(lambda:cover.build(scope['names'],pos,neg))
    result,verify_ns=elapsed(lambda:cover.verify(scope['names'],pos,neg,tree,certificate.COSTS))
    assert rows==archive['fullEnumeration']
    assert oracle.metrics(chosen)==archive['metrics']['boundary']
    assert oracle.metrics(rows)==archive['metrics']['full']
    assert not pending and result['status']=='COMPLETE'
    print(canonical({'scopeRef':digest(scope),'clock':'local monotonic wall nanoseconds, one serial observation',
          'runtime':'UNKNOWN','counts':{'fullOracle':oracle.metrics(rows),'boundaryOracle':oracle.metrics(chosen),
                         'nativeBoundaryPackages':len(native),'symbolicCoverNodes':result['nodes'],
                         'symbolicCoverLeafChecks':result['leafChecks'],'classifiedByCubes':result['SAT']+result['UNSAT']},
          'nanoseconds':{'oldArchiveAdmission':old_admit_ns,'nativeSourceCertificateAdmission':admit_ns,
                        'fullOracle':full_ns,'boundaryOracle':boundary_ns,'nativeSixQueries':native_ns,
                        'nativeSixWitnessChecks':point_check_ns,'symbolicCoverBuild':build_ns,
                        'symbolicCoverVerify':verify_ns}}))


if __name__=='__main__':main()
