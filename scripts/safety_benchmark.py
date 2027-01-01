#!/usr/bin/env python3
import argparse,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from src.safety_benchmark import certificate,timing
from src.feedback.runtime import canonical
from scripts.evaluate import documents


def main():
    p=argparse.ArgumentParser();g=p.add_mutually_exclusive_group(required=True)
    g.add_argument('--proof',action='store_true');g.add_argument('--check',type=Path);g.add_argument('--measure',action='store_true');a=p.parse_args()
    result=certificate.issue() if a.proof else timing.measure() if a.measure else certificate.check(documents(a.check,2_097_152))
    print(canonical(result))

if __name__=='__main__':main()
