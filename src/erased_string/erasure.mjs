// Independent source-shape validation for a DIFFERENT, explicit abstract
// type-erased isolated call contract. No execution/emission: only this checked
// grammar has the stated semantics, under the admitted assumptions.
import {same,need,span,FILE,PARSER} from './admission.mjs';
const forbidden=new Set(['__proto__','constructor','prototype','arguments','eval']);
const validName=x=>typeof x==='string'&&/^[A-Za-z_][A-Za-z0-9_]*$/.test(x)&&!forbidden.has(x);
export const SORT='EXACT_PRIMITIVE_STRING_CODE_UNITS';
export function units(s){
 need(typeof s==='string','ERASEDSTR_PRIMITIVE_STRING_REQUIRED');
 return Array.from({length:s.length},(_,i)=>s.charCodeAt(i));
}
export function validUnits(a){
 if(!Array.isArray(a)||Object.keys(a).length!==a.length)return false;
 for(let i=0;i<a.length;i++)if(!Object.hasOwn(a,i)||!Number.isInteger(a[i])||Object.is(a[i],-0)||a[i]<0||a[i]>65535)return false;
 return true;
}
export function value(a){
 need(validUnits(a),'ERASEDSTR_CODE_UNITS');
 return {sort:SORT,units:a};
}
export function equalUnits(a,b){
 need(validUnits(a)&&validUnits(b),'ERASEDSTR_CODE_UNITS');
 return a.length===b.length&&a.every((u,i)=>u===b[i]);
}
export function verifyErasedSource(D){
 const {ts,ast,raw,text,r}=D,oldTree=r.frontend.tree,oldAnchors=r.anchors;
 const declarations=new Map(),selected=[],leaves=[],structure=[],active=new Set();
 function add(name,node){
  if(!name)return;
  if(ts.isIdentifier(name)){
   const a=declarations.get(name.text)??[];a.push(node);declarations.set(name.text,a);
  }else if(ts.isObjectBindingPattern(name)||ts.isArrayBindingPattern(name))
   for(const x of name.elements)if(ts.isBindingElement(x))add(x.name,node);
 }
 for(const st of ast.statements){
  // Exact archived source contains only these surface declarations. Others
  // are neither assumed safe nor executed as part of this isolated definition.
  need(ts.isFunctionDeclaration(st)||ts.isVariableStatement(st)||ts.isTypeAliasDeclaration(st)||ts.isImportDeclaration(st),
   'ERASEDSTR_UNSUPPORTED_TOP_LEVEL_SURFACE');
  if(ts.isVariableStatement(st))for(const d of st.declarationList.declarations)add(d.name,d);
  else if(ts.isImportDeclaration(st)){
   add(st.importClause?.name,st);const b=st.importClause?.namedBindings;
   if(b&&ts.isNamespaceImport(b))add(b.name,st);
   if(b&&ts.isNamedImports(b))for(const x of b.elements)add(x.name,st);
  }else add(st.name,st);
 }
 function named(name){
  const xs=declarations.get(name);need(validName(name)&&xs?.length===1,'ERASEDSTR_UNIQUE_DECLARATION');return xs[0];
 }
 const type=named('Tool');
 need(ts.isTypeAliasDeclaration(type)&&!type.typeParameters&&ts.isIndexedAccessTypeNode(type.type),'ERASEDSTR_TYPE_ONLY_ALIAS');
 function anchored(id,node){
  const start=Buffer.byteLength(text.slice(0,node.getStart(ast))),end=Buffer.byteLength(text.slice(0,node.getEnd()));
  const a=span(raw,FILE,start,end);
  need(oldAnchors[id]&&same(a,oldAnchors[id]),'ERASEDSTR_SOURCE_ANCHOR: '+id);return a.ref;
 }
 function freshSpan(n){
  return span(raw,FILE,Buffer.byteLength(text.slice(0,n.getStart(ast))),Buffer.byteLength(text.slice(0,n.getEnd())));
 }
 function f(node,t){
  need(t.kind==='function'&&ts.isFunctionDeclaration(node)&&node.name?.text===t.name&&node.name&&node.body&&
   !node.typeParameters&&!node.asteriskToken&&(node.modifiers??[]).every(m=>m.kind===ts.SyntaxKind.ExportKeyword)&&
   node.parameters.length===1&&!active.has(node)&&active.size<8,'ERASEDSTR_ORDINARY_FUNCTION');
  const p=node.parameters[0];
  need(ts.isIdentifier(p.name)&&validName(p.name.text)&&!p.questionToken&&!p.dotDotDotToken&&!p.initializer&&!p.modifiers?.length&&
   p.type&&ts.isTypeReferenceNode(p.type)&&!p.type.typeArguments&&ts.isIdentifier(p.type.typeName)&&
   p.type.typeName.text==='Tool'&&named('Tool')===type,'ERASEDSTR_TYPE_ERASURE_PARAMETER');
  // The helper type predicate is type-only, NOT a runtime guard on x.
  if(node.type){
   need(ts.isTypePredicateNode(node.type)&&!node.type.assertsModifier&&ts.isIdentifier(node.type.parameterName)&&
    node.type.parameterName.text===p.name.text&&node.type.type&&ts.isUnionTypeNode(node.type.type)&&
    node.type.type.types.every(n=>ts.isLiteralTypeNode(n)&&ts.isStringLiteral(n.literal)),'ERASEDSTR_TYPE_ERASURE_RETURN');
  }
  const ret=node.body.statements[0];
  need(node.body.statements.length===1&&ret&&ts.isReturnStatement(ret)&&ret.expression,'ERASEDSTR_SINGLE_RETURN');
  const entry=anchored(t.entry,node),param=anchored(t.param,p),retRef=anchored(t.returnAnchor,ret);
  selected.push({name:t.name,entry,param,returnAnchor:retRef,typeAnnotation:freshSpan(p.type),returnTypeAnnotation:node.type?freshSpan(node.type):null,
   parameterName:p.name.text,erasureRule:'ordinary type-only annotation removed; parameter binding still direct same primitive value'});
  active.add(node);
  function expr(n,t_,depth=0){
   need(depth<=32,'ERASEDSTR_AST_DEPTH');
   if(ts.isParenthesizedExpression(n))return expr(n.expression,t_,depth+1);
   const leafStart=leaves.length+1,anchor=anchored(t_.anchor,n);
   if(t_.kind==='eq'){
    need(ts.isBinaryExpression(n)&&n.operatorToken.kind===ts.SyntaxKind.EqualsEqualsEqualsToken&&
     ts.isIdentifier(n.left)&&n.left.text===p.name.text&&ts.isStringLiteral(n.right)&&
     n.right.text===t_.value&&/^[a-z]+$/.test(n.right.text)&&n.right.getText(ast)==="'"+n.right.text+"'",
     'ERASEDSTR_STRICT_EQUALITY_AST');
    const literalUnits=units(n.right.text);
    const leaf={rank:leafStart,anchor,paramSource:anchored(t_.left,n.left),literalSource:anchored(t_.literal,n.right),
     codeUnits:literalUnits,rule:'exact primitive string UTF16 code-unit equality; no coercion or normalization'};
    leaves.push(leaf);structure.push({kind:'eq',anchor,lo:leafStart,hi:leafStart});
   }else if(t_.kind==='or'){
    need(ts.isBinaryExpression(n)&&n.operatorToken.kind===ts.SyntaxKind.BarBarToken,'ERASEDSTR_OR_AST');
    const op=anchored(t_.operator,n.operatorToken);
    expr(n.left,t_.left,depth+1);const split=leaves.length;
    expr(n.right,t_.right,depth+1);
    structure.push({kind:'or',anchor,operator:op,lo:leafStart,leftHi:split,hi:leaves.length,
     rule:'left true skips right; otherwise evaluates right'});
   }else if(t_.kind==='call'){
    need(ts.isCallExpression(n)&&!n.questionDotToken&&!n.typeArguments&&ts.isIdentifier(n.expression)&&
     n.expression.text===t_.helper.name&&n.expression.text!==p.name.text&&n.arguments.length===1&&
     ts.isIdentifier(n.arguments[0])&&n.arguments[0].text===p.name.text,'ERASEDSTR_DIRECT_SAME_ARGUMENT');
    const helper=named(n.expression.text);
    f(helper,t_.helper);
    structure.push({kind:'call',anchor,callee:anchored(t_.callee,n.expression),argument:anchored(t_.argument,n.arguments[0]),
     definition:oldAnchors[t_.helper.entry].ref,lo:leafStart,hi:leaves.length,
     rule:'same exact primitive x, same immutable isolated binding, ordinary inner completion, not an external step'});
   }else throw Error('ERASEDSTR_UNSUPPORTED_EXPRESSION');
  }
  expr(ret.expression,t.body);
  active.delete(node);
 }
 f(named(r.request.entry),oldTree);
 need(selected.length===2&&same(selected.map(x=>x.name),['isSelectionTool','isImageSelectionTool'])&&
  leaves.length===5&&structure.filter(x=>x.kind==='or').length===4&&structure.filter(x=>x.kind==='call').length===1&&
  same(leaves.map(l=>l.codeUnits),D.tape.literals.map(units)),'ERASEDSTR_CLOSURE_ROSTER');
 const domainAlias=freshSpan(type);need(domainAlias.ref===oldAnchors.domainType.ref,'ERASEDSTR_TYPE_ALIAS_BINDING');
 return {status:'QUALIFIED_ABSTRACT_ERASED_BODY_GRAMMAR',parserConfig:PARSER,selected,domainAlias,leaves,structure,
  sourceScopeNote:'Tool indexed type syntax is independently pinned by old qualifier. New contract intentionally erases that restriction for selected declarations only.',
  grammar:'one ordinary isolated parameter, single return, strict primitive string equality literals, boolean short-circuit OR, direct same-argument local helper; no other runtime constructs',
  externalEffects:'NONE_IN_THIS_ERASED_BODY_GRAMMAR_UNDER_SUCCESS_AND_CLEAN_BINDING_ASSUMPTIONS',
  typedSourceQualificationUnchanged:true,execution:'AST_ONLY_NO_APPLICATION_EXECUTION_OR_TRANSPILE'};
}
