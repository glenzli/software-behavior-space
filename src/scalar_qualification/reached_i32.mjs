// Additional domain obligation for the *existing* scalar IR. This traversal
// chooses only reached checks; all operand/return values come from native IR.
import {infer,normalizeIR,executeIR} from '../compile/ir.mjs';
export const I32_MIN=-2147483648,I32_MAX=2147483647;
export const fitsI32=v=>Number.isInteger(v)&&v>=I32_MIN&&v<=I32_MAX;
export const WIDTH_RULE='ALL_REACHED_SOURCE_EXPRESSION_INTEGERS_I32_V1';
export function checkReachedI32(t,env,prefix='CPP_SCALAR'){
 if(prefix!=='CPP_SCALAR'&&prefix!=='RUST_SCALAR')throw Error('SCALAR_I32_CONTRACT');
 const fields=t.ir.params,types=new Map(fields.map(p=>[p.name,p.type]));
 const args=Object.fromEntries(fields.map(p=>[p.name,env[p.name]]));
 const anchors=new Map(t.widthAnchors.map(a=>[a.path.join('.'),a.anchor]));
 const checks=[];
 function visit(e,path){
  const anchor=anchors.get(path.join('.'));if(!anchor)throw Error(prefix+'_WIDTH_ANCHOR');
  const op=e[0],child=i=>visit(e[i],[...path,i]);
  if(op!=='lit'&&op!=='var'){
   const first=child(1);if(first.kind!=='ok')return first;
   if(op==='if'){
    const selected=child(first.result===true?2:3);if(selected.kind!=='ok')return selected;
   }else if(op==='and'||op==='or'){
    if(first.result!==(op==='or')){const right=child(2);if(right.kind!=='ok')return right;}
   }else if(op!=='not'){
    const second=child(2);if(second.kind!=='ok')return second;
   }
  }
  const result=infer(e,types);const ir=normalizeIR({params:fields,result,expr:e,effects:[]});
  const r=executeIR(ir,args);
  if(r.kind!=='ok')return {kind:'unknown',reason:prefix+'_REACHED_VALUE_UNQUALIFIED',nativeReason:r.reason,anchor};
  if(result==='int'&&!fitsI32(r.result))return {kind:'unknown',reason:prefix+'_REACHED_INTEGER_OUTSIDE_I32',nativeReason:null,anchor,observedIRValue:r.result};
  checks.push({path,anchor,type:result,value:r.result});return r;
 }
 const r=visit(t.ir.expr,[]);return {...r,checks};
}
