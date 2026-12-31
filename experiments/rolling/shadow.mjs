import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { compile, git, sources, modules } from '../blind/native.mjs';
import { digest } from '../blind/ledger.mjs';

export const start = '457b260f5278dd2f0d99b4fa4e7bcee1a9507850';
export const end = 'cbc18af56eeef1a584e92fabc4081fe6d8af2423';
export const first = 551;
export function timeline() {
  const refs = [start, ...git('rev-list', '--first-parent', '--reverse', start + '..' + end).split('\n')];
  if (refs.length !== 101 || refs.at(-1) !== end || !refs[49].startsWith('7e1adf75'))
    throw Error('unexpected history');
  return refs;
}

// Same production model and synthetic source list as phase 7. A recent
// filter links ReviewModel even for methods unused by our action alphabet.
export function prepare(module, ref) {
  const files = sources(module, ref);
  const name = modules[module] + '.cpp';
  const link = module === 'filter' && /\b(?:rowOfPhoto|qobject_cast)\b/.test(files[name]);
  if (link) {
    files['review_model.cpp'] = git('show', ref + ':apps/desktop/src/review_model.cpp') + '\n';
    if (files['review_model.cpp'].includes('"review_visual_request.hpp"')) {
      for (const f of ['review_visual_request.cpp', 'review_visual_request.hpp'])
        files[f] = git('show', ref + ':apps/desktop/src/' + f) + '\n';
    }
  }
  const source = digest(files);
  return {
    source,
    build() {
      if (link) {
        const moc = join(
          execFileSync('pkg-config', ['--variable=libexecdir', 'Qt6Core'], { encoding: 'utf8' }).trim(),
          'moc',
        );
        files['review_meta.cpp'] = execFileSync(moc, ['-i'], {
          input: files['review_model.hpp'],
          encoding: 'utf8',
        });
        files[name] +=
          '\n#include "review_meta.cpp"\n' +
          (files['review_visual_request.cpp'] ? '#include "review_visual_request.cpp"\n' : '') +
          '#include "review_model.cpp"\n';
      }
      return compile(module, files);
    },
  };
}
