// Narrow source qualifier and optional archived calibration, not a live runner.
import {bounded} from '../src/raii_release/admission.mjs';
import {issue,check} from '../src/raii_release/certificate.mjs';
import {issueHistory,checkHistory} from '../src/raii_release/history.mjs';
try{
 const a=process.argv.slice(2);let result;
 if(a.length===1&&a[0]==='--issue')result=issue();
 else if(a.length===2&&a[0]==='--check')result=check(JSON.parse(bounded(a[1],8388608)));
 else if(a.length===1&&a[0]==='--history-issue')result=issueHistory();
 else if(a.length===2&&a[0]==='--history-check')result=checkHistory(JSON.parse(bounded(a[1],8388608)));
 else if(a[0]==='--source'&&(a.length===3||a.length===5&&a[3]==='--check')){
  const raw=bounded(a[1],65536),test=bounded(a[2],65536);
  result=a.length===3?issue(raw,test):check(JSON.parse(bounded(a[4],8388608)),raw,test);
 }else throw Error('Use --issue, --check proof.json, --source header.hpp test.cpp [--check proof.json], --history-issue or --history-check calibration.json');
 console.log(JSON.stringify(result));
}catch(e){console.error(e.message);process.exitCode=1;}
