import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { here, digest } from './archive.mjs';
export const benchmarkCode = () =>
  digest(
    [
      'measure.mjs',
      'timing.mjs',
      'clock.cpp',
      'operators.mjs',
      'symmetry.mjs',
      'compose.mjs',
      'contract.mjs',
      'bridge.mjs',
      '../../src/contracts/symmetry.mjs',
      '../../src/contracts/finite.mjs',
    ].map((file) => readFileSync(join(here, file), 'utf8')),
  );
