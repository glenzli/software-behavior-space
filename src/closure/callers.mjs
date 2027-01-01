// Classify direct argument sites only. Caller reachability is a separate obligation.
import { sha256 } from '../../experiments/recognition/judge/slices.mjs';

function isSomeFilter(unit, fn, storage, job, candidate) {
  const { ts, symbol } = unit;
  if (!fn || !ts.isArrowFunction(fn) || fn.parameters.length || fn.modifiers?.length) return false;
  const call = fn.body;
  const prop = (node, name) => node && ts.isPropertyAccessExpression(node)
    && !ts.isOptionalChain(node) && node.name.text === name ? node.expression : null;
  const same = (node, origin) => !!(node && origin && ts.isIdentifier(node) && ts.isIdentifier(origin)
    && symbol(origin) && symbol(node) === symbol(origin));
  if (!ts.isCallExpression(call) || ts.isOptionalChain(call) || call.arguments.length !== 1
      || !same(prop(prop(call.expression, 'some'), 'current'), storage.name)) return false;
  const item = call.arguments[0];
  if (!ts.isArrowFunction(item) || item.modifiers?.length || item.parameters.length !== 1
      || item.parameters[0].initializer || item.parameters[0].dotDotDotToken) return false;
  const and = node => ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken;
  if (!and(item.body) || !and(item.body.left)) return false;
  const { left: { left: id, right: applying }, right: image } = item.body;
  const test = (node, field) => ts.isBinaryExpression(node)
    && node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken
    && same(prop(node.left, field), item.parameters[0].name);
  return test(id, 'id') && same(prop(id.right, 'id'), job)
    && test(applying, 'status') && ts.isStringLiteral(applying.right) && applying.right.text === 'applying'
    && test(image, 'candidate') && same(prop(image.right, 'candidate'), candidate);
}

export function inspectCallers(unit, hook) {
  const { ts, location, symbol, reactImport } = unit;
  const declarations = hook.body.statements.filter(ts.isVariableStatement).flatMap(s => [...s.declarationList.declarations]);
  function local(name) {
    const matches = declarations.filter(d => unit.constant(d) && d.name.text === name);
    if (matches.length !== 1 || !symbol(matches[0].name)) throw new Error('AMBIGUOUS_CALL_TARGET');
    return matches[0];
  }
  const target = local('promote').name;
  const jobs = local('liveJobs');
  const sites = [], outside = [], dependencies = [];
  for (const id of unit.visits) {
    if (id === target || !ts.isIdentifier(id) || id.text !== target.text || symbol(id) !== symbol(target)) continue;
    const call = id.parent;
    if (ts.isArrayLiteralExpression(call) && ts.isCallExpression(call.parent)
      && call.parent.arguments[1] === call && reactImport(call.parent.expression, 'useEffect')) {
      dependencies.push(location(id));
      continue;
    }
    if (!ts.isCallExpression(call) || call.expression !== id || ts.isOptionalChain(call)
      || !ts.isAwaitExpression(call.parent) || call.arguments.some(ts.isSpreadElement)
      || call.arguments.length < 2 || call.arguments.length > 4) {
      outside.push(location(id));
      continue;
    }
    const [job, candidate, auto, current] = call.arguments;
    if (auto && ![ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword].includes(auto.kind)) {
      outside.push(location(id));
      continue;
    }
    const evidence = !current ? 'ABSENT' : isSomeFilter(unit, current, jobs, job, candidate)
      ? 'PLAIN_SOME' : 'OPEN';
    const calls = current ? unit.visits.filter(n => ts.isCallExpression(n) && n.pos >= current.pos && n.end <= current.end)
      .map(n => ({ ...location(n), name: n.expression.getText(unit.ast) })) : [];
    sites.push({ ...location(call), sha256: sha256(call.getText(unit.ast)), automatic: auto?.kind === ts.SyntaxKind.TrueKeyword,
      evidence, calls });
  }
  return { sites, outside, dependencies, scope: 'Direct lexical calls only. No statement of reachability.' };
}
