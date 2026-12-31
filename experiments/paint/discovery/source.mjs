import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { hash, paintRoot } from '../load.mjs';
import { git, revisions } from '../versions/revisions.mjs';

export const commits = [
  '545f2e0aa2a860e81cef3a4c736827470a2a592f',
  '2b961a703505a88cdebf853a3f7f37f8f147c387',
  revisions[1],
  revisions[2],
  revisions.at(-1),
];
export const ui = ['App', 'Inspector', 'LayerTree', 'LayerProperties'].map(
  (name) => 'src/ui/' + name + '.tsx',
);
const req = createRequire(resolve(paintRoot, 'package.json'));
export const typescript = () => req('typescript');
export const compiler = () => ({
  version: typescript().version,
  sha: hash(readFileSync(req.resolve('typescript'))),
});
export function snapshot(ref) {
  if (ref !== 'worktree' && !commits.includes(ref)) throw Error('unknown revision');
  const listing =
    ref === 'worktree'
      ? null
      : new Set(git('ls-tree', '-r', '--name-only', ref, 'src').toString().split('\n'));
  const cache = new Map();
  function has(name) {
    if (!/^src\/[\w./-]+\.tsx?$/.test(name) || name.includes('..')) throw Error(name);
    return listing ? listing.has(name) : existsSync(resolve(paintRoot, name));
  }
  function read(name) {
    if (!has(name)) throw Error('missing ' + name);
    if (!cache.has(name))
      cache.set(
        name,
        ref === 'worktree'
          ? readFileSync(resolve(paintRoot, name), 'utf8')
          : git('show', ref + ':' + name).toString(),
      );
    return cache.get(name);
  }
  function provenance() {
    const files = {};
    for (const [name, data] of [...cache].sort(([a], [b]) => (a < b ? -1 : 1))) {
      files[name] = hash(data);
      if (!listing && hash(readFileSync(resolve(paintRoot, name))) !== files[name])
        throw Error('modified during run ' + name);
    }
    return { ref, files };
  }
  return { ref, has, read, provenance };
}
