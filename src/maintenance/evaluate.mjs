import { readFileSync } from 'node:fs';
import { jsonDigest } from '../transfer/challenge.mjs';

export const interpreter = Object.freeze({
  semantic: 'sbs.kleene-short-circuit/1',
  sha256: jsonDigest(['ir.mjs', 'evaluate.mjs'].map((name) => readFileSync(new URL(name, import.meta.url), 'utf8'))),
});

export function sourceBinding(program, name) {
  const { fingerprint, file, line, fileSha256 } = program.facts.get(name);
  return { name, fingerprint, file, line, fileSha256 };
}

function outcome(domain, post) {
  if (domain === false) return 'outside';
  if (domain === null) return 'unknown-domain';
  if (post === null) return 'unknown-post';
  return post ? 'safe' : 'bad';
}

export function evaluateCell(program, { claim, inputs }) {
  const reads = [];
  let visits = 0;

  function evalExpr(node) {
    visits++;
    if (node === null || typeof node === 'boolean') return node;
    if (typeof node === 'string') {
      const name = node.slice(1);
      if (node[0] === '$') return inputs[name];
      reads.push(sourceBinding(program, name));
      return evalExpr(program.facts.get(name).expr);
    }
    const [op, ...arguments_] = node;
    if (op === 'not') {
      const result = evalExpr(arguments_[0]);
      return result === null ? null : !result;
    }
    const short = op === 'or';
    let unknown = false;
    for (const child of arguments_) {
      const result = evalExpr(child);
      if (result === short) return short;
      if (result === null) unknown = true;
    }
    return unknown ? null : !short;
  }

  const domain = evalExpr(claim.when);
  const post = domain === true ? evalExpr(claim.ensure) : null;
  return { claim: claim.id, query: claim.signature, inputs, domain, post, outcome: outcome(domain, post), reads, visits };
}

// Independent stack interpreter used by the cold oracle and imported certificate replay.
export function referenceCell(program, { claim, inputs }) {
  const reads = [];
  let visits = 0;

  function reduce(root) {
    const stack = [];
    let node = root;
    let hasValue = false;
    let value;
    for (;;) {
      if (!hasValue) {
        visits++;
        if (typeof node === 'string' && node.startsWith('@')) {
          const name = node.slice(1);
          reads.push(sourceBinding(program, name));
          node = program.facts.get(name).expr;
          continue;
        }
        if (Array.isArray(node) && node.length > 1) {
          stack.push({ node, next: 2, unknown: false });
          node = node[1];
          continue;
        }
        if (Array.isArray(node)) value = node[0] === 'and';
        else if (typeof node === 'string') value = inputs[node.slice(1)];
        else value = node;
        hasValue = true;
      }
      if (stack.length === 0) return value;
      const frame = stack.at(-1);
      const op = frame.node[0];
      if (op === 'not') {
        if (value !== null) value = !value;
        stack.pop();
      } else if ((op === 'and' && value === false) || (op === 'or' && value === true)) {
        stack.pop();
      } else {
        frame.unknown ||= value === null;
        if (frame.next === frame.node.length) {
          value = frame.unknown ? null : op === 'and';
          stack.pop();
        } else {
          node = frame.node[frame.next++];
          hasValue = false;
        }
      }
    }
  }

  const domain = reduce(claim.when);
  const post = domain === true ? reduce(claim.ensure) : null;
  const status = domain === false ? 'outside' : domain === null ? 'unknown-domain'
    : post === null ? 'unknown-post' : post ? 'safe' : 'bad';
  return { claim: claim.id, query: claim.signature, inputs, domain, post, outcome: status, reads, visits };
}
