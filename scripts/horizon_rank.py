#!/usr/bin/env python3
"""Offline fixed stationary-policy horizon certificate for the archived Storybook driver."""
import argparse
import sys
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from src.horizon_rank import certificate,reference
from src.feedback.runtime import canonical
from scripts.evaluate import documents


def main():
    parser=argparse.ArgumentParser(description=__doc__,allow_abbrev=False)
    mode=parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--proof",action="store_true")
    mode.add_argument("--check",type=Path)
    mode.add_argument("--reference",action="store_true")
    opts=parser.parse_args()
    if opts.reference:
        result=reference.run()
    elif opts.proof:
        result=certificate.issue()
    else:
        result=certificate.check(documents(opts.check,2_097_152))
    print(canonical(result))


if __name__=="__main__":
    main()
