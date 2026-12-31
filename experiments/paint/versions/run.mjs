import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { here } from './storage.mjs';
import { archive } from './checks.mjs';

const input = process.argv[2];
let dir;
if (input) dir = resolve(input);
else {
  const out = execFileSync(process.execPath, [resolve(here, 'record.mjs')], { encoding: 'utf8' });
  console.log(out.trim());
  dir = out.split('\n')[0];
}
archive(dir);
