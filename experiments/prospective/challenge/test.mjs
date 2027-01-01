import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { firstClosureChange, production } from './select.mjs';

const require = createRequire(import.meta.url);
const ts = require(require.resolve('typescript', { paths: [path.resolve('../storybook-co-editor/app')] }));

test('takes the lexically first shared closed closure change without simulating any input', () => {
  const before = 'function z(x: number){return x + 1;} function a(x: number){return z(x);}';
  const after = 'function z(x: number){return x + 2;} function a(x: number){return z(x);}';
  const result = firstClosureChange(ts, 'src/a.ts', before, after);
  assert.equal(result.sharedNames, 2);
  assert.equal(result.examinedNames, 1);
  assert.equal(result.match.unit, 'src/a.ts#a');
  assert.notEqual(result.match.before.digest, result.match.after.digest);
});

test('rejects unchanged definitions, new-only functions, unsupported calls and test paths', () => {
  assert.equal(firstClosureChange(ts, 'src/a.ts', 'function a(x: number){return x;}', '// comment\nfunction a(x: number){return x;}').match, null);
  assert.equal(firstClosureChange(ts, 'src/a.ts', '', 'function a(x: number){return x;}').match, null);
  assert.equal(firstClosureChange(ts, 'src/a.ts', 'function a(x: number){return Date.now();}', 'function a(x: number){return Date.now()+1;}').match, null);
  assert(production('src/leaf.ts'));
  for (const path of ['src/leaf.test.ts', 'src/leaf.d.ts', 'src/fixtures/leaf.ts', 'src/leaf.tsx']) assert(!production(path));
});
