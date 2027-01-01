"""One serial check of archive admission, local facts and word counting.

The fresh native solver/census are experimental controls, not dependencies
of the local word-change proof. No app execution or production claim.
"""
from pathlib import Path
from time import perf_counter_ns
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from src.word_delta import admission,impact,count
from src.enforcement.domain import census
from src.environment import game,check
from src.feedback.runtime import canonical,digest


def timed(fn):
    start=perf_counter_ns();v=fn();return v,perf_counter_ns()-start


def main():
    (old,new,left,right,scope),admit=timed(admission.admit)
    (fresh,change),local=timed(lambda:impact.update(left,right,old['solution']))
    reference,solve=timed(lambda:game.solve(right))
    valid,full_check=timed(lambda:check.verify(right,reference));assert valid and reference==fresh==new['solution']
    A=count.automaton(left,old['solution']['lower']['layers'][-1]);B=count.automaton(right,fresh['lower']['layers'][-1])
    d,build=timed(lambda:count.delta(A,B,4));valid,sparse=timed(lambda:count.verify(A,B,4,d));assert valid
    fresher,full_count=timed(lambda:census(right,4,fresh['lower']['layers'][-1]));assert fresher['safe']==d['newCount']
    old_upper,upper_count=timed(lambda:census(left,4,old['solution']['upper']['layers'][-1]))
    print(canonical({'scopeRef':digest(scope),'clock':'local monotonic wall ns, one serial observation','liveRuntime':'UNKNOWN',
      'counts':{'localMaskFacts':change['work'],'newFullSuffixLabelTerms':4*sum(len(row) for row in B['edges'].values()),
                'wordCertificate':d['work'],'upperUnknownSuffixOnly':old_upper['unknown']},
      'nanoseconds':{'sourceAdmission':admit,'localImpactIncludingOldNativeCheck':local,'newNativeSolve':solve,
           'newNativeCheck':full_check,'wordCertificateBuildIncludingOldTables':build,'independentSparseWordCheckIncludingOldTables':sparse,
           'fullNativeFreshWordCensus':full_count,'oldOptimisticCensus':upper_count}}))
if __name__=='__main__':main()
