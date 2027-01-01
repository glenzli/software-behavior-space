import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join } from 'node:path';
import { lowPriority, parseFile, toolchain } from './parser.mjs';

const narrow = Object.freeze({
  i8: [-128, 127], u8: [0, 255], i16: [-32768, 32767], u16: [0, 65535],
  i32: [-2147483648, 2147483647], u32: [0, 4294967295],
});
const integer = (type) => Object.hasOwn(narrow, type);
const scalar = (type) => type === 'bool' || integer(type);
const scalarIR = (type) => integer(type) ? 'int' : type;
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const literal = (type, value) => ({
  type, expr: ['lit', value], bounds: type === 'bool' ? null : [BigInt(value), BigInt(value)], value,
});
const boolean = (op, ...values) => ({ type: 'bool', expr: [op, ...values.map(({ expr }) => expr)], bounds: null });
const loaded = new Map();
const runners = new Map();

function insist(test, message) {
  if (!test) throw Error(message);
}

function validSource(path) {
  return typeof path === 'string' && path.split('/').every((part) => part && part !== '.' && part !== '..'
    && /^[A-Za-z0-9_.-]+$/.test(part));
}

const harmless = (attrs) => attrs.every((attr) => attr === 'doc');

function closedBindings(ast) {
  const imported = ast.imports.flatMap(({ aliases }) => aliases.map(({ alias }) => alias));
  insist(!ast.itemMacros.length && !imported.includes('*'), '模块宏或通配导入可能改变静态绑定');
  insist(![...ast.typeBindings, ...imported].some(scalar), '源模块重新声明了标量类型名');
}

function git(repo, args, work) {
  return execFileSync('git', ['--no-replace-objects', '-C', repo, ...args], {
    cwd: work, env: { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1',
      GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' }, timeout: 10_000, maxBuffer: 8 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function treeEntry(repo, revision, path, work) {
  const entries = git(repo, ['ls-tree', '-z', '--full-tree', revision, '--', path], work).toString().split('\0').filter(Boolean);
  insist(entries.length <= 1, '固定源码路径不是唯一树项');
  if (!entries.length) return null;
  const [info, name] = entries[0].split('\t');
  const [mode, kind] = info.split(' ');
  insist(name === path, '固定源码树项路径不一致');
  return { mode, kind };
}

function checkedLiteral(value, type) {
  insist(integer(type), '不支持该整数类型 ' + type);
  const [min, max] = narrow[type].map(BigInt);
  insist(value >= min && value <= max, '整数文字超出 ' + type);
  return literal(type, Number(value));
}

function typed(value, expected) {
  insist(!expected || expected === value.type, '类型不一致 ' + (expected ?? '') + '/' + value.type);
  return value;
}

function branch(condition, left, right) {
  typed(condition, 'bool');
  typed(right, left.type);
  const min = left.bounds && (left.bounds[0] < right.bounds[0] ? left.bounds[0] : right.bounds[0]);
  const max = left.bounds && (left.bounds[1] > right.bounds[1] ? left.bounds[1] : right.bounds[1]);
  return { type: left.type, expr: ['if', condition.expr, left.expr, right.expr],
    bounds: min === null ? null : [min, max] };
}

function arithmetic(op, left, right) {
  typed(right, left.type);
  insist(integer(left.type), '算术需要窄整数');
  const apply = op === 'add' ? (a, b) => a + b : op === 'sub' ? (a, b) => a - b : (a, b) => a * b;
  const corners = left.bounds.flatMap((a) => right.bounds.map((b) => apply(a, b)));
  const min = corners.reduce((a, b) => a < b ? a : b);
  const max = corners.reduce((a, b) => a > b ? a : b);
  const [allowedMin, allowedMax] = narrow[left.type].map(BigInt);
  insist(min >= allowedMin && max <= allowedMax, '无法排除窄整数溢出 ' + left.type);
  if (Object.hasOwn(left, 'value') && Object.hasOwn(right, 'value')) return checkedLiteral(apply(BigInt(left.value), BigInt(right.value)), left.type);
  return { type: left.type, expr: [op, left.expr, right.expr], bounds: [min, max] };
}

export function translate(resolveConstant) {
  const cache = new Map();
  async function constant(path) {
    insist(Array.isArray(path), '不支持限定路径');
    const key = path.join('::');
    if (!cache.has(key)) {
      const value = await resolveConstant(path);
      insist(harmless(value.attrs) && scalar(value.type), '常量具有未建模的属性或类型 ' + key);
      const known = await expression(value.value, new Map(), value.type, false);
      insist(Object.hasOwn(known, 'value'), '常量不是支持域中可静态求出的标量 ' + key);
      cache.set(key, known);
    }
    return cache.get(key);
  }
  async function hint(node, env, constants) {
    if (node[0] === 'path' && node[1]?.length === 1 && env.has(node[1][0])) return env.get(node[1][0]).type;
    if (node[0] === 'path' && constants) return (await constant(node[1])).type;
    if (node[0] === 'integer') return node[2] || null;
    if (node[0] === 'neg') return hint(node[1], env, constants);
    if (['add', 'sub', 'mul'].includes(node[0])) return await hint(node[1], env, constants) ?? await hint(node[2], env, constants);
    return null;
  }
  async function inferredType(expected, nodes, env, constants) {
    if (expected) return expected;
    for (const node of nodes) {
      const type = await hint(node, env, constants);
      if (type) return type;
    }
    if (nodes.some((node) => node[0] === 'boolean')) return 'bool';
    return 'i32';
  }
  async function expression(node, env, expected, constants = true) {
    const [op, a, b, c] = node;
    switch (op) {
      case 'path':
        if (a?.length === 1 && env.has(a[0])) return typed(env.get(a[0]), expected);
        insist(constants, '不支持常量递归引用');
        return typed(await constant(a), expected);
      case 'boolean': return typed(literal('bool', a), expected);
      case 'integer': return typed(checkedLiteral(BigInt(a), b || expected || 'i32'), expected);
      case 'neg':
        insist(a[0] === 'integer', '只支持负整数字面量');
        return typed(checkedLiteral(-BigInt(a[1]), a[2] || expected || 'i32'), expected);
      case 'not': {
        const value = await expression(a, env, 'bool', constants);
        const result = Object.hasOwn(value, 'value') ? literal('bool', !value.value) : boolean('not', value);
        return typed(result, expected);
      }
      case 'and':
      case 'or': return typed(boolean(op, await expression(a, env, 'bool', constants),
        await expression(b, env, 'bool', constants)), expected);
      case 'eq':
      case 'ne':
      case 'lt':
      case 'le':
      case 'gt':
      case 'ge': {
        const type = await inferredType(null, [a, b], env, constants);
        insist(integer(type) || ['eq', 'ne'].includes(op), '只比较同类型的窄整数或布尔相等性');
        return typed(boolean(op, await expression(a, env, type, constants),
          await expression(b, env, type, constants)), expected);
      }
      case 'add':
      case 'sub':
      case 'mul': {
        const type = await inferredType(expected, [a, b], env, constants);
        return arithmetic(op, await expression(a, env, type, constants), await expression(b, env, type, constants));
      }
      case 'method': {
        insist(a === 'contains' && b[0] === 'range' && b[3] && b[1] && b[2]
          && c.length === 1 && c[0][0] === 'borrow'
          && c[0][1][0] === 'path' && c[0][1][1]?.length === 1 && env.has(c[0][1][1][0]),
        '只支持闭整数区间 contains(&不可变局部标量)');
        const selected = env.get(c[0][1][1][0]);
        insist(integer(selected.type), '区间包含检查需要窄整数');
        const from = await expression(b[1], env, selected.type, constants);
        const to = await expression(b[2], env, selected.type, constants);
        insist(Object.hasOwn(from, 'value') && Object.hasOwn(to, 'value'), '区间端点须静态可求');
        return typed(boolean('and', boolean('le', from, selected), boolean('le', selected, to)), expected);
      }
      case 'if': {
        const condition = await expression(a, env, 'bool', constants);
        const yes = await sequence(b, new Map(env), expected, false);
        insist(c, '作为取值表达式的 if 必须含 else');
        const no = await expression(c, env, expected ?? yes.type, constants);
        return branch(condition, yes, no);
      }
      case 'block': return sequence(a, new Map(env), expected, false);
      default: throw Error('未建模的 Rust 表达式 ' + (op === 'opaque' ? a : op));
    }
  }
  async function sequence(stmts, env, expected, allowReturn, continuation = null) {
    if (!stmts.length) {
      insist(continuation, '控制流末尾缺少标量值');
      return continuation();
    }
    const [[kind, a, b, c], ...rest] = stmts;
    const suffix = () => sequence(rest, env, expected, allowReturn, continuation);
    if (kind === 'let') {
      insist(a && !env.has(a) && (b === null || scalar(b)), '只支持标量不可变命名绑定');
      env.set(a, await expression(c, env, b));
      return suffix();
    }
    insist(kind === 'statement', '不支持 Rust 语句 ' + a);
    const [node, first, second, third] = a;
    if (node === 'return') {
      insist(allowReturn && first && !rest.length, '借用外层返回或未核查的不可达后缀');
      return expression(first, env, expected);
    }
    if (node === 'if' && allowReturn) {
      const test = await expression(first, env, 'bool');
      const lastValue = !b && !rest.length && !!third;
      const fallthrough = lastValue ? null : suffix;
      const yes = await sequence(second, new Map(env), expected, true, fallthrough);
      const no = third ? await sequence([['statement', third, b]], new Map(env), expected, true, fallthrough)
        : await suffix();
      return branch(test, yes, no);
    }
    if (node === 'block' && allowReturn) {
      return sequence(first, new Map(env), expected, true, !b && !rest.length ? continuation : suffix);
    }
    insist(!b && !rest.length, '未建模的 Rust 语句效果');
    return expression(a, env, expected);
  }
  return async function translateFunction(fn) {
    insist(fn.plain && harmless(fn.attrs), '不支持函数属性、泛型、异步、不安全语法或外部 ABI');
    insist(scalar(fn.result), '返回类型超出布尔与窄整数');
    const env = new Map();
    const params = fn.params.map(({ name, type, attrs }) => {
      insist(typeof name === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && !env.has(name)
        && harmless(attrs ?? []) && scalar(type), '不支持参数形状或类型 ' + type);
      const bounds = narrow[type];
      env.set(name, { type, expr: ['var', name], bounds: bounds?.map(BigInt) ?? null });
      return { name, type: scalarIR(type), ...(bounds ? { min: bounds[0], max: bounds[1] } : {}) };
    });
    const output = await sequence(fn.body, env, fn.result, true);
    return { params, result: scalarIR(fn.result), expr: output.expr, effects: [] };
  };
}

function extract(bytes, item) {
  const [start, end] = item.span;
  insist(Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end > start && end <= bytes.length,
    'syn 源跨度无效');
  return bytes.subarray(start, end).toString('utf8');
}

async function inspect({ repo, revision, file, entry, work }) {
  insist(isAbsolute(repo) && isAbsolute(work) && /^[a-f0-9]{40}$/.test(revision) && validSource(file)
    && /^[A-Za-z_][A-Za-z0-9_]*$/.test(entry), '固定版本、入口或路径无效');
  const directory = await mkdtemp(join(work, 'rust-ast-'));
  const opened = new Map();
  const nodes = [];
  const rustModules = new Map();
  const aliasesUsed = new Map();
  const absentSources = new Set();
  async function read(path, selected = '') {
    if (opened.has(path)) return opened.get(path);
    const found = treeEntry(repo, revision, path, work);
    insist(found?.kind === 'blob' && /^100[67]/.test(found.mode), '固定版本缺少普通源码文件 ' + path);
    const bytes = git(repo, ['show', revision + ':' + path], work);
    const source = bytes.toString('utf8');
    insist(bytes.equals(Buffer.from(source)) && !source.startsWith('\uFEFF')
      && !/^#!(?!\[)/.test(source), '要求 UTF-8 源码与直接字节跨度');
    const target = join(directory, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, bytes, { flag: 'wx' });
    const ast = await parseFile(target, selected, work);
    const record = { file: path, bytes, ast, sha256: digest(bytes) };
    opened.set(path, record);
    return record;
  }
  if (treeEntry(repo, revision, file, work) === null) {
    return { ok: false, reason: '入口文件在固定版本缺失', absentSources: [file] };
  }
  const primary = await read(file, entry);
  const storage = primary.ast.storage;
  const candidates = primary.ast.functions;
  if (candidates.length !== 1) return { ok: false, reason: candidates.length ? '入口不唯一' : '入口在固定版本缺失',
    sources: [{ file, line: 1, sha256: primary.sha256 }], storage };
  const [fn] = candidates;
  async function resolveConstant(parts) {
    const [first, second] = parts;
    insist(parts.length === 1 || parts.length === 2, '仅支持局部常量与可唯一绑定的 crate 模块常量');
    let original = primary;
    const name = second ?? first;
    if (second) {
      const imports = primary.ast.imports.flatMap((node) => node.aliases.filter(({ alias }) => alias === first)
        .map((alias) => ({ ...alias, unit: node })));
      insist(imports.length === 1 && harmless(imports[0].unit.attrs) && imports[0].path.length === 2
        && imports[0].path[0] === 'crate', '无法从无条件 crate 级别名绑定常量 ' + parts.join('::'));
      const [binding] = imports;
      const leaf = binding.path[1];
      insist(!primary.ast.typeBindings.includes(first), '模块别名和源码声明冲突');
      const rootAt = file.lastIndexOf('/src/');
      insist(rootAt !== -1 && /^[A-Za-z_][A-Za-z0-9_]*$/.test(leaf), '需要有明确 crate 根的受支持模块');
      const prefix = file.slice(0, rootAt + '/src'.length);
      const root = await read(prefix + '/lib.rs');
      const module = root.ast.modules.filter(({ name }) => name === leaf);
      insist(module.length === 1 && module[0].external && harmless(module[0].attrs), '模块入口不唯一或有条件');
      const modulePath = prefix + '/' + leaf + '.rs';
      const alternate = prefix + '/' + leaf + '/mod.rs';
      insist(treeEntry(repo, revision, alternate, work) === null, '被引用模块没有唯一直接文件');
      absentSources.add(alternate);
      nodes.push({ kind: 'alias', name: first, file, line: binding.unit.span[2], target: modulePath });
      nodes.push({ kind: 'module', name: leaf, file: root.file, line: module[0].line, target: modulePath });
      aliasesUsed.set(first, extract(primary.bytes, binding.unit));
      original = await read(modulePath);
      insist(harmless(original.ast.attributes), '常量模块具有未建模的属性');
      closedBindings(original.ast);
      if (!rustModules.has(leaf)) rustModules.set(leaf, new Map());
    }
    const matches = original.ast.constants.filter((node) => node.name === name);
    insist(matches.length === 1, '常量未找到或无法唯一绑定 ' + name);
    const [node] = matches;
    nodes.push({ kind: 'constant', name, file: original.file, line: node.span[2], type: node.type });
    const destination = second ? rustModules.get(original.file.split('/').at(-1).slice(0, -3))
      : rustModules.get('local') ?? new Map();
    destination.set(name, extract(original.bytes, node));
    if (!second) rustModules.set('local', destination);
    return node;
  }
  try {
    insist(harmless(primary.ast.attributes), '未建模的模块属性');
    closedBindings(primary.ast);
    const ir = await translate(resolveConstant)(fn);
    const sources = [...opened.values()].map(({ file: path, sha256 }) => ({
      file: path, line: path === file ? fn.span[2] : nodes.find((node) => node.file === path)?.line ?? 1, sha256,
    }));
    const uniqueNodes = [...new Map(nodes.map((node) => [JSON.stringify(node), node])).values()];
    return { ok: true, ir, sources, absentSources: [...absentSources].sort(), storage, dependencies: uniqueNodes,
      native: { fn, source: extract(primary.bytes, fn), rustModules, aliasesUsed } };
  } catch (error) {
    return { ok: false, reason: reason(error), sources: [...opened.values()].map(({ file: path, sha256 }) => ({
      file: path, line: path === file ? fn.span[2] : nodes.find((node) => node.file === path)?.line ?? 1, sha256,
    })), storage, dependencies: nodes, parameters: fn.params };
  }
}

async function load(options) {
  const key = JSON.stringify([options.repo, options.revision, options.file, options.entry]);
  if (!loaded.has(key)) loaded.set(key, inspect(options).catch((error) => {
    loaded.delete(key);
    throw error;
  }));
  return loaded.get(key);
}

const reason = (error) => error.message.startsWith('Command failed') || error.message.includes('/') ?
  'Rust 固定源码前端或原件探针未完成' : error.message.split('\n')[0];

export async function compile(options) {
  try {
    const { native, ...result } = await load(options);
    return result;
  } catch (error) {
    return { ok: false, reason: reason(error) };
  }
}

function runner(result, entry) {
  const { native } = result;
  const local = native.rustModules.get('local');
  const modules = [...native.rustModules].filter(([name]) => name !== 'local')
    .map(([name, definitions]) => `mod ${name} {\n${[...definitions.values()].join('\n')}\n}`).join('\n');
  const imports = [...native.aliasesUsed.values()].join('\n');
  const parameters = native.fn.params.map(({ name, type }) => `${name}: ${type}`).join(', ');
  const apply = native.fn.params.map(({ name }) => name).join(', ');
  const parse = native.fn.params.map(({ name, type }) => `let ${name}: ${type} = fields.next().unwrap().parse().unwrap();`).join('\n');
  return `${modules}
mod original {
${imports}
${local ? [...local.values()].join('\n') : ''}
${native.source}
pub fn invoke(${parameters}) -> ${native.fn.result} {
    ${entry}(${apply})
}
}
fn main() {
    use std::io::BufRead;
    for line in std::io::stdin().lock().lines() {
        let line = line.unwrap();
        let mut fields = line.split_whitespace();
        ${parse}
        assert!(fields.next().is_none());
        println!("{}", original::invoke(${apply}));
    }
}
`;
}

function fixtures(inputs, params) {
  assert(Array.isArray(inputs) && inputs.length <= 512, '输入预算为 512');
  return inputs.map((input) => {
    insist(input && Object.keys(input).length === params.length, '输入参数形状与原件不一致');
    return params.map(({ name, type, min, max }) => {
      const value = input[name];
      insist(Object.hasOwn(input, name) && (type === 'bool' ? typeof value === 'boolean'
        : Number.isSafeInteger(value) && value >= min && value <= max), '输入超出 Rust 参数域');
      return String(value);
    }).join(' ');
  }).join('\n') + (inputs.length ? '\n' : '');
}

async function build(result, { work, entry }) {
  const directory = await mkdtemp(join(work, 'rust-native-'));
  const source = join(directory, 'probe.rs');
  const output = join(directory, 'probe');
  await writeFile(source, runner(result, entry), { flag: 'wx' });
  const { rustc } = toolchain();
  await lowPriority(rustc, ['--edition=2024', '-C', 'opt-level=0', source, '-o', output], { cwd: directory });
  return { directory, output };
}

export async function run(options) {
  try {
    const result = await load(options);
    if (!result.ok) return { unknown: result.reason };
    const text = fixtures(options.inputs, result.ir.params);
    if (options.inputs.length === 0) return [];
    const key = JSON.stringify([options.repo, options.revision, options.file, options.entry, options.work]);
    if (!runners.has(key)) runners.set(key, build(result, options).catch((error) => {
      runners.delete(key);
      throw error;
    }));
    const { directory, output } = await runners.get(key);
    const { stdout } = await lowPriority(output, [], { cwd: directory, input: text });
    const rows = stdout.trim().split('\n').map((line) => JSON.parse(line));
    insist(rows.length === options.inputs.length, '原件输出行数与输入不一致');
    return rows;
  } catch (error) {
    return { unknown: reason(error) };
  }
}
