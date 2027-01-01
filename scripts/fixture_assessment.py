"""Fixed archived Wave fixture monitor and information certificate."""
import argparse,json,sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from src.fixture_assessment import certificate as c
def main():
 p=argparse.ArgumentParser(description=__doc__,allow_abbrev=False)
 g=p.add_mutually_exclusive_group();g.add_argument('--proof',action='store_true');g.add_argument('--check',type=Path);a=p.parse_args()
 if not __debug__ or sys.flags.optimize:raise ValueError('FIXTURE_ASSESSMENT_OPTIMIZED_RUNTIME')
 if a.check is None:
  v=c.issue()
  if not a.proof:v=c.summary(v)
 else:
  if not a.check.is_file() or a.check.stat().st_size>2_097_152:raise ValueError('FIXTURE_ASSESSMENT_RECEIPT_LIMIT')
  v=c.check(json.loads(a.check.read_bytes()))
 print(c.canonical(v))
if __name__=='__main__':
 try:main()
 except (ValueError,KeyError,TypeError,IndexError,OSError,RecursionError) as e:
  print(json.dumps({'checked':False,'status':'UNKNOWN','reason':str(e),'liveRuntime':'UNKNOWN','mayPromoteLive':False}))
  sys.exit(2)
