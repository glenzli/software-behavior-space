import { base, end, compile, environment, modules, sources } from './native.mjs';
import { population, specs } from './cases.mjs';
import { fit, schedule } from './policies.mjs';
import { detect } from './detect.mjs';
import { code, digest, put, fresh } from './ledger.mjs';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

export function freeze(dir) {
  const paths = population();
  const frozen = { code: code(), base, end, environment: environment(), specs, paths, groups: {} };
  for (const module of Object.keys(modules)) {
    const files = sources(module, base);
    const binary = compile(module, files);
    try {
      const { rows: old, ms } = binary.run(paths);
      const start = performance.now();
      const rules = fit(module, paths, old);
      const fitMs = performance.now() - start;
      const { plans, sizes, ms: selectionMs } = schedule(module, paths, old, rules);
      const check = detect(
        module,
        paths,
        paths.map((_, i) => i),
        old,
        rules,
        old,
      );
      assert.equal(check.wrong + check.unknown, 0);
      const costs = { buildMs: binary.buildMs, baselineMs: ms, fitMs, selectionMs };
      frozen.groups[module] = { source: digest(files), old, rules, plans, sizes, costs };
      console.log(
        module,
        Object.keys(rules).length,
        'rules',
        Object.fromEntries(Object.entries(plans[0]).map(([k, ids]) => [k, ids.length])),
      );
    } finally {
      binary.close();
    }
  }
  frozen.sealedAt = new Date().toISOString();
  return put(dir, 'frozen', frozen);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = fresh();
  console.log('Freeze', dir, freeze(dir));
}
