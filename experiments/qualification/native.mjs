// Fresh worker for each native slice. No filesystem access to prior evidence, plans or outcomes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { runNative } from './judge/index.mjs';

const { modules, rows, compiler } = JSON.parse(readFileSync(0, 'utf8'));
const path = process.argv[2];
assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'), compiler);
const ts = createRequire(import.meta.url)(path);
process.stdout.write(JSON.stringify(runNative(ts, modules, rows)));
