import { checkedProjection } from '../../src/transfer/challenge.mjs';
import { listTransfers, transferIds } from './registry.mjs';
import { captureTransfer, readTransfer, verifyTransfer } from './run.mjs';

const usage = '用法 npm run sbs -- transfer list | verify [id] | explain <id> | ir <id> | capture <id> | law | frame [--json]';
const [command = 'list', ...args] = process.argv.slice(3);

async function run() {
  const json = args.includes('--json');
  const positionals = args.filter(arg => arg !== '--json');
  const [id] = positionals;
  if (positionals.length > 1 || args.filter(arg => arg === '--json').length > 1) throw Error(usage);
  const print = value => console.log(JSON.stringify(value, null, 2));
  if (command === '--help' || command === 'help') {
    console.log(usage);
    return;
  }
  if (command === 'list' && !id) {
    const entries = await listTransfers();
    if (json) print(entries);
    else for (const entry of entries) console.log(entry.id, entry.status, entry.language ?? '', entry.question ?? '');
    return;
  }
  if (command === 'verify') {
    const results = [];
    for (const name of id ? [id] : transferIds) {
      try {
        results.push({ status: 'verified', ...await verifyTransfer(name) });
      } catch (error) {
        results.push({ id: name, status: 'failed', error: error.message });
        process.exitCode = 1;
      }
    }
    if (json) print(results);
    else for (const entry of results) console.log(entry.id, entry.status, entry.summary?.summary ?? entry.error);
    return;
  }
  if (command === 'explain' && id) {
    const { relation } = await readTransfer(id);
    const result = checkedProjection(relation);
    if (json) print(result);
    else {
      if (result.scopes.length === 0) console.log('没有记录到可比较的后续。');
      const facts = new Map(relation.facts.map(fact => [fact.provenance.rowId, fact]));
      for (const scope of result.scopes) {
        console.log(scope.scope, scope.status, '共同后续配对', scope.pairs, '分叉', scope.differentAnswers);
        for (const row of scope.counterexamples) {
          console.log(row.action, '不同字段', row.differingFields);
          for (const [id, output] of [[row.left, row.leftOutcome], [row.right, row.rightOutcome]]) {
            console.log(' ', id, facts.get(id).provenance.prefix || '空前缀', '→', JSON.stringify(output));
          }
        }
        console.log('字段解释', scope.candidates.status, scope.candidates.sets);
      }
    }
    return;
  }
  if (command === 'ir' && id) {
    print((await readTransfer(id)).relation);
    return;
  }
  if (command === 'capture' && id) {
    const result = await captureTransfer(id);
    if (json) print(result);
    else console.log(id, result.work, '结论一致', result.summaryMatches, '挑战一致', result.challengesMatch);
    if (!result.summaryMatches || !result.challengesMatch) process.exitCode = 1;
    return;
  }
  throw Error(usage);
}

try {
  if (command === 'law') await import('./laws-cli.mjs');
  else if (command === 'frame') await import('./frame-cli.mjs');
  else await run();
} catch (error) {
  if (args.includes('--json')) console.error(JSON.stringify({ error: error.message }));
  else console.error(error.message);
  process.exitCode = 1;
}
