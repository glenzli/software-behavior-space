import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { captureFrame, evidenceFile, frameExamples, verifyFrame } from './frame.mjs';
import { matchFrame } from '../../src/transfer/frame.mjs';

const usage = '用法 npm run sbs -- transfer frame examples | verify | capture | check <query.json|->';
const project = fileURLToPath(new URL('../../', import.meta.url));
const [command = 'examples', first, second] = process.argv.slice(4).filter((arg) => arg !== '--json');
const json = (file) => JSON.parse(readFileSync(file === '-' ? 0 : file, 'utf8'));

function execute() {
  if (command === 'check' && first && !second) return matchFrame(json(first));
  if (command === 'verify' && !first) {
    const result = verifyFrame();
    return { summary: result.summary, cases: Object.keys(result.examples).length, methods: result.methods };
  }
  if (command === 'examples' && !first) return verifyFrame();
  if (command === 'capture' && !first) {
    const runs = join(project, 'runs', 'transfer', 'frame');
    const repo = resolve(process.env.SBS_REPO_ROOT ?? dirname(project), 'rhythm');
    mkdirSync(runs, { recursive: true });
    const work = mkdtempSync(join(runs, 'capture-'));
    const newEvidence = captureFrame({ repo, work });
    const result = frameExamples(newEvidence);
    writeFileSync(join(work, 'evidence.json'), JSON.stringify(newEvidence, null, 2) + '\n', { flag: 'wx' });
    const saved = json(evidenceFile);
    assert.deepEqual(newEvidence, saved, '重新提取和归档不同，核查版本、源哈希与 TypeScript 编译器');
    return { summary: result.summary, cases: Object.keys(result.examples).length, evidenceMatches: true };
  }
  throw Error(usage);
}

if (['help', '--help'].includes(command)) {
  console.log(usage);
} else {
  const result = execute();
  console.log(JSON.stringify(result, null, 2));
  if (result.verdict === 'refused') process.exitCode = 1;
}
