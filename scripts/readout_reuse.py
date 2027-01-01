#!/usr/bin/env python3
"""Offline proof reuse and optional exact-source status (never deployment)."""
import argparse
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from src.feedback.runtime import canonical
from src.readout_reuse import admission, certificate
from scripts.evaluate import documents


def main():
    p=argparse.ArgumentParser();g=p.add_mutually_exclusive_group(required=True)
    g.add_argument('--proof',action='store_true');g.add_argument('--check',type=Path)
    g.add_argument('--reference',action='store_true');g.add_argument('--shadow-source',type=Path);g.add_argument('--wave-source',type=Path)
    a=p.parse_args()
    if a.proof:result=certificate.issue()
    elif a.check:result=certificate.check(documents(a.check,262144))
    elif a.reference:result=certificate.reference()
    elif a.shadow_source:
        d=admission.data(admission.BASE+'shadow-domain.json.gz')
        one,two=[d['cases'][key]['sourceBindings'] for key in ('shadow_scope','shadow_warmup')]
        if one!=two:raise ValueError('SHADOW_SOURCE_SCOPE')
        result=admission.source_status(a.shadow_source,one)
    else:
        ev=admission.data(admission.WAVE);result=admission.source_status(a.wave_source,ev['source_bindings'][ev['wave_head']])
    print(canonical(result))


if __name__=='__main__':main()
