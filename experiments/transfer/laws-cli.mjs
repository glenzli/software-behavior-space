import { readFileSync } from 'node:fs';
import { matchLaw, matchRelation } from '../../src/transfer/laws.mjs';
import { lawExamples, verifyLawProof } from './laws.mjs';
import { listTransfers } from './registry.mjs';
import { readTransfer } from './run.mjs';

const usage = '用法 npm run sbs -- transfer law examples | verify [--lean] | check <query.json|-> | ir <case> [post.json|-]';
const args = process.argv.slice(4).filter((arg) => arg !== '--json');
const [command = 'examples', first, second, ...extra] = args;
const json = (file) => JSON.parse(readFileSync(file === '-' ? 0 : file, 'utf8'));

async function execute() {
  if (!extra.length && command === 'check' && first && !second) {
    const data = json(first);
    return data.format === 'sbs.relation/1' ? matchRelation(data) : matchLaw(data);
  }
  if (!extra.length && command === 'ir' && first) {
    const { relation } = await readTransfer(first);
    return matchRelation(relation, second ? { archived: true, post: json(second) } : { archived: true });
  }
  if (command === 'verify' && (!first || first === '--lean') && !second) {
    return verifyLawProof({ lean: first === '--lean' });
  }
  if (command === 'examples' && !first) {
    const available = (await listTransfers()).filter(({ status }) => status === 'available');
    const relations = Object.fromEntries(await Promise.all(available.map(async ({ id }) =>
      [id, (await readTransfer(id)).relation])));
    return lawExamples(relations);
  }
  throw Error(usage);
}

if (['help', '--help'].includes(command)) {
  console.log(usage);
} else {
  const answer = await execute();
  console.log(JSON.stringify(answer, null, 2));
  if (answer.verdict === 'refused') process.exitCode = 1;
}
