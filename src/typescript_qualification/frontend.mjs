// A narrow raw-source control qualification, not a second general TS adapter.
// Same pinned syntax parser as Stage15. Only single return OR/equality/direct
// helper closures over one primitive string are admitted. No application eval.
import {parser,PARSER,sha,span,need} from './admission.mjs';
class Open extends Error {}
const admit=(ok,why)=>{if(!ok)throw new Open(why);};
const nameOK=x=>typeof x==='string'&&/^[A-Za-z_][A-Za-z0-9_]{0,95}$/.test(x)&&!['__proto__','constructor','prototype','arguments','eval'].includes(x);
export function inspect(raw,file,entry){
 need(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=262144,'TSQUAL_SOURCE_LIMIT');
 const source=raw.toString('utf8');need(Buffer.from(source).equals(raw),'TSQUAL_SOURCE_UTF8');
 const anchors={},open=(why,sites=[])=>({ok:false,reason:why,parserConfig:PARSER,execution:'AST_ONLY_NO_APPLICATION_EXECUTION',
  anchors,analysis:null,ir:null,parameter:null,tree:null,sourceRoster:{completeness:'OPEN_NO_SEMANTIC_ROSTER',branches:[],syntaxSites:sites}});
 const ts=parser();if(!ts)return open('typescript-parser-unavailable-or-unqualified');
 const ast=ts.createSourceFile(file,source,ts.ScriptTarget.ES2022,true,ts.ScriptKind.TS);
 if(ast.parseDiagnostics.length)return open('typescript-parse-error');
 const anchor=(id,node)=>{
  admit(!Object.hasOwn(anchors,id),'duplicate-source-anchor');
  const start=node.getStart(ast),end=node.getEnd();
  admit(start>=0&&end>start&&end<=source.length,'invalid-source-position');
  // TS AST positions are UTF-16 offsets, source identity is UTF-8 bytes.
  const from=Buffer.byteLength(source.slice(0,start)),to=Buffer.byteLength(source.slice(0,end));
  anchors[id]=span(raw,file,from,to);return id;
 };
 const bindings=new Map();
 function add(n,node){
  if(!n)return;
  if(ts.isIdentifier(n)){const b=bindings.get(n.text)??[];b.push(node);bindings.set(n.text,b);}
  else if(ts.isObjectBindingPattern(n)||ts.isArrayBindingPattern(n))
   for(const x of n.elements)if(ts.isBindingElement(x))add(x.name,node);
 }
 for(const st of ast.statements){
  if(ts.isVariableStatement(st))for(const d of st.declarationList.declarations)add(d.name,d);
  else if(ts.isImportDeclaration(st)){
   add(st.importClause?.name,st);const b=st.importClause?.namedBindings;
   if(b&&ts.isNamespaceImport(b))add(b.name,st);
   if(b&&ts.isNamedImports(b))for(const x of b.elements)add(x.name,st);
  }else add(st.name,st);
 }
 const named=name=>{const ns=bindings.get(name);admit(ns?.length===1,'unbound-or-ambiguous-declaration:'+name);return ns[0];};
 let selected=null,syntaxSites=[];
 try{
  selected=named(entry);
  if(ts.isFunctionDeclaration(selected))anchor('entry',selected);
  // The syntax census is an open diagnostic only. It is never a closed roster.
  function sites(node){
   if(syntaxSites.length>=128)return;
   if(ts.isReturnStatement(node)||ts.isThrowStatement(node)||ts.isCallExpression(node)||
    ts.isIfStatement(node)||ts.isConditionalExpression(node)||ts.isBinaryExpression(node)||ts.isPropertyAccessExpression(node)){
    const id='syntax'+syntaxSites.length;anchor(id,node);syntaxSites.push({kind:ts.SyntaxKind[node.kind],anchor:id});
   }
   ts.forEachChild(node,sites);
  }
  if(selected.body)sites(selected.body);
  const active=new Set(),consulted=new Set(),functions=[],functionNames=new Map();
  let domainType=null,domainDecl=null,domainValues=null,rootParam=null;
  function domain(p){
   admit(ts.isIdentifier(p.name)&&nameOK(p.name.text)&&p.type&&!p.initializer&&!p.questionToken&&!p.dotDotDotToken&&!p.modifiers?.length,
    'parameter-shape-not-closed');
   // Explicit primitive string admits any declared finite string points.
   if(p.type.kind===ts.SyntaxKind.StringKeyword)return {name:p.name.text,values:null};
   admit(ts.isTypeReferenceNode(p.type)&&!p.type.typeArguments&&ts.isIdentifier(p.type.typeName),'unsupported-parameter-type');
   const type=named(p.type.typeName.text);
   admit(ts.isTypeAliasDeclaration(type)&&!type.typeParameters&&ts.isIndexedAccessTypeNode(type.type),'unsupported-type-alias');
   const {objectType:indexed,indexType:key}=type.type;
   admit(ts.isLiteralTypeNode(key)&&ts.isStringLiteral(key.literal)&&ts.isIndexedAccessTypeNode(indexed)&&
    indexed.indexType.kind===ts.SyntaxKind.NumberKeyword&&ts.isTypeQueryNode(indexed.objectType)&&
    ts.isIdentifier(indexed.objectType.exprName),'unsupported-indexed-type');
   const decl=named(indexed.objectType.exprName.text);
   admit(ts.isVariableDeclaration(decl)&&Boolean(decl.parent.flags&ts.NodeFlags.Const)&&decl.initializer&&
    ts.isAsExpression(decl.initializer)&&decl.initializer.type.getText(ast)==='const'&&ts.isArrayLiteralExpression(decl.initializer.expression),
    'literal-finite-domain-required');
   const values=decl.initializer.expression.elements.map(e=>{
    admit(ts.isObjectLiteralExpression(e)&&e.properties.every(x=>ts.isPropertyAssignment(x)&&
      (ts.isIdentifier(x.name)||ts.isStringLiteral(x.name))),'literal-domain-row-required');
    const keys=e.properties.map(x=>x.name.text);
    admit(new Set(keys).size===keys.length,'duplicate-domain-row-property');
    const fields=e.properties.filter(x=>x.name.text===key.literal.text);
    admit(fields.length===1&&ts.isStringLiteral(fields[0].initializer),'literal-domain-field-required');
    return fields[0].initializer.text;
   });
   admit(values.length>0&&values.length<=256&&new Set(values).size===values.length,'unique-finite-domain-required');
   if(domainType===null){
    domainType=type;domainDecl=decl;domainValues=values;
    anchor('domainType',type);anchor('domainDecl',decl);
   }else admit(type===domainType&&decl===domainDecl,'multiple-distinct-domain-declarations');
   consulted.add(type);consulted.add(decl);
   return {name:p.name.text,values};
  }
  function lowerFunction(node,actual,ctx){
   admit(ts.isFunctionDeclaration(node)&&node.name&&nameOK(node.name.text)&&node.body&&!node.typeParameters&&!node.asteriskToken&&
    (node.modifiers??[]).every(x=>x.kind===ts.SyntaxKind.ExportKeyword),'ordinary-local-function-required');
   admit(!active.has(node)&&active.size<8&&functions.length<16,'recursive-or-oversize-call-closure');
   admit(node.parameters.length===1,'single-parameter-required');
   const p=domain(node.parameters[0]);
   if(actual)admit(!p.values||(actual.values&&actual.values.every(v=>p.values.includes(v))),'helper-argument-outside-domain');
   if(!actual)rootParam=p.name;
   if(!actual&&p.values===null)domainValues=null;
   const ret=node.body.statements[0];
   admit(node.body.statements.length===1&&ret&&ts.isReturnStatement(ret)&&ret.expression,'only-single-return-body-supported');
   admit(!node.type||node.type.kind===ts.SyntaxKind.BooleanKeyword||
    (ts.isTypePredicateNode(node.type)&&ts.isIdentifier(node.type.parameterName)&&node.type.parameterName.text===p.name&&!node.type.assertsModifier),
    'return-type-not-represented');
   if(!functionNames.has(node)){functionNames.set(node,node.name.text);functions.push(node);consulted.add(node);}
   active.add(node);
   const f={kind:'function',name:node.name.text,entry:ctx==='root'?'entry':anchor(ctx+'.entry',node),
    param:anchor(ctx+'.param',node.parameters[0]),returnAnchor:anchor(ctx+'.return',ret),body:null};
   function lowerExpr(n,id,depth=0){
    admit(depth<=32&&Object.keys(anchors).length<512,'expression-budget');
    if(ts.isParenthesizedExpression(n))return lowerExpr(n.expression,id,depth+1);
    if(ts.isBinaryExpression(n)&&n.operatorToken.kind===ts.SyntaxKind.BarBarToken)
     return {kind:'or',anchor:anchor(id,n),operator:anchor(id+'.op',n.operatorToken),
      left:lowerExpr(n.left,id+'.L',depth+1),right:lowerExpr(n.right,id+'.R',depth+1)};
    if(ts.isBinaryExpression(n)&&n.operatorToken.kind===ts.SyntaxKind.EqualsEqualsEqualsToken){
     admit(ts.isIdentifier(n.left)&&n.left.text===p.name&&ts.isStringLiteral(n.right),'strict-parameter-string-equality-required');
     return {kind:'eq',anchor:anchor(id,n),left:anchor(id+'.param',n.left),literal:anchor(id+'.literal',n.right),value:n.right.text};
    }
    if(ts.isCallExpression(n)){
     admit(!n.questionDotToken&&!n.typeArguments&&ts.isIdentifier(n.expression)&&n.expression.text!==p.name&&
      n.arguments.length===1&&ts.isIdentifier(n.arguments[0])&&n.arguments[0].text===p.name,'external-or-indirect-call');
     const callee=named(n.expression.text);
     return {kind:'call',anchor:anchor(id,n),callee:anchor(id+'.callee',n.expression),argument:anchor(id+'.arg',n.arguments[0]),
      helper:lowerFunction(callee,p,id+'.call')};
    }
    throw new Open('unsupported-expression:'+ts.SyntaxKind[n.kind]);
   }
   f.body=lowerExpr(ret.expression,ctx+'.expr');
   active.delete(node);return f;
  }
  const tree=lowerFunction(selected,null,'root');
  // Derive the BIL scalar expression from the qualified AST only; source-level
  // short circuit/ordered call boundaries are preserved separately.
  function ir(n){
   if(n.kind==='eq')return ['eq',['var',rootParam],['lit',n.value]];
   if(n.kind==='or')return ['or',ir(n.left),ir(n.right)];
   if(n.kind==='call')return ir(n.helper.body);
   throw Error('TSQUAL_AST_NODE_UNEXPECTED');
  }
  // Complete structural syntactic paths. Some may have no input in the caller
  // domain or be logically impossible; neither is silently removed.
  const ev=(kind,anchor,value)=>({kind,anchor,...(value===undefined?{}:{value})});
  const append=(path,...events)=>[...path,...events];
  function paths(n){
   let result;
   if(n.kind==='eq')result=[true,false].map(x=>({value:x,events:[ev('STRICT_STRING_EQUALITY',n.anchor,x)]}));
   else if(n.kind==='or'){
    result=paths(n.left).flatMap(l=>l.value?
     [{value:true,events:append(l.events,ev('OR_SHORT_CIRCUIT',n.operator,true))}]:
     paths(n.right).map(r=>({value:r.value,events:[...l.events,ev('OR_EVALUATE_RIGHT',n.operator,false),...r.events]})));
   }else if(n.kind==='call'){
    result=paths(n.helper.body).map(p=>({value:p.value,events:[ev('LOCAL_CALL_ENTER',n.anchor),ev('PARAMETER_BOUND',n.helper.param),
     ...p.events,ev('LOCAL_CALL_RETURN',n.helper.returnAnchor,p.value)]}));
   }else throw Error('TSQUAL_AST_PATH_UNEXPECTED');
   admit(result.length<=128,'control-path-budget');return result;
  }
  const branches=paths(tree.body).map((p,i)=>({id:'path'+i,returnValue:p.value,exitKind:'RETURN_TO_CALLER',
   events:[ev('PARAMETER_BOUND',tree.param),...p.events,ev('RETURN',tree.returnAnchor,p.value)]}));
  const sourceClosure=sha(functions.map(n=>n.getText(ast)).join('\n'));
  const sourceLines=[...consulted].map(n=>ast.getLineAndCharacterOfPosition(n.getStart(ast)).line+1).sort((a,b)=>a-b);
  return {ok:true,reason:null,parserConfig:PARSER,execution:'AST_ONLY_NO_APPLICATION_EXECUTION',anchors,parameter:rootParam,
   sourceDomain:domainValues,tree,ir:{params:[{name:rootParam,type:'string',...(domainValues===null?{}:{values:domainValues})}],
    result:'bool',expr:ir(tree.body),effects:[]},
   analysis:{externalEffects:[],isolatedFunctions:functions.map(n=>n.name.text),compileTool:{version:PARSER.version,sha256:PARSER.sha256},
    sourceClosure,receiver:null},sourceLines,
   sourceRoster:{completeness:'EXACT_CONDITIONAL_AST_PATH_ROSTER',branches,syntaxSites}};
 }catch(e){if(e instanceof Open)return open(e.message,syntaxSites);throw e;}
}
