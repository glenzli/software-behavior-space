import { resolve } from 'node:path';
import { verify } from '../experiments/paint/versions/checks.mjs';
import { evidence } from '../experiments/paint/versions/storage.mjs';
const input = process.argv.slice(2).find((a) => !a.startsWith('--'));
verify(input ? resolve(input) : evidence, process.argv.includes('--live'));
