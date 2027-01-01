import { instanceMethods } from './frontend.mjs';

const globals = { String, Number, Boolean, parseInt, parseFloat };
const namespaces = { Math, Number, String };
const maxString = 8192;
const maxEntries = 128;

export function pack(value, depth = 0, seen = new Map(), budget = { remaining: 4000 }) {
  if (--budget.remaining < 0) throw Error('result exceeds observation budget');
  if (depth > 12) throw Error('result has excessive depth');
  if (value === undefined) return { kind: 'undefined' };
  if (value === null) return { kind: 'null' };
  const type = typeof value;
  if (type === 'number') {
    if (Object.is(value, -0)) return { kind: 'number', value: '-0' };
    return { kind: 'number', value: Number.isFinite(value) ? value : String(value) };
  }
  if (type === 'boolean') return { kind: 'boolean', value };
  if (type === 'string' && value.length <= maxString) return { kind: 'string', value };
  if (type === 'object') {
    if (seen.has(value)) return { kind: 'reference', node: seen.get(value) };
    seen.set(value, seen.size);
  }
  if (Array.isArray(value) && value.length <= maxEntries) {
    return { kind: 'array', values: Array.from(value, item => pack(item, depth + 1, seen, budget)) };
  }
  if (type === 'object' && Object.prototype.toString.call(value) === '[object Object]') {
    const keys = Object.keys(value);
    if (keys.length > maxEntries) throw Error('result has too many fields');
    return { kind: 'record', fields: keys.map(key => [key, pack(value[key], depth + 1, seen, budget)]) };
  }
  throw Error('result outside finite observation domain');
}

export function unpack(value) {
  if (value.kind === 'undefined') return undefined;
  if (value.kind === 'null') return null;
  if (value.kind === 'number') return Number(value.value);
  if (value.kind === 'boolean' || value.kind === 'string') return value.value;
  throw Error('expected primitive argument');
}

export function conforms(input, params) {
  return input?.args?.length === params.length && params.every(({ domain }, index) => {
    const slot = input.args[index];
    return slot && domain.some(([kind, literal]) => kind === slot.kind
      || (kind === 'literal' && Object.is(unpack(slot), literal)));
  });
}

function primitive(value) {
  if (value === null || ['undefined', 'boolean', 'number', 'string'].includes(typeof value)) return value;
  throw Error('opaque coercion outside subset');
}

function bound(value) {
  if (typeof value === 'string' && value.length > maxString) throw Error('evaluation exceeds string budget');
  if (Array.isArray(value) && value.length > maxEntries) throw Error('evaluation exceeds array budget');
  return value;
}

const operators = {
  '===': (a, b) => a === b, '!==': (a, b) => a !== b,
  '==': (a, b) => a == b, '!=': (a, b) => a != b,
  '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b,
  '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b,
  '%': (a, b) => a % b, '**': (a, b) => a ** b, '|': (a, b) => a | b, '&': (a, b) => a & b,
  '^': (a, b) => a ^ b, '<<': (a, b) => a << b, '>>': (a, b) => a >> b, '>>>': (a, b) => a >>> b,
};
const unary = { '!': a => !a, '+': a => +a, '-': a => -a, '~': a => ~a };

function field(owner, key) {
  if (typeof owner === 'string' || Array.isArray(owner)) {
    if (key === 'length' || /^(0|[1-9][0-9]*)$/.test(key)) return owner[key];
    throw Error('unsupported primitive field');
  }
  if (owner && Object.getPrototypeOf(owner) === null) return owner[key];
  throw Error('unsupported property access');
}

function ownMethod(receiver, name, args) {
  const type = typeof receiver === 'string' ? 'string' : Array.isArray(receiver) ? 'array' : null;
  if (!type || !instanceMethods[type].includes(name)) throw Error('untyped call receiver');
  if (type === 'string' && (name === 'replace' || name === 'split')) {
    for (const [index, value] of args.entries()) {
      if (!(index === 0 && value instanceof RegExp)) primitive(value);
    }
  } else {
    for (const value of args) primitive(value);
  }
  if (type === 'array' && ['join', 'includes', 'indexOf'].includes(name)) {
    for (const item of receiver) primitive(item);
  }
  if (type === 'string' && name === 'replace' && args.some(value => typeof value === 'string' && value.length > 128)) {
    throw Error('replacement exceeds budget');
  }
  return bound(receiver[name](...args));
}

export function evaluate(definition, root, input) {
  const trace = [];
  const constants = new Map();
  const limit = 1400;
  function observe(...entry) {
    if (trace.length >= limit) throw Error('evaluation exceeds step budget');
    trace.push(entry);
  }
  function expressions(items, env) {
    return items.map(item => expression(item, env));
  }
  function expression(form, env) {
    const [tag, a, b, c] = form;
    if (tag === 'literal') {
      observe(tag, a);
      return bound(a);
    }
    if (tag === 'undefined') {
      observe(tag);
      return undefined;
    }
    if (tag === 'regex') {
      observe(tag, a, b);
      return new RegExp(a, b);
    }
    if (tag === 'local') {
      observe(tag, a);
      if (!env.has(a)) throw Error('unbound local ' + a);
      return env.get(a);
    }
    if (tag === 'constant') {
      observe(tag, a);
      if (!constants.has(a)) constants.set(a, expression(definition[a].value, env));
      return constants.get(a);
    }
    if (tag === 'array') {
      observe(tag, a.length);
      return expressions(a, env);
    }
    if (tag === 'object') {
      observe(tag, a.map(([key]) => key));
      const object = Object.create(null);
      for (const [key, child] of a) object[key] = expression(child, env);
      return object;
    }
    if (tag === 'unary') {
      observe(tag, a);
      const value = expression(b, env);
      return unary[a](a === '!' ? value : primitive(value));
    }
    if (tag === 'binary') {
      const left = expression(b, env);
      if (a === '&&' || a === '||' || a === '??') {
        const take = a === '&&' ? Boolean(left) : a === '||' ? !left : left == null;
        observe('short', a, take);
        return take ? expression(c, env) : left;
      }
      observe(tag, a);
      return bound(operators[a](primitive(left), primitive(expression(c, env))));
    }
    if (tag === 'choice') {
      const yes = Boolean(expression(a, env));
      observe(tag, yes);
      return expression(yes ? b : c, env);
    }
    if (tag === 'template') {
      observe(tag, a, b.map(([, literal]) => literal));
      let result = a;
      for (const [child, literal] of b) result = bound(result + String(primitive(expression(child, env))) + literal);
      return result;
    }
    if (tag === 'field') {
      observe(tag, b);
      return field(expression(a, env), b);
    }
    if (tag === 'call') return fn(a, expressions(b, env));
    if (tag === 'global') {
      observe(tag, a, b.length);
      return bound(globals[a](...expressions(b, env).map(primitive)));
    }
    if (tag === 'static') {
      observe(tag, a, b, c.length);
      return bound(namespaces[a][b](...expressions(c, env).map(primitive)));
    }
    if (tag === 'method') {
      observe(tag, b, c.length);
      const receiver = expression(a, env);
      return ownMethod(receiver, b, expressions(c, env));
    }
    throw Error('unknown expression');
  }
  function block(statements, earlier) {
    const env = new Map(earlier);
    for (const statement of statements) {
      const result = execute(statement, env);
      if (result) return result;
    }
    return null;
  }
  function execute(form, env) {
    const [tag, a, b, c] = form;
    if (tag === 'block') {
      observe(tag);
      return block(a, env);
    }
    if (tag === 'return') {
      observe(tag);
      return { value: expression(a, env) };
    }
    if (tag === 'locals') {
      for (const [name, expr] of a) {
        observe('bind', name);
        env.set(name, expression(expr, env));
      }
      return null;
    }
    if (tag === 'if') {
      const yes = Boolean(expression(a, env));
      observe(tag, yes);
      const selected = yes ? b : c;
      return selected ? execute(selected, env) : null;
    }
    throw Error('unknown statement');
  }
  function fn(name, args) {
    const env = new Map();
    const selected = definition[name];
    observe('call', name, args.length);
    for (const [index, parameter] of selected.params.entries()) {
      let value = args[index];
      const usesDefault = value === undefined && parameter.initial !== null;
      observe('param', parameter.name, usesDefault);
      if (usesDefault) value = expression(parameter.initial, env);
      env.set(parameter.name, value);
    }
    return block(selected.body, env)?.value;
  }

  const value = fn(root, input.args.map(unpack));
  return {
    path: { format: 'ts-closed-path/1', entries: trace },
    predicted: { kind: 'returned', return: pack(value), effects: [] },
  };
}
