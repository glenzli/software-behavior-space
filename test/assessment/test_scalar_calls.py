"""Focused explicit scalar route with synthetic source, independent report oracle."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = json.loads((ROOT/'test/fixtures/scalar_ordinary_cases.json').read_text())['cases']
COMPILER = os.environ.get('SBS_SCALAR_TEST_COMPILER')
CONTRACTS = {'Python': 'ISOLATED_PYTHON_EXACT_BUILTIN_SAFE_SCALARS_V1',
             'TypeScript': 'ISOLATED_ES2022_PRIMITIVE_SAFE_SCALARS_V1'}

def canonical(x):
    return json.dumps(x, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode()

def sealed(x):
    return hashlib.sha256(canonical({k:v for k,v in x.items() if k!='seal'})).hexdigest()

def req(role, forbidden):
    return {'format':'sbs.assessment-completion-requirement/1','goal':'ALL_DECLARED_SINGLE_INVOCATION_COMPLETIONS',
            'clock':'SERIAL_FUNCTION_CALL_COMPLETION','observation':'QUALIFIED_PARAMS_AND_EXIT_ONLY','role':role,'forbidden':forbidden}

class ScalarRouteTest(unittest.TestCase):
    def test_current_routes(self):
        self.assertTrue(COMPILER)
        for cid, requirements, oracle in (
          ('py-bind', [req('ordinary declared mapping',['not',['contains',['lit',[[-2,0],[0,2],[2,0]]],['array',['read','params','x'],['read','outcome','value']]]]),
                       req('forbid return zero',['eq',['read','outcome','value'],['lit',0]])],
                      [('SAT',{'PASS':3}),('UNSAT',{'BAD':2,'PASS':1})]),
          ('ts-short',[req('require bool return',['not',['eq',['read','outcome','type'],['lit','bool']]]),
                       req('forbid true return',['eq',['read','outcome','value'],['lit',True]])],
                      [('UNKNOWN',{'OPEN_SOURCE':1,'PASS':4}),('UNSAT',{'BAD':1,'OPEN_SOURCE':1,'PASS':3})]),
        ):
            with self.subTest(cid=cid), tempfile.TemporaryDirectory(prefix='sbs-scalar-test-') as d:
                c=next(x for x in FIXTURES if x['id']==cid);p=Path(d);source=p/('sample.py' if c['language']=='Python' else 'sample.ts');source.write_text(c['source'])
                q={'format':'sbs.scalar-call-request/1','source':{'language':c['language'],'file':source.name,'sha256':hashlib.sha256(source.read_bytes()).hexdigest()},
                   'entry':c['entry'],'caller':{'id':cid,'contract':CONTRACTS[c['language']],'params':c['params'],'points':c['points'],'returnType':c['returnType']}}
                qpath=p/'q.json';qpath.write_bytes(canonical(q));request={'format':'sbs.scalar-assessment-request/1','qualificationRequest':q,'requirements':requirements}
                apath=p/'request.json';apath.write_bytes(canonical(request));qual=p/'qualification.json';proofpath=p/'proof.json'
                def call(op,extra,ok=True):
                    args=['python3','-B',str(ROOT/'scripts/sbs_current.py'),'scalar',op,'--workspace',str(p),*extra]
                    if c['language']=='TypeScript':args+=['--typescript-parser',COMPILER]
                    r=subprocess.run(args,cwd=ROOT,capture_output=True,timeout=30)
                    if ok:self.assertEqual(r.returncode,0,(cid,op,r.stdout,r.stderr));self.assertEqual(r.stderr,b'')
                    else:self.assertEqual(r.returncode,2,(cid,op,r.stdout,r.stderr))
                    return r.stdout,json.loads(r.stdout)
                b,receipt=call('qualify',['--source-request',str(qpath)]);qual.write_bytes(b);self.assertEqual(receipt['seal'],sealed(receipt));self.assertEqual(receipt['actualRuntime'],'UNKNOWN')
                b,proof=call('assess',['--request',str(apath),'--qualification',str(qual),'--proof']);proofpath.write_bytes(b);self.assertEqual(proof['seal'],sealed(proof))
                _,report=call('verify',['--request',str(apath),'--qualification',str(qual),'--proof',str(proofpath)])
                self.assertEqual(report['format'],'sbs.scalar-assessment-report/1');self.assertTrue(report['currentReplayChecked']);self.assertTrue(report['checked'])
                self.assertEqual(report['qualificationRechecksInThisIssue'],1);self.assertEqual(report['independentMonitorEvaluations'],2)
                self.assertEqual([(x['result']['primaryStatus'],x['result']['counts']) for x in report['requirements']],oracle)
                self.assertEqual([r['outcome']['value'] if r['outcome'] else None for r in report['requirements'][0]['result']['classified']],c['expected'])
                self.assertEqual(report['actualRuntime'],'UNKNOWN');self.assertFalse(report['mayPromoteLive']);self.assertFalse(report['actualProbeExecuted'])
                if cid=='py-bind':
                    # A newly self-sealed receipt must not create a source witness.
                    forged=json.loads(qual.read_text());forged['roster']['rows'][0]['outcome']['value']=999;forged['seal']=sealed(forged)
                    qp=p/'forged.json';qp.write_bytes(canonical(forged)+b'\n')
                    _,err=call('assess',['--request',str(apath),'--qualification',str(qp),'--proof'],ok=False);self.assertEqual(err['reason'],'SCALAR_QUALIFICATION_REPLAY')
                # One source byte change invalidates exact source scope before native recheck.
                source.write_text(c['source']+'\n')
                _,err=call('verify',['--request',str(apath),'--qualification',str(qual),'--proof',str(proofpath)],ok=False);self.assertEqual(err['reason'],'SCALAR_SOURCE_DRIFT')
