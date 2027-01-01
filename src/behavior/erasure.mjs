import { execute } from './ir.mjs';
import { reachable, quotient } from '../contracts/quotient.mjs';
import { isDeepStrictEqual } from 'node:util';

// Signature supplied by the caller. Only booleans, optional opaque payloads
// and totally hidden non-null scalars are in this domain. No payload returns
// are observed. A successful check covers every substitution within a shape.
export function erase(program, schema, split) {
  return build(program, schema, split);
}

// Compare the full call closure. Source line shifts alone are irrelevant.
// The clients supply one fixed interpretation of fields and input types.
function definition(program, entry) {
  const body = new Map();
  function add(name) {
    if (body.has(name)) return;
    const m = program.methods[name];
    if (!m || m.unknown || !m.flow) throw Error('opaque method ' + name);
    body.set(name, [m.params, m.signature, m.code.map(({ line, ...op }) => op)]);
    for (const i of m.code) if (i.op === 'call') add(i.name);
  }
  add(entry);
  return body;
}

// Only a transition on an identical source shape may be reused. Every
// visited shape and observation is still rediscovered in the new closure.
export function prepareRefresh(original, signature) {
  // The previous version is prepared once, before seeing its successor.
  const oldProgram = structuredClone(original),
    schema = structuredClone(signature);
  const previous = erase(oldProgram, schema);
  if (previous.kind !== 'computed') throw Error(previous.reason);
  const graph = previous.graph;
  const prior = new Map(graph.states.map((s, i) => [JSON.stringify(s), graph.rows[i]]));
  const definitions = new Map(
    Object.entries(schema.actions).map(([op, name]) => [op, definition(oldProgram, name)]),
  );
  return (program) => {
    const same = new Set();
    if (program.owner === oldProgram.owner && program.format === oldProgram.format) {
      for (const [k, name] of Object.entries(schema.actions)) {
        try {
          if (isDeepStrictEqual(definition(program, name), definitions.get(k))) same.add(k);
        } catch {
          /* Re-evaluate opaque or new instructions. */
        }
      }
    }
    const changed = Object.keys(schema.actions).filter((k) => !same.has(k));
    function attempt(split) {
      const work = { reused: 0, evaluated: 0, views: 0 };
      const result = build(program, schema, split, { prior, same, graph, work });
      return { result, work };
    }
    const first = attempt();
    if (first.result.kind === 'computed' || !first.result.problem) return { ...first, changed };
    const { method, literal } = first.result.problem;
    const candidates = changed.filter((k) => schema.actions[k] === method);
    if (candidates.length !== 1 || !/^(0|[1-9][0-9]*)$/.test(literal)) return { ...first, changed };
    const split = { op: candidates[0], literal };
    return { ...attempt(split), changed, split, first };
  };
}

function build(program, { fields, actions, observe }, split, reuse) {
  const hidden = new Set(),
    except = Symbol('other'),
    fresh = () => {
      const x = Symbol();
      hidden.add(x);
      return x;
    };
  let problem;
  function inspect(method, pc, ins, args) {
    const i = args.findIndex((x) => hidden.has(x) || x === except);
    if (i < 0 || ['copy', 'move', 'call', 'present', 'return'].includes(ins.op)) return;
    // The only special partition supported here is a literal and its complement.
    // In the complement, JS identity with that literal is always false.
    if (['eq', 'ne'].includes(ins.op) && typeof ins.args[1 - i]?.v === 'string') {
      const literal = ins.args[1 - i].v;
      if (args[i] === except && split?.literal === literal) return;
      problem = { method, pc, line: ins.line, op: ins.op, literal };
    }
    throw Error('inspected hidden value in ' + method + ' at ' + pc + ' (' + ins.op + ')');
  }
  function shape(state) {
    if (Object.keys(state).length !== Object.keys(fields).length) throw Error('state schema mismatch');
    const result = {};
    for (const [slot, kind] of Object.entries(fields)) {
      const v = state[slot];
      if (v === undefined) throw Error('missing field ' + slot);
      if (kind === 'bit' && typeof v === 'boolean') result[slot] = v;
      else if (kind === 'option') result[slot] = v !== null;
      else if (kind === 'scalar' && v !== null) result[slot] = true;
      else throw Error('unsupported field ' + slot);
    }
    return result;
  }
  try {
    const graph = reachable(shape(program.initial), (s) => {
      const prior = reuse?.prior.get(JSON.stringify(s));
      if (reuse) reuse.work.views++;
      hidden.clear();
      const input = Object.fromEntries(
        Object.entries(s).map(([k, flag]) => [k, fields[k] === 'bit' ? flag : flag ? fresh() : null]),
      );
      const call = (name, args) => execute(program, input, name, args, undefined, inspect);
      const view = call(observe, []);
      if (
        view.kind !== 'computed' ||
        typeof view.out !== 'boolean' ||
        program.methods[observe].flow.writes.length
      )
        throw Error(view.reason ?? 'expected a pure bit observation');
      const edges = {};
      for (const [op, name] of Object.entries(actions)) {
        if (prior && reuse.same.has(op) && split?.op !== op) {
          reuse.work.reused++;
          const e = prior.edges[op];
          if (e) edges[op] = { out: null, to: reuse.graph.states[e.to] };
          continue;
        }
        const arity = program.methods[name]?.params?.length;
        if (arity !== 0 && arity !== 1) throw Error('unsupported arity ' + name);
        const groups =
          split && op === split.op && arity === 1
            ? [
                [op, [except]],
                [op + '=', [split.literal]],
              ]
            : [[op, arity ? [fresh()] : []]];
        for (const [label, args] of groups) {
          if (reuse) reuse.work.evaluated++;
          const result = call(name, args);
          if (result.kind === 'unknown') throw Error(result.reason);
          if (result.kind === 'rejected') continue;
          if (Object.hasOwn(edges, label)) throw Error('ambiguous partition');
          edges[label] = { out: null, to: shape(result.state) };
        }
      }
      return { value: view.out, edges };
    });
    return { kind: 'computed', graph, quotient: quotient(graph) };
  } catch (e) {
    return { kind: 'unknown', reason: e.message, ...(problem ? { problem } : {}) };
  }
}
