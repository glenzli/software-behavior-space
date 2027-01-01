import assert from 'node:assert/strict';
import { defaults, inputs, issue, json, summary, validate } from '../experiments/recognition/pipeline.mjs';

const read = (path) => json(path === '-' ? 0 : path);

async function main(args) {
  const custom = args[0] === '--contract';
  if (custom) args.shift();
  const contract = custom ? read(args.shift()) : defaults();
  const op = args.shift() ?? '--list';
  if (op === '--cross') {
    assert(!custom && !args.length, '跨入口对照固定来源和夹具');
    const { records } = await inputs();
    const bundle = issue(records, contract);
    const cross = await import('../experiments/recognition/cross/index.mjs');
    const { confront } = await import('../experiments/recognition/confront.mjs');
    return confront(records, bundle, cross.verify());
  }
  if (['--verify', '--measure', '--replay'].includes(op)) {
    assert(!custom && !args.length, '整批实验只验封存的合同');
    const study = await import('../experiments/recognition/study.mjs');
    if (op === '--replay') return study.replay();
    return op === '--verify' ? study.verify() : study.measure();
  }
  const { records } = await inputs();
  if (op === '--check') {
    assert.equal(args.length, 1, '提供待核验的证书文件或 -');
    const bundle = read(args[0]);
    validate(records, contract, bundle);
    return { checked: true, ...summary(records, bundle) };
  }
  const bundle = issue(records, contract);
  if (op === '--issue' && !args.length) return bundle;
  if (op === '--list' && !args.length) return summary(records, bundle);
  if (op === '--site' && args.length <= 2) {
    const [id, line] = args;
    const i = records.findIndex(record => record.id === id);
    assert(i >= 0, '没有这个源记录');
    const record = records[i], certificate = bundle.certificates[i];
    if (!record.sites) {
      assert(!line, '单槽记录只传来源标识');
      return { record, certificate, related: bundle.related[i][0] };
    }
    const sites = record.sites.flatMap((site, index) =>
      String(site.line) === line ? [{ site, proof: certificate.sites[index], related: bundle.related[i][index] }] : []);
    assert(sites.length === 1, '源码位置不存在或不唯一');
    return { id, file: record.file, revision: record.revision, sha256: record.sha256,
      scope: bundle.inputs.scope, frontend: record.context, ...sites[0] };
  }
  throw Error('用法：recognize.mjs [--contract FILE] [--list | --site SOURCE [LINE] | --issue | --check FILE]，整批使用 --verify、--measure、--replay，跨入口对照用 --cross');
}

try {
  console.log(JSON.stringify(await main(process.argv.slice(2)), null, 2));
} catch (error) {
  console.error(JSON.stringify({ status: 'rejected', reason: error.message.split('\n')[0].slice(0, 400) }));
  process.exitCode = 1;
}
