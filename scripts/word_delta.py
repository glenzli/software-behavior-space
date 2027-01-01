#!/usr/bin/env python3
import argparse,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from src.word_delta import certificate
from src.feedback.runtime import canonical
from scripts.evaluate import documents


def main():
    p=argparse.ArgumentParser();g=p.add_mutually_exclusive_group(required=True)
    g.add_argument('--proof',action='store_true');g.add_argument('--check',type=Path);g.add_argument('--reference',action='store_true');a=p.parse_args()
    result=certificate.issue() if a.proof else certificate.reference() if a.reference else certificate.check_receipt(documents(a.check,262144))
    print(canonical(result))

if __name__=='__main__':main()
