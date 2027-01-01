import { types } from 'node:util';
import { Refusal, fingerprint, format, identifier, need, validFile } from './common.mjs';

const digest = /^[a-f0-9]{64}$/;
const startsWith = String.prototype.startsWith;
const scalar = value => typeof value === 'string' || typeof value === 'boolean';

function jsonData(value, budget, depth = 0) {
  need(--budget.left >= 0 && depth <= 192, 'IR 的结构超出离线核对预算');
  if (value === null || typeof value === 'boolean' || Number.isSafeInteger(value)) return value;
  if (typeof value === 'string') {
    budget.text -= value.length;
    need(budget.text >= 0, 'IR 的字符串超出离线核对预算');
    return value;
  }
  need(value && typeof value === 'object' && !types.isProxy(value), 'IR 须由显式 JSON 数据构成');
  function member(name) {
    const field = Object.getOwnPropertyDescriptor(value, name);
    need(field && Object.hasOwn(field, 'value'), 'IR 含空位或访问器');
    return jsonData(field.value, budget, depth + 1);
  }
  if (Array.isArray(value)) {
    const length = Object.getOwnPropertyDescriptor(value, 'length').value;
    need(length <= 8192 && Reflect.ownKeys(value).length === length + 1, 'IR 数组不是有界稠密数据');
    return Array.from({ length }, (_, index) => member(String(index)));
  }
  need([Object.prototype, null].includes(Object.getPrototypeOf(value)), 'IR 对象必须是普通 JSON 记录');
  const keys = Reflect.ownKeys(value);
  need(keys.length <= 32 && keys.every(key => typeof key === 'string' && key.length <= 512), 'IR 字段异常');
  return Object.fromEntries(keys.map(name => [name, member(name)]));
}

function fields(value, keys) {
  need(value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(name => Object.hasOwn(value, name)), 'IR 字段形状无效');
}

function validateBody(body, program, arity) {
  need(Array.isArray(body), 'IR 表达式须为显式操作');
  const [op, left, right] = body;
  switch (op) {
    case 'arg':
      need(body.length === 2 && Number.isInteger(left) && left >= 0 && left < arity, 'IR 实参索引越界');
      break;
    case 'lit':
      need(body.length === 2 && scalar(left), 'IR 只支持字符串或布尔字面量');
      break;
    case 'const':
      need(body.length === 2 && program.get(left)?.kind === 'const', 'IR 常量绑定未获核对');
      break;
    case 'opaque':
      need(body.length === 2 && typeof left === 'string' && left.length > 0 && left.length <= 512,
        'IR 未给出拒答原因');
      break;
    case 'call': {
      const fn = program.get(left);
      need(body.length === 3 && fn?.kind === 'function' && Array.isArray(right) && right.length === fn.params.length,
        'IR 函数目标或参数不符');
      for (const parameter of right) validateBody(parameter, program, arity);
      break;
    }
    case 'not':
      need(body.length === 2, 'IR 否定参数不符');
      validateBody(left, program, arity);
      break;
    case 'and':
    case 'or':
    case 'eq':
    case 'startsWith':
      need(body.length === 3, 'IR 二元操作参数不符');
      validateBody(left, program, arity);
      validateBody(right, program, arity);
      if (op === 'startsWith') need(right[0] === 'const' || right[0] === 'lit' && typeof right[1] === 'string',
        'IR 前缀不是字符串常量');
      break;
    default:
      throw new Refusal('IR 含未声明操作');
  }
}

function prepare(raw) {
  const value = jsonData(raw, { left: 32_768, text: 2_000_000 });
  need(value?.format === format, '未识别的静态 IR 格式');
  if (value.kind === 'unknown') {
    fields(value, ['format', 'kind', 'reason']);
    need(typeof value.reason === 'string' && value.reason.length > 0 && value.reason.length <= 512,
      '静态拒答须有理由');
    throw new Refusal(value.reason);
  }
  fields(value, ['format', 'kind', 'entry', 'declarations']);
  need(value.kind === 'ok' && typeof value.entry === 'string' && Array.isArray(value.declarations)
    && value.declarations.length > 0 && value.declarations.length <= 256, 'IR 声明表无效');
  const declarations = new Map();
  for (const row of value.declarations) {
    const shared = ['id', 'file', 'name', 'line', 'syntaxSha256', 'fingerprint', 'kind'];
    need(row?.kind === 'const' || row?.kind === 'function', 'IR 声明类型无效');
    fields(row, row.kind === 'const' ? [...shared, 'value'] : [...shared, 'params', 'body']);
    need(validFile(row.file) && typeof row.name === 'string' && identifier.test(row.name)
      && row.id === row.file + '#' + row.name && !declarations.has(row.id)
      && Number.isSafeInteger(row.line) && row.line > 0
      && typeof row.syntaxSha256 === 'string' && digest.test(row.syntaxSha256)
      && row.fingerprint === fingerprint(row), 'IR 声明指纹或来源不符');
    if (row.kind === 'const') need(typeof row.value === 'string', 'IR 常量须为字符串');
    else need(Array.isArray(row.params) && row.params.length <= 16 && new Set(row.params).size === row.params.length
      && row.params.every(name => typeof name === 'string' && identifier.test(name)), 'IR 函数参数声明无效');
    declarations.set(row.id, row);
  }
  for (const declaration of declarations.values()) {
    if (declaration.kind === 'function') validateBody(declaration.body, declarations, declaration.params.length);
  }
  const entry = declarations.get(value.entry);
  need(entry?.kind === 'function' && entry.params.length === 3, 'IR 入口须为三实参布尔函数');
  return { entry, declarations };
}

function entryArguments(args) {
  need(!types.isProxy(args) && Array.isArray(args) && Object.getOwnPropertyDescriptor(args, 'length').value === 3,
    '入口需要三个原始实参');
  return ['string', 'string', 'boolean'].map((type, index) => {
    const field = Object.getOwnPropertyDescriptor(args, String(index));
    need(field && Object.hasOwn(field, 'value') && typeof field.value === type,
      '入口实参须为自有的两个字符串和一个布尔值');
    return field.value;
  });
}

function boolean(value) {
  need(typeof value === 'boolean', '布尔表达式出现未支持的隐式转换');
  return value;
}

export function evaluate(ir, args) {
  const reads = new Set();
  const trace = [];
  try {
    const argumentsList = entryArguments(args);
    const { entry, declarations } = prepare(ir);
    const active = new Set();
    let remaining = 16_384;

    function touch(row) {
      reads.add(row.id + '@' + row.fingerprint);
      return row;
    }

    function atom(declaration, address, op, value) {
      trace.push({ site: declaration.id + ':' + address, op, value });
      return value;
    }

    function invoke(declaration, params) {
      need(!active.has(declaration.id) && active.size < 64, '递归或过深调用超出受检片段');
      active.add(declaration.id);
      try {
        return boolean(interpret(declaration, declaration.body, params, 'return'));
      } finally {
        active.delete(declaration.id);
      }
    }

    function interpret(declaration, term, params, address) {
      need(--remaining >= 0, '静态求值步数超出范围');
      const [op, left, right] = term;
      const child = (item, index) => interpret(declaration, item, params, address + '.' + index);
      const note = result => atom(declaration, address, op, result);
      switch (op) {
        case 'lit': return typeof left === 'boolean' ? note(left) : left;
        case 'arg': return typeof params[left] === 'boolean' ? note(params[left]) : params[left];
        case 'const': return touch(declarations.get(left)).value;
        case 'not': return !boolean(child(left, 0));
        case 'and': return boolean(child(left, 0)) && boolean(child(right, 1));
        case 'or': return boolean(child(left, 0)) || boolean(child(right, 1));
        case 'eq': return note(child(left, 0) === child(right, 1));
        case 'startsWith': {
          const value = child(left, 0), prefix = child(right, 1);
          need(typeof value === 'string' && typeof prefix === 'string', 'startsWith 只支持原始字符串');
          return note(Reflect.apply(startsWith, value, [prefix]));
        }
        case 'call': {
          const fn = touch(declarations.get(left));
          return invoke(fn, right.map((value, index) => child(value, index)));
        }
        case 'opaque': throw new Refusal(left);
        default: throw new Refusal('IR 操作未获核对');
      }
    }

    const value = invoke(touch(entry), argumentsList);
    return { kind: 'known', value, reads: [...reads], trace };
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    return { kind: 'unknown', reason: error.message, reads: [...reads], trace };
  }
}
