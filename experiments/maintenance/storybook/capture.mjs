import assert from 'node:assert/strict';
import { readdir, writeFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compile, extract, hash, readObject, revisions, sourceFile, typescript } from './source.mjs';
import { controlsFor, exercise, fixtures } from './fixtures.mjs';
import { upstreamCheck } from './upstream.mjs';

export async function captureNative({ repo, work }) {
  assert.ok(isAbsolute(repo) && isAbsolute(work));
  assert.deepEqual(await readdir(work), []);
  const ts = typescript(repo);
  const { versions, control } = await captureHelpers(ts, repo, work);
  const upstream = await upstreamCheck(ts, repo, revisions.at(-1), work);
  return { typescript: ts.version, fixtures, versions, control, upstream };
}

async function captureHelpers(ts, repo, work) {
  const versions = [];
  let control;
  async function run(name, selected, scenarios) {
    const path = join(work, name + '.mjs');
    const code = compile(ts, selected.code);
    await writeFile(path, code);
    const { withPreparedArtwork: probe } = await import(pathToFileURL(path).href);
    const outputs = [];
    for (const fixture of scenarios) outputs.push(await exercise(probe, fixture));
    return { compiled: hash(code), outputs };
  }
  for (const revision of revisions) {
    const source = await readObject(repo, revision, sourceFile);
    const selected = extract(ts, source);
    versions.push({
      revision, fileHash: hash(source), helperHash: hash(selected.code), facts: selected.facts,
      ...await run(revision, selected, fixtures),
    });
    if (revision === revisions.at(-1)) {
      assert.ok(selected.mutation);
      const { start, end } = selected.mutation;
      const mutated = source.slice(0, start) + 'rejectedRevision === attemptedRevision' + source.slice(end);
      const alternate = extract(ts, mutated, { control: true });
      control = {
        revision, fileHash: hash(mutated), helperHash: hash(alternate.code), facts: alternate.facts,
        ...await run('remove-reread', alternate, fixtures.filter(controlsFor)),
      };
    }
  }
  return { versions, control };
}
