import { stat, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalJSON, checkedProjection, compileRelation } from '../../src/transfer/challenge.mjs';
import { openTransfer } from './registry.mjs';

const project = fileURLToPath(new URL('../../', import.meta.url));

function validate(adapter, evidence) {
  const { spec } = adapter;
  const summary = adapter.verify(evidence);
  if (typeof summary?.summary !== 'string') throw Error(spec.id + ' 校验缺少结论');
  const challenges = adapter.challenges(evidence);
  const relation = compileRelation(spec, evidence, challenges);
  return { spec, summary, relation, challenges };
}

async function archived(id) {
  const { adapter, evidence } = await openTransfer(id);
  return { adapter, saved: validate(adapter, JSON.parse(await readFile(evidence, 'utf8'))) };
}

export async function readTransfer(id) {
  const { saved: { spec, summary, relation } } = await archived(id);
  return { spec, summary, relation };
}

export async function verifyTransfer(id) {
  const { spec, summary, relation } = await readTransfer(id);
  const projection = checkedProjection(relation);
  return {
    id: spec.id, summary, relationDigest: projection.relationDigest, factCount: relation.facts.length,
    scopes: projection.scopes.map(({ scope, status, pairs, differentAnswers, candidates }) => ({
      scope, status, pairs, differentAnswers, candidates: candidates.status,
    })),
  };
}

async function localRepository(repo) {
  if (typeof repo !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(repo)) throw Error('仓库名应是单个目录名');
  const candidate = path.resolve(process.env.SBS_REPO_ROOT ?? path.dirname(project), repo);
  try {
    const metadata = await stat(path.join(candidate, '.git'));
    if (metadata.isDirectory() || metadata.isFile()) return candidate;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  throw Error('本地缺少固定对象所在仓库 ' + repo);
}

export async function captureTransfer(id) {
  const { adapter, saved } = await archived(id);
  const repo = await localRepository(saved.spec.repo);
  const base = path.join(project, 'runs', 'transfer', 'cli');
  await mkdir(base, { recursive: true });
  const work = await mkdtemp(path.join(base, id + '-'));
  const retained = path.relative(project, work);
  try {
    const evidence = await adapter.capture({ repo, work });
    const persisted = canonicalJSON(evidence);
    await writeFile(path.join(work, 'capture-evidence.json'), persisted + '\n', { flag: 'wx' });
    const current = validate(adapter, JSON.parse(persisted));
    checkedProjection(current.relation);
    const summaryMatches = canonicalJSON(saved.summary) === canonicalJSON(current.summary);
    const challengesMatch = canonicalJSON(saved.challenges) === canonicalJSON(current.challenges);
    const result = {
      id, work: retained, summaryMatches, challengesMatch, savedDigest: saved.relation.source.evidenceDigest,
      capturedDigest: current.relation.source.evidenceDigest, summary: current.summary,
    };
    await writeFile(path.join(work, 'capture-compare.json'), JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
    return result;
  } catch (error) {
    throw Error('采集副本 ' + retained + '。' + error.message, { cause: error });
  }
}
