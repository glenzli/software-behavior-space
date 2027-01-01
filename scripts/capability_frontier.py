#!/usr/bin/env python3
"""Offline, source-pinned capability boundary certificate."""
import argparse
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from src.capability_frontier import certificate
from src.feedback.runtime import canonical
from scripts.evaluate import documents


def main():
    p=argparse.ArgumentParser()
    g=p.add_mutually_exclusive_group(required=True)
    g.add_argument("--proof",action="store_true")
    g.add_argument("--check",type=Path)
    a=p.parse_args()
    result=certificate.issue() if a.proof else certificate.check(documents(a.check, 131072))
    print(canonical(result))


if __name__=="__main__": main()
