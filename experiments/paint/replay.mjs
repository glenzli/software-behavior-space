import { explore } from '../../src/graph.mjs';
import { design } from './model.mjs';
import { loadPaint } from './load.mjs';
import { controlledIO } from './port.mjs';
import { driver } from './driver.mjs';
import { mutations } from './faults.mjs';

const [name, ...args] = process.argv.slice(2);
const path = args.filter((a) => !a.startsWith('--'));
const mutation = args.find((a) => a.startsWith('--fault='))?.slice(8);
const gate = args.includes('--before-encode') ? 'start' : 'finish';
if (
  !path.length ||
  path.length > 12 ||
  (mutation && !Object.hasOwn(mutations, mutation)) ||
  args.some((a) => a.startsWith('--') && a !== '--before-encode' && a !== '--fault=' + mutation)
)
  throw new Error(
    'usage: npm run replay -- background start edit ok [--before-encode] [--fault=ack-current]',
  );
const graph = explore(design(name), path.length);
const api = await loadPaint();
const result = await controlledIO((select) =>
  driver(api, select)(graph, path, { gate, mutation, log: true, checkBusy: true }),
);
api.checkSources();
console.log(JSON.stringify({ design: name, gate, mutation, path, ...result }, null, 2));
if (Boolean(result.mismatch) !== Boolean(mutation)) process.exitCode = 1;
