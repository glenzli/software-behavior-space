"""Exact prior archives and bounded native-module loading; no app execution."""
import gzip
import importlib.util
import io
import json
import sys
from pathlib import Path
from ..feedback.runtime import ROOT, sha
from ..obligation.machine import need
from scripts.evaluate import unique

BASE = "experiments/readout-reuse/archive/"
NATIVE = "experiments/observation-certificates/adaptive-observation/"
WAVE = "experiments/observation-certificates/wave-guard-factors/evidence.json"
PINS = {
 BASE+"shadow-domain.json.gz":"254ca206f15051e0968344716b84149342f73c9c86b1c2f9ff4f0dd278777dd8",
 BASE+"shadow-results.json.gz":"9735a948e55e354b4965774c0a399d628d09fb0db4639dc14c4fcd028af22f49",
 BASE+"guard-chain.json":"e2de8937e462048ec4490cccb8a6e22a6dfcd1bda394d871bcad19ef8e629494",
 BASE+"incremental.json":"4d94d5f435294dae9b47cc19f5033318bbc69aba34bbdc000ae412287046825d",
 BASE+"marginal.json":"5ce425256301d17a00f011afef07b885fe33d7bf4e3ca1f35d91333f0bfbf18d",
 NATIVE+"adaptive.py":"318643265dc6da72bdf56a0b77811ae00951316b11eafc5737575aa9d8fd6c1b",
 NATIVE+"checker.py":"c1488f16a76325f3c14dcaa186af7ff03738fec12bf635e3bb3525331b6c2bb5",
 WAVE:"53f1625a8dc9ab3c245f76681619321556e1d9392529c802cefebbf3576f7585",
}
RAW={"shadow-domain.json.gz":"06bef404debcafd2fb842cadcb7d4c9977c2c064539b9a77e883360e0d56bcdb",
     "shadow-results.json.gz":"3c2dcd442ffbbdf93e75db795cf867d22a822e7ccd2bfa04f9bf4a3c771bf6bb"}
MAX=8_388_608


def pinned(name,root=ROOT):
    path=root/name
    need(path.stat().st_size<=MAX,"READOUT_INPUT_LIMIT")
    data=path.read_bytes()
    need(sha(data)==PINS[name],"STALE_READOUT_INPUT")
    return data


def data(name,root=ROOT):
    raw=pinned(name,root)
    if name.endswith('.gz'):
        with gzip.GzipFile(fileobj=io.BytesIO(raw)) as f: raw=f.read(MAX+1)
        need(len(raw)<=MAX and sha(raw)==RAW[Path(name).name],"STALE_UNCOMPRESSED_ARCHIVE")
    def reject(_):raise ValueError("READOUT_NONINTEGER_NUMBER")
    return json.loads(raw.decode('utf-8'),object_pairs_hook=unique,parse_float=str if name==BASE+"marginal.json" else reject,parse_constant=reject)


def native():
    modules=[]
    for name in ('adaptive','checker'):
        rel=NATIVE+name+'.py'; body=pinned(rel); path=ROOT/rel
        # Load the already pinned bytes, not an ambient module of the same name.
        spec=importlib.util.spec_from_file_location(name,path)
        mod=sys.modules.get(name)
        if mod is not None:
            need(Path(mod.__file__).resolve()==path.resolve() and getattr(mod,'_sbs_bound_sha',None)==sha(body),"NATIVE_MODULE_DRIFT")
        else:
            mod=importlib.util.module_from_spec(spec)
            mod._sbs_bound_sha=sha(body)
            sys.modules[name]=mod
            spec.loader.exec_module(mod)
            need(pinned(rel)==body,"NATIVE_FILE_DRIFT")
        modules.append(mod)
    return tuple(modules)


def load():
    domain=data(BASE+'shadow-domain.json.gz'); results=data(BASE+'shadow-results.json.gz')['results']
    comparative={key:data(BASE+key+'.json') for key in ('guard-chain','incremental','marginal')}
    wave=data(WAVE)
    return domain,results['warmup'],results['joint'],wave,comparative


def source_status(source_root,pins):
    root=Path(source_root).resolve()
    matches={}
    for rel,row in sorted(pins.items()):
        p=Path(rel)
        need(not p.is_absolute() and '..' not in p.parts,"READOUT_SOURCE_SCOPE")
        path=(root/p).resolve(); need(path.is_relative_to(root),"READOUT_SOURCE_SCOPE")
        need(not path.is_file() or path.stat().st_size<=MAX,"READOUT_SOURCE_LIMIT")
        actual=sha(path.read_bytes()) if path.is_file() else None
        expected=row.get('sha256')
        matches[rel]={"expected":expected,"actual":actual,"matches": (not path.exists() and not (root/p).is_symlink()) if expected is None else actual==expected}
    same=all(x['matches'] for x in matches.values())
    return {"status":"EXACT_ARCHIVE_BYTES_ONLY" if same else "UNQUALIFIED_ARCHIVE_DRIFT",
            "mayPromoteLive":False,"liveRuntime":"UNKNOWN","pins":matches}
