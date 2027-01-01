import assert from 'node:assert/strict';
import { canonicalJSON, jsonDigest } from '../transfer/challenge.mjs';

const environment = {
  episode: 'single-store', inputs: 'immutable-data', keys: 'exact', isolation: 'no-outside-writers',
};
const pathField = /^[$A-Z_a-z][\w$]*(?:(?:\.|\?\.)[$A-Z_a-z][\w$]*)*$/;
const text = value => typeof value === 'string' && value.trim().length > 0;
const positive = value => Number.isSafeInteger(value) && value > 0;
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const relative = value => text(value) && !/[\\:\u0000]/.test(value)
  && value.split('/').every(part => part && !['.', '..'].includes(part));
const distinct = values => new Set(values).size === values.length;
const byJson = (a, b) => {
  const left = canonicalJSON(a), right = canonicalJSON(b);
  return left < right ? -1 : left > right ? 1 : 0;
};

function plain(value, description) {
  assert(value && [Object.prototype, null].includes(Object.getPrototypeOf(value)), description);
}

function keys(value, expected, description) {
  plain(value, description);
  assert.deepEqual(Object.keys(value).sort(), [...expected].sort(), description);
}

function checkContract(contract) {
  keys(contract, ['format', 'environment', 'domain', 'views'], '未识别的身份契约字段');
  assert.equal(contract.format, 'sbs.claim-scope/1');
  keys(contract.environment, Object.keys(environment), '需要声明完整的作用域假设');
  for (const [name, value] of Object.entries(environment)) {
    assert.equal(contract.environment[name], value, '作用域假设不支持精确结论 ' + name);
  }
  assert(Array.isArray(contract.domain) && contract.domain.length > 0, '需要非空的独立字段积域');
  const paths = [];
  for (const item of contract.domain) {
    keys(item, ['path', 'type'], '未识别的域字段声明');
    assert(typeof item.path === 'string' && pathField.test(item.path), '域字段须为明确的访问路径');
    assert(['string', 'optional-string'].includes(item.type), '字段域须为普通字符串或可选字符串');
    const path = item.path.replaceAll('?.', '.');
    assert(!paths.some(other => path === other || path.startsWith(other + '.') || other.startsWith(path + '.')),
      '独立域不得重复声明同一路径或同时声明标量与其后代');
    paths.push(path);
  }
  assert(Array.isArray(contract.views), '观察投影须为列表');
  const domain = new Map(contract.domain.map(({ path, type }) => [path, type]));
  const viewIds = [];
  for (const view of contract.views) {
    keys(view, ['id', 'fields'], '未识别的观察声明');
    assert(text(view.id), '观察缺少标识');
    assert(Array.isArray(view.fields) && view.fields.length > 0 && distinct(view.fields)
      && [...view.fields].every(field => domain.has(field)), '观察字段必须唯一且属于声明域');
    viewIds.push(view.id);
  }
  assert(distinct(viewIds), '观察标识重复');
  return domain;
}

function checkSite(site) {
  plain(site, '局部结构必须为记录');
  assert(positive(site.line), '局部结构缺少源码行');
  assert(['absent', 'present', 'assert-absent', 'unknown'].includes(site.guard), '未识别的守卫语义');
  assert(['clear', 'suspend', 'opaque', 'unclosed'].includes(site.gap), '未识别的检查至登记间隔');
  assert(['none', 'finally', 'promise-finally', 'after-result', 'unknown'].includes(site.release), '未识别的释放语义');
  for (const dimension of ['receiver', 'operand']) {
    assert(['same', 'different', 'unknown'].includes(site[dimension]), '未识别的配对结论 ' + dimension);
  }
  plain(site.test, '未提供检查位置');
  assert(text(site.test.store) && text(site.test.key), '检查需要接收者与键表达式');
  if (site.write !== null) {
    plain(site.write, '登记位置须为记录或空值');
    assert(positive(site.write.line) && ['set', 'add'].includes(site.write.op)
      && text(site.write.store) && text(site.write.key), '登记缺少定位、接收者或键表达式');
  }
  assert(site.fields === null || Array.isArray(site.fields) && [...site.fields].every(text), '字段证据形状无效');
  assert(site.encoding === null || text(site.encoding), '键编码证据形状无效');
}

function sitesFor(record) {
  plain(record, '来源必须为记录');
  assert(text(record.id) && text(record.repo) && relative(record.file), '来源标识或文件路径不合格');
  assert(typeof record.revision === 'string' && /^[a-f0-9]{40}$/.test(record.revision) && digest(record.sha256),
    '需要完整的源码修订号和文件摘要');
  if (Object.hasOwn(record, 'sites')) {
    assert(!Object.hasOwn(record, 'slot') && Array.isArray(record.sites), '来源只能提供站点列表或单槽');
    return [...record.sites];
  }

  const { slot, acquire } = record;
  plain(slot, '没有可复核的局部结构');
  assert(slot.key?.kind === 'constant' && text(slot.key.value) && text(slot.scope) && text(slot.field), '单槽身份未封闭');
  assert.equal(slot.guard, 'assert-absent', '单槽断言只可作为调用前提');
  const guard = acquire?.guard, reserve = acquire?.reserve;
  assert(guard?.at?.file === record.file && reserve?.at?.file === record.file
    && guard.field === slot.field && reserve.field === slot.field && guard.required === false && reserve.bool === true,
  '单槽检查与登记未绑定至源码');
  return [{
    line: guard.at.line, guard: slot.guard, test: { store: slot.scope, key: slot.key.value },
    write: { line: reserve.at.line, store: slot.scope, key: slot.key.value, op: 'set' },
    receiver: slot.receiver, operand: slot.operand === 'unconfirmed' ? 'unknown' : slot.operand,
    gap: slot.gap, release: slot.release === 'after-result' ? slot.release : 'unknown',
    fields: null, encoding: 'constant',
  }];
}

function premisesFor(site, file) {
  const test = { file, line: site.line };
  const write = site.write && { file, line: site.write.line };
  function row(id, observed, expected, at, negated = []) {
    const status = observed === expected ? 'established' : negated.includes(observed) ? 'contradicted' : 'open';
    return { id, status, observed, expected, at };
  }
  return [
    row('absence-dominates-write', site.guard, 'absent', test, ['present']),
    row('local-registration', site.write ? 'present' : 'unpaired', 'present', write ?? test),
    row('same-store', write ? site.receiver : 'unknown', 'same', write ?? test, ['different']),
    row('same-operand', write ? site.operand : 'unknown', 'same', write ?? test, ['different']),
    row('clear-check-write-gap', write ? site.gap : 'unclosed', 'clear', write ?? test),
  ];
}

function claimsFor(site, qualified) {
  const unknown = reason => ({ verdict: 'UNKNOWN', reason });
  const proved = scope => ({ verdict: 'PROVED', scope });
  let cleanup = unknown('未确定相同登记的释放路径');
  if (qualified && site.release === 'finally') {
    cleanup = proved('匹配 try 的退出经过其 finally 时按同键删除，前提是该原生删除操作正常执行');
  }
  if (qualified && site.release === 'promise-finally') {
    cleanup = proved('只限 Promise 链成功安装清理、实际结算并完成删除');
  }
  return {
    whileHeld: qualified ? proved('同一存储、同一精确键，在登记仍存在时按相同守卫不再登记')
      : unknown('局部互斥前提未齐备'),
    isolatedRetention: qualified && site.release === 'none'
      ? proved('本次无已识别清理的孤立重复切片内仍保有登记，外部路径未纳入')
      : unknown('未匹配已登记且无清理的孤立重复切片'),
    cleanup,
    externalEffects: unknown('外部效果另需调用与原件证据'),
    progress: unknown('不能从局部操作推出最终结算或释放'),
    permanentUniqueness: unknown('释放后的合法行为和其它入口需另证'),
  };
}

function exactFields(site, domain) {
  const { fields, keyParts, encoding } = site;
  if (!fields?.length || !distinct(fields) || !fields.every(field => domain.has(field))) return null;
  if (encoding !== 'json-tuple' && !(encoding === 'direct' && fields.length === 1)) return null;
  if (keyParts !== undefined && (!Array.isArray(keyParts) || keyParts.length !== fields.length
    || !fields.every((field, i) => keyParts[i]?.path === field && !Object.hasOwn(keyParts[i], 'value')))) return null;
  return [...fields].sort();
}

function direction(antecedent, consequent, domain) {
  const missing = consequent.filter(field => !antecedent.includes(field));
  if (!missing.length) return { verdict: 'PROVED', missing, witness: null };
  const field = missing[0];
  // Null denotes the sole absent value of optional-string in the serialized witness.
  const left = Object.fromEntries([...domain].map(([path, type]) => [path, type === 'optional-string' ? null : 'a']));
  const right = { ...left, [field]: 'b' };
  assert.deepEqual([...domain.keys()].filter(path => left[path] !== right[path]), [field]);
  assert(antecedent.every(path => left[path] === right[path]) && consequent.some(path => left[path] !== right[path]));
  return { verdict: 'COUNTEREXAMPLE', missing, witness: { field, left, right } };
}

function analyze(site, record, contract, domain) {
  checkSite(site);
  const premises = premisesFor(site, record.file);
  const qualified = premises.every(row => row.status === 'established');
  const blocked = premises.some(row => row.status === 'contradicted');
  const fields = qualified ? exactFields(site, domain) : null;
  const unknown = () => ({ verdict: 'UNKNOWN', missing: null, witness: null,
    reason: qualified ? '物理键未绑定为声明域上的精确字段投影' : '检查至登记的局部前提未全部成立' });
  const views = contract.views.map(view => ({
    id: view.id, fields: [...view.fields],
    observationImpliesKey: fields ? direction(view.fields, fields, domain) : unknown(),
    keyImpliesObservation: fields ? direction(fields, [...view.fields].sort(), domain) : unknown(),
  }));
  const formula = premises.map(({ id, observed }) => ({ id, observed }));
  const localDigest = jsonDigest({ environment, formula, release: qualified ? site.release : null });
  const identityDigest = fields ? jsonDigest({ localDigest, fields, encoding: site.encoding,
    domain: [...domain].sort(byJson), views: contract.views.map(view => [...view.fields].sort()).sort(byJson) }) : null;
  return { line: site.line, verdict: qualified ? 'QUALIFIED' : blocked ? 'BLOCKED' : 'UNKNOWN',
    premises, claims: claimsFor(site, qualified), views, localDigest, identityDigest };
}

export function qualify(record, contract) {
  const domain = checkContract(contract);
  const sites = sitesFor(record).map(site => analyze(site, record, contract, domain));
  return {
    format: 'sbs.recognition-certificate/1', id: record.id,
    recordDigest: jsonDigest(record), contractDigest: jsonDigest(contract), sites,
  };
}

export function check(record, contract, certificate) {
  assert.deepEqual(certificate, qualify(record, contract), '重新判定的前提、结构或见证与证书不同');
  return true;
}
