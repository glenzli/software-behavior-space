import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseContract, prepareContract } from '../../src/compile/constraints.mjs';
import { solveContract } from '../../src/compile/obligations.mjs';

const operators = {
  '||': [1, 'or'], '&&': [2, 'and'], '==': [3, 'eq'], '!=': [3, 'ne'], '<': [4, 'lt'],
  '<=': [4, 'le'], '>': [4, 'gt'], '>=': [4, 'ge'], '+': [5, 'add'], '-': [5, 'sub'], '*': [6, 'mul'],
};

function formula(input) {
  const token = /\s*(?:(0|[1-9][0-9]*)|("(?:\\.|[^"\\])*")|([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)|(\|\||&&|==|!=|<=|>=|[!+*<>()-]))/y;
  const text = input.trim();
  let offset = 0;
  const stream = [];
  while (offset < text.length) {
    token.lastIndex = offset;
    const read = token.exec(text);
    assert(read, '无法识别列 ' + (offset + 1));
    const [, digits, quotes, name, sign] = read;
    if (digits !== undefined) {
      assert(Number.isSafeInteger(Number(digits)), '整数不在安全范围');
      stream.push({ kind: 'integer', value: Number(digits) });
    } else if (quotes !== undefined) stream.push({ kind: 'literal', value: JSON.parse(quotes) });
    else if (name === 'true' || name === 'false') stream.push({ kind: 'literal', value: name === 'true' });
    else if (name !== undefined) stream.push({ kind: 'name', value: name });
    else stream.push({ kind: 'sign', value: sign });
    offset = token.lastIndex;
  }
  let index = 0;
  function prefix(depth) {
    assert(depth <= 200, '表达式嵌套超出范围');
    const part = stream[index++];
    assert(part, '缺少表达式');
    if (part.kind === 'name') return ['var', part.value];
    if (part.kind === 'integer' || part.kind === 'literal') return ['lit', part.value];
    if (part.value === '!') return ['not', prefix(depth + 1)];
    if (part.value === '-') {
      assert(stream[index]?.kind === 'integer', '负号需要整数字面值');
      return ['lit', -stream[index++].value];
    }
    assert(part.value === '(', '无法作为表达式开头 ' + part.value);
    const nested = expression(1, depth + 1);
    const closing = stream[index++];
    assert(closing?.kind === 'sign' && closing.value === ')', '缺少右括号');
    return nested;
  }
  function expression(minimum, depth) {
    let left = prefix(depth);
    while (stream[index]?.kind === 'sign' && Object.hasOwn(operators, stream[index].value)) {
      const [precedence, operation] = operators[stream[index].value];
      if (precedence < minimum) break;
      index++;
      left = [operation, left, expression(precedence + 1, depth + 1)];
    }
    return left;
  }
  const result = expression(1, 0);
  assert.equal(index, stream.length, '表达式后有多余字符');
  return result;
}

function descriptor(text) {
  const match = /^([A-Za-z_]\w*)\s+(int|bool|string)(?:\s+(.+))?$/.exec(text);
  assert(match, '参数声明须有名称和类型');
  const [, name, type, domain] = match;
  assert(name !== 'true' && name !== 'false', '布尔字面值为保留名称');
  if (domain === undefined) return { name, type };
  if (domain.startsWith('in ')) return { name, type, values: parseContract(domain.slice(3)) };
  const range = /^(-?\d+)\.\.(-?\d+)$/.exec(domain);
  assert(type === 'int' && range, '用 min..max 或 in [有限值] 声明域');
  return { name, type, min: Number(range[1]), max: Number(range[2]) };
}

export function compileText(text) {
  assert(typeof text === 'string' && text.length <= 64_000, '可读合同超出范围');
  const contract = { format: 'sbs.compile-contract/1', params: [], ensures: [] };
  const observations = { coarse: Object.create(null), fine: Object.create(null) };
  for (const [index, input] of text.split(/\r?\n/).entries()) {
    const line = input.trim();
    if (!line || line.startsWith('#')) continue;
    try {
      const [, instruction, value] = /^([a-z]+)\s+(.+)$/.exec(line) ?? [];
      assert(instruction && value, '需要声明和内容');
      if (instruction === 'param') contract.params.push(descriptor(value));
      else if (instruction === 'state') (contract.state ??= []).push(descriptor(value));
      else if (instruction === 'step') {
        const [, id] = /^([A-Za-z_]\w*)(?:\s+\(\))?$/.exec(value) ?? [];
        assert(id, '可读 step 仅支持空参数动作');
        (contract.steps ??= []).push({ id, args: {} });
      }
      else if (instruction === 'result' || instruction === 'requires') {
        assert(!Object.hasOwn(contract, instruction), '重复声明 ' + instruction);
        contract[instruction] = instruction === 'requires' ? formula(value) : value;
      } else {
        assert(['ensure', 'invariant', 'coarse', 'fine'].includes(instruction), '未支持的声明 ' + instruction);
        const [, id, expression] = /^([A-Za-z_]\w*)\s+(.+)$/.exec(value) ?? [];
        assert(id && expression, '需要名称和表达式');
        const expr = formula(expression);
        if (instruction === 'ensure') contract.ensures.push({ id, expr });
        else if (instruction === 'invariant') (contract.invariants ??= []).push({ id, expr });
        else {
          assert(!Object.hasOwn(observations[instruction], id), '观察重名 ' + id);
          observations[instruction][id] = expr;
        }
      }
    } catch (error) {
      throw Error('第 ' + (index + 1) + ' 行：' + error.message);
    }
  }
  if (Object.keys(observations.coarse).length || Object.keys(observations.fine).length) {
    contract.observe = { coarse: { ...observations.coarse }, fine: { ...observations.fine } };
  }
  prepareContract(contract);
  return contract;
}

function cli([file, flag, expected, ...rest]) {
  assert(file && (flag === undefined || (flag === '--check' && expected && !rest.length)),
    'node experiments/compile/contract-text.mjs <contract.sbs.txt> [--check <contract.json>]');
  const compiled = compileText(readFileSync(file, 'utf8'));
  if (flag) {
    const json = parseContract(readFileSync(expected, 'utf8'));
    assert.deepEqual(prepareContract(compiled).canonical, prepareContract(json).canonical, '文本与 JSON 的约束式不一致');
    const options = { cells: 4096, native: 0 };
    const result = solveContract(compiled, undefined, options);
    assert.deepEqual(result, solveContract(json, undefined, options), '文本与 JSON 的判定不一致');
    process.stdout.write(JSON.stringify({ equivalent: true, verdict: result.verdict, cells: result.work.cells }) + '\n');
  } else process.stdout.write(JSON.stringify(compiled, null, 2) + '\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { cli(process.argv.slice(2)); }
  catch (error) {
    process.stderr.write('SBS compile text: ' + error.message + '\n');
    process.exitCode = 1;
  }
}
