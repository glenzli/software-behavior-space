"""Count metadata scan invocations only, no time/speed claim, no source check."""
import sys,json
from pathlib import Path
from unittest.mock import patch
from contextlib import ExitStack
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT))
from src.assessment import current_impact_scan as scan,current_maintenance as cm,wave_pair_maintenance as wm,raw_ts,raw_python,raw_wave_pair
from src.feedback.runtime import canonical,sha
E=ROOT/'experiments/assessment-current-impact'
def run(name):
    manifest=E/'requests'/f'{name}.json'
    with ExitStack() as stack:
        snapshots={};native={}
        for key,owner in [('TS',raw_ts),('PY',raw_python),('Wave',raw_wave_pair)]:
            snapshots[key]=stack.enter_context(patch.object(owner,'snapshot',wraps=owner.snapshot))
            native[key]=stack.enter_context(patch.object(owner,'native_call',side_effect=AssertionError('metadata cannot qualify')))
        a=stack.enter_context(patch.object(cm,'inspect',wraps=cm.inspect))
        b=stack.enter_context(patch.object(wm,'inspect',wraps=wm.inspect))
        actual=scan.scan(str(manifest))
    frozen=json.loads((E/'receipts'/f'{name}-scan.json').read_bytes())
    assert actual==frozen
    assert all(x.call_count==0 for x in native.values())
    return {'case':name,'scope':'EXPLICIT_SOURCE_SNAPSHOT_CALLS_NOT_OS_READS_OR_ELAPSED_TIME',
            'manifestSHA':sha(manifest.read_bytes()),'scanSHA':sha((E/'receipts'/f'{name}-scan.json').read_bytes()),
            'sourceSnapshotCalls':{k:x.call_count for k,x in snapshots.items()},'nativeQualifierCalls':{k:x.call_count for k,x in native.items()},
            'typedInspectCalls':{'stateless':a.call_count,'wave':b.call_count},'scanCounts':actual['counts'],'sourceSnapshotsShared':False}
print(canonical({'format':'sbs.current-evidence-scan-count-control/1','cases':[run('clean'),run('drift')],
                 'actualRuntime':'UNKNOWN','speedClaim':False}))
