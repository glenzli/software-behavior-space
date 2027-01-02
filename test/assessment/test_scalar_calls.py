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

    def test_bounded_languages_use_same_independent_consumer(self):
        # Existing independent ordinary source cases; no source function is run.
        # Both declared carriers are fixed before either requirement is applied.
        base_tools = {'src/scalar_qualification/compile.mjs', 'src/scalar_qualification/python_frontend.py',
                      'src/scalar_qualification/typescript_frontend.mjs', 'src/compile/ir.mjs', 'src/transfer/challenge.mjs'}
        profiles = (
            ('C++', 'cpp', 'short-circuit', 'ISOLATED_CPP20_CANONICAL_I32_BOOL_V1',
             'sbs.cpp-scalar-qualification/1', 'PINNED_CLANG_TYPED_SOURCE_AST',
             {'src/scalar_qualification/cpp_frontend.mjs', 'src/scalar_qualification/reached_i32.mjs'},
             os.environ.get('SBS_CPP_SCALAR_TEST_COMPILER')),
            ('Rust', 'rs', 'and-short-circuit', 'ISOLATED_RUST2024_CLOSED_I32_BOOL_V1',
             'sbs.rust-scalar-qualification/1', 'CLOSED_RUST_PRIMITIVE_GRAMMAR_AND_REAL_STABLE_RUSTC_ACCEPTANCE',
             {'src/scalar_qualification/rust_frontend.mjs', 'src/scalar_qualification/rust_toolchain_pin.json',
              'src/scalar_qualification/reached_i32.mjs'}, os.environ.get('SBS_RUST_SCALAR_TEST_COMPILER')),
        )
        requirements = [req('require exact bool return',['not',['eq',['read','outcome','type'],['lit','bool']]]),
                        req('forbid true return',['eq',['read','outcome','value'],['lit',True]])]
        oracle = [('UNKNOWN',{'PASS':4,'OPEN_SOURCE':1}),('UNSAT',{'PASS':3,'BAD':1,'OPEN_SOURCE':1})]
        for language, extension, cid, contract, format_, authority, extra_tools, compiler in profiles:
            with self.subTest(language=language), tempfile.TemporaryDirectory(prefix='sbs-bounded-scalar-test-') as d:
                self.assertTrue(compiler)
                fixtures = json.loads((ROOT/'test/fixtures'/('scalar_cpp_i32_cases.json' if language=='C++' else 'scalar_rust_i32_cases.json')).read_text())['cases']
                c = next(x for x in fixtures if x['id']==cid); p=Path(d); source=p/('sample.'+extension); source.write_text(c['source'])
                q={'format':'sbs.scalar-call-request/1','source':{'language':language,'file':source.name,'sha256':hashlib.sha256(source.read_bytes()).hexdigest()},
                   'entry':c['entry'],'caller':{'id':cid,'contract':contract,'params':c['params'],'points':c['points'],'returnType':c['returnType']}}
                qpath=p/'q.json';qpath.write_bytes(canonical(q));request={'format':'sbs.scalar-assessment-request/1','qualificationRequest':q,'requirements':requirements}
                apath=p/'request.json';apath.write_bytes(canonical(request));qual=p/'qualification.json';proofpath=p/'proof.json'
                def call(op,extra,ok=True,flag='--source-compiler'):
                    args=['python3','-B',str(ROOT/'scripts/sbs_current.py'),'scalar',op,'--workspace',str(p),*extra]
                    if flag is not None:args += [flag,compiler]
                    result=subprocess.run(args,cwd=ROOT,capture_output=True,timeout=30)
                    self.assertEqual(result.returncode,0 if ok else 2,(language,op,result.stdout,result.stderr))
                    if ok:self.assertEqual(result.stderr,b'')
                    return result.stdout,json.loads(result.stdout)
                # No compiler fallback: the existing route must preserve OPEN
                # for the full declared domain when required authority is absent.
                _,missing=call('qualify',['--source-request',str(qpath)],flag=None)
                self.assertEqual(missing['format'],format_);self.assertEqual(missing['frontendStatus'],'OPEN')
                self.assertEqual(len(missing['roster']['rows']),len(c['points']))
                self.assertTrue(all(r['status']=='OPEN' and r['completedClock'] is None for r in missing['roster']['rows']))
                _,err=call('qualify',['--source-request',str(qpath)],ok=False,flag='--typescript-parser')
                self.assertEqual(err['reason'],'SCALAR_PARSER_ARGUMENT')
                b,receipt=call('qualify',['--source-request',str(qpath)]);qual.write_bytes(b)
                self.assertEqual(receipt['format'],format_);self.assertEqual(receipt['seal'],sealed(receipt));self.assertEqual(receipt['frontendStatus'],'QUALIFIED_NARROW_SYNTAX')
                self.assertEqual(set(receipt['tools']),base_tools|extra_tools)
                for f,h in receipt['tools'].items():self.assertEqual(h,hashlib.sha256((ROOT/f).read_bytes()).hexdigest())
                self.assertEqual(receipt['roster']['declaredPoints'],c['points']);self.assertFalse(receipt['roster']['policyFiltered']);self.assertFalse(receipt['roster']['semanticRosterClosed'])
                expected=c['expected'];rows=receipt['roster']['rows'];self.assertEqual([r['params'] for r in rows],c['points'])
                self.assertEqual([r['outcome']['value'] if r['outcome'] else None for r in rows],expected)
                self.assertEqual([r['completedClock'] for r in rows],[None if x is None else 1 for x in expected])
                if language=='C++':self.assertEqual(receipt['parser']['kind'],'PINNED_CLANG_TYPED_JSON_AST')
                else:
                    self.assertTrue(receipt['parser']['sourceGrammar']['complete'])
                    self.assertEqual(receipt['parser']['compilerAcceptance']['kind'],'SAME_SOURCE_REAL_STABLE_RUSTC_ACCEPTANCE_ONLY_NOT_TYPED_SOURCE_AST')
                for row,record,value in zip(rows,receipt['records'],expected):
                    if value is None:
                        self.assertIsNone(record['outcome']);self.assertIsNone(record['journal']);self.assertIsNone(record['exit'])
                        for k in ('relationRef','journalRef','completedClock','outcome','branch'):self.assertIsNone(row[k],k)
                    else:
                        self.assertTrue(record['conditionalWidthChecks'])
                        width_ref=hashlib.sha256(canonical(record['conditionalWidthChecks'])).hexdigest()
                        self.assertEqual(row['widthChecksRef'],width_ref);self.assertEqual(record['widthChecksRef'],width_ref)
                        relation={k:row[k] for k in ('pointRef','qualificationRef','branch','outcome','journalRef','widthChecksRef')}
                        self.assertEqual(row['relationRef'],hashlib.sha256(canonical(relation)).hexdigest())
                b,proof=call('assess',['--request',str(apath),'--qualification',str(qual),'--proof']);proofpath.write_bytes(b)
                self.assertEqual(proof['seal'],sealed(proof));self.assertEqual(canonical(proof['sourceQualification']),canonical(receipt))
                self.assertEqual(canonical(proof['qualifiedRoster']),canonical(receipt['roster']))
                self.assertEqual(proof['typedScope']['sourceLanguage'],language);self.assertEqual(proof['typedScope']['callerContract'],contract)
                self.assertEqual(proof['typedScope']['sourceQualificationFormat'],format_);self.assertEqual(proof['typedScope']['sourceEvidenceRequired'],authority)
                self.assertEqual(proof['typedScope']['integerDomain'],[-2147483648,2147483647]);self.assertTrue(proof['typedScope']['sourceSyntaxQualified'])
                self.assertEqual(proof['typedScope']['qualificationReceiptSHA'],hashlib.sha256(qual.read_bytes()).hexdigest())
                self.assertTrue(proof['qualifierCheck']['checkedByIndependentReconstruction']);self.assertEqual(proof['qualifiedRosterRef'],hashlib.sha256(canonical(receipt['roster'])).hexdigest())
                _,report=call('verify',['--request',str(apath),'--qualification',str(qual),'--proof',str(proofpath)])
                self.assertEqual(report['format'],'sbs.scalar-assessment-report/1');self.assertTrue(report['currentReplayChecked']);self.assertTrue(report['checked'])
                self.assertEqual(report['typedScope'],proof['typedScope']);self.assertEqual(report['qualifiedRosterRef'],proof['qualifiedRosterRef']);self.assertEqual(report['qualificationReceiptRef'],hashlib.sha256(canonical(receipt)).hexdigest())
                self.assertEqual(report['qualificationRechecksInThisIssue'],1);self.assertEqual(report['rosterIngestsInThisIssue'],1);self.assertEqual(report['independentMonitorEvaluations'],2)
                self.assertEqual([(x['result']['primaryStatus'],x['result']['counts']) for x in report['requirements']],oracle)
                for result in report['requirements']:
                    classified=result['result']['classified'];self.assertEqual([r['params'] for r in classified],c['points']);self.assertEqual([r['pointRef'] for r in classified],[r['pointRef'] for r in rows])
                    self.assertEqual([r['outcome']['value'] if r['outcome'] else None for r in classified],expected)
                    for actual,row in zip(classified,rows):
                        self.assertEqual(actual['completedClock'],row['completedClock'])
                        if row['completedClock']==1:self.assertEqual(actual['rowRef'],row['relationRef'])
                self.assertEqual(report['actualRuntime'],'UNKNOWN');self.assertFalse(report['mayPromoteLive']);self.assertFalse(report['actualProbeExecuted'])
                # Foreign qualification formats cannot enter this contract.
                forged=json.loads(qual.read_text());forged['format']='sbs.rust-scalar-qualification/1' if language=='C++' else 'sbs.cpp-scalar-qualification/1';forged['seal']=sealed(forged)
                wrong=p/'wrong-format.json';wrong.write_bytes(canonical(forged)+b'\n')
                _,err=call('assess',['--request',str(apath),'--qualification',str(wrong),'--proof'],ok=False);self.assertEqual(err['reason'],'SCALAR_RECEIPT_SCOPE')
                if language=='C++':
                    # Re-sealing manipulated primitive width evidence cannot
                    # replace exact independent reconstruction.
                    forged=json.loads(qual.read_text());forged['records'][0]['conditionalWidthChecks']=[];forged['seal']=sealed(forged)
                    wrong=p/'wrong-width.json';wrong.write_bytes(canonical(forged)+b'\n')
                    _,err=call('assess',['--request',str(apath),'--qualification',str(wrong),'--proof'],ok=False);self.assertEqual(err['reason'],'SCALAR_QUALIFICATION_REPLAY')
                source.write_text(c['source']+'\n')
                _,err=call('verify',['--request',str(apath),'--qualification',str(qual),'--proof',str(proofpath)],ok=False);self.assertEqual(err['reason'],'SCALAR_SOURCE_DRIFT')
