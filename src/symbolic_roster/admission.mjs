import {readFileSync,statSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {sha,digest,same,need} from '../qualified_cut/admission.mjs';
import {check as checkPython} from '../python_qualification/certificate.mjs';
import {check as checkTS} from '../typescript_qualification/certificate.mjs';
export {sha,digest,same,need};
export const ROOT=resolve(fileURLToPath(new URL('../../',import.meta.url)));
export const PY='experiments/python-qualification/receipts/proof.json',TS='experiments/typescript-qualification/receipts/proof.json';
export const PINS={
 [PY]:'76c36fbf1bb2d8a6be2264dcb8cc71a9dc0daa56dc8cc9eee37112fab1252efc',
 [TS]:'e7a018673ec2d13f1cfa445a77ad3aa70606ab8cd07a12ee05a42fd16b9d0124',
 'src/python_qualification/admission.mjs':'d67a74b50cf7605dfd757a180d2936dba0572e21c511eac9c87a78ec839f18d0',
 'src/python_qualification/frontend.py':'1f85012618deb7ab54e5b5af009cb6f9a4ae832bf82d6eb3c7daab524d23f2bb',
 'src/python_qualification/compile.mjs':'04a10bc05aa5b1c9b7ea16915d8dd338d4b599256bdd5a5c4669db68719ea21a',
 'src/python_qualification/archive.mjs':'2386595060a7c82cb2b8b3d391a80404dedb571a65f9fb35e17a337ead227738',
 'src/python_qualification/certificate.mjs':'bdf0abc6c4784687c485de3c2726b9041e2ef87489c86407374fe9a156b5e5ce',
 'scripts/python_qualification.mjs':'8bdbfa7495595181327ae5dd7c0655fbc94ab6c9c1714e924b97cdfa2f324b8d',
 'src/typescript_qualification/admission.mjs':'595b0d7e06b9a76bfa9e70ad39fe74fb75799707930cf335a56561761117cb06',
 'src/typescript_qualification/frontend.mjs':'0e047b09c6218e5d71aa77fbfa2f5e5aff4440197b47dac6baa61fa1a66f8507',
 'src/typescript_qualification/compile.mjs':'2455bae080446aa188865aeac61c5bb17940b9d7e45af55dc502c730855d6963',
 'src/typescript_qualification/archive.mjs':'a38c76854365cb281eb255639ecbdae0a941b9e56774d5d114c770f084edf8a9',
 'src/typescript_qualification/certificate.mjs':'ff2194966e738959031d5df967d54f9556b47bd16643cdd85bfbbe106178ea9e',
 'scripts/typescript_qualification.mjs':'c807e10036a4419f610b1775658cd392a19896a1f0e1022b5b1f29cdc141f6d9',
 'src/compile/ir.mjs':'88579aa37087e1ddd178ef6465496ffebe90e9cfb517ac8fd57b8c456d7624b6',
 'src/qualified_cut/admission.mjs':'c6047cfbe870872c1b6d304313508a853f24bab76eefcd940e6b23611748bb8c',
 'src/transfer/challenge.mjs':'106f3ec7da43b766a65e3ff928ec9668c5abbb781c5648454cc2914920229719',
 'src/feedback/monitor.py':'ac763722f4f174e20f053c9e573d0e6dbc7b97c082aef0e62c1df82bfabc1ff4',
};
export function bytes(path,max=8*1024*1024){
 const p=join(ROOT,path),s=statSync(p);need(s.isFile()&&s.size<=max,'SYMROSTER_FILE_LIMIT');return readFileSync(p);
}
export function pin(path){
 need(Object.hasOwn(PINS,path),'SYMROSTER_UNKNOWN_PIN');const b=bytes(path);need(sha(b)===PINS[path],'SYMROSTER_INPUT_DRIFT: '+path);return b;
}
export function load(){
 for(const p of Object.keys(PINS))pin(p);
 const py=JSON.parse(pin(PY)),ts=JSON.parse(pin(TS));
 const p=checkPython(py),t=checkTS(ts);
 need(p.checked&&t.checked&&p.seal==='18440f5a27f8887302a2761eb6424ca0abbb2d63feebaad1fd6e8e18dd313721'&&
  t.seal==='e41d77ee0dcd50047e7aff9281fc0793f68c23aa4a64b06aeb416a7742e5498e'&&
  py.liveRuntime==='UNKNOWN'&&ts.liveRuntime==='UNKNOWN'&&py.mayPromoteLive===false&&ts.mayPromoteLive===false,
  'SYMROSTER_QUALIFIER_SCOPE');
 return [{language:'Python',receiptPath:PY,receipt:py},{language:'TypeScript',receiptPath:TS,receipt:ts}];
}
