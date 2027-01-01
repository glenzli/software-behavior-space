import {snapshot,parseAll,graph,overlay,qualify,serialGraph,semanticKeys,sha,digest} from './frontend.mjs';
const texts=snapshot(),base=parseAll(texts),g=graph(base),q=qualify(g),variants={};
for(const facet of ['limit','png_multiplier','comment','unknown_alias','unknown_control']){
 const o=overlay(texts,g,facet),p=parseAll(o.texts,base.map),x=graph(p);
 try{variants[facet]={change:o.change,parsedFiles:p.parsed,reusedFiles:p.reused,qualify:qualify(x),semanticKeys:semanticKeys(x,qualify(x)),graph:serialGraph(x)}}
 catch(e){variants[facet]={change:o.change,parsedFiles:p.parsed,reusedFiles:p.reused,unknown:e.message,graph:serialGraph(x)}}
}
console.log(JSON.stringify({files:[...texts].map(([f,t])=>({file:f,sha256:sha(t)})),baseParsed:base.parsed,baseGraph:serialGraph(g),baseQualification:q,baseSemanticKeys:semanticKeys(g,q),variants},null,2));
