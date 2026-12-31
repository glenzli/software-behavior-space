// Unblinded linkage follow-up only. Keep the sealed compiler and original failures intact.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { compile, git, sources } from './native.mjs';
import { indexOld } from './oracle.mjs';
import { digest } from './ledger.mjs';
import { archive, readStudy } from './study.mjs';

export function supplement(study) {
  const { frozen, cases } = study,
    module = 'filter';
  const inspect = indexOld(module, frozen.paths, frozen.groups[module]);
  const moc = join(
    execFileSync('pkg-config', ['--variable=libexecdir', 'Qt6Core'], { encoding: 'utf8' }).trim(),
    'moc',
  );
  return cases
    .filter((t) => t.module === module && t.failure?.stage === 'compile')
    .map((t) => {
      const files = sources(module, t.ref);
      assert.equal(digest(files), t.p.source);
      for (const f of ['review_model.cpp', 'review_visual_request.hpp', 'review_visual_request.cpp'])
        files[f] = git('show', t.ref + ':apps/desktop/src/' + f) + '\n';
      const source = digest(files);
      files['review_meta.cpp'] = execFileSync(moc, ['-i'], {
        input: files['review_model.hpp'],
        encoding: 'utf8',
      });
      // Keep each real implementation, and link the extra model, its Qt metadata and URL helper.
      files['review_filter_model.cpp'] +=
        '\n#include "review_meta.cpp"\n#include "review_visual_request.cpp"\n#include "review_model.cpp"\n';
      const bin = compile(module, files);
      try {
        const { rows } = bin.run(frozen.paths);
        const { summary } = inspect(rows);
        return { i: t.i, ref: t.ref, source, traces: digest(rows), summary };
      } finally {
        bin.close();
      }
    });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const manifest = JSON.parse(readFileSync(join(archive, 'manifest.json')));
  console.log(JSON.stringify(supplement(readStudy(archive, manifest.audit)), null, 2));
}
