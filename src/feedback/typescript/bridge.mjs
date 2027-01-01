// Narrow line protocol. Source arrives once, requests may name only fixed commands.
import { createInterface } from 'node:readline';
import { qualify } from './frontend.mjs';
import { prepare } from './native.mjs';

const input = createInterface({ input: process.stdin, terminal: false });
let run, source;
for await (const line of input) {
  try {
    const message = JSON.parse(line);
    if (!run) {
      if (message.op !== 'qualify' || !/^v24\./.test(process.version)) throw Error('TS_HOST');
      const q = qualify(Buffer.from(message.bytes, 'base64'));
      source = q.sourceReceipt.sourceSHA;
      run = prepare(q);
      console.log(JSON.stringify({ ir: q.ir, sourceReceipt: q.sourceReceipt, node: process.version }));
      continue;
    }
    const { state, action, op } = message;
    const { job, op: command } = action.params;
    if (message.source !== source || !['A', 'B'].includes(job)
        || !['start', 'finish', 'abort'].includes(command) || action.id !== command + '-' + job
        || !Array.isArray(state.held) || !['', 'A', 'B', 'AB'].includes(state.held.join(''))
        || state.held.some(id => !['A', 'B'].includes(id))
        || op !== (command === 'abort' && state.held.includes(job) ? 'acquire' : 'step')) {
      throw Error('TS_UNADMITTED_COMMAND');
    }
    const observation = await run(state, action);
    console.log(JSON.stringify({ source, action: action.id, observation }));
  } catch (error) {
    const code = error?.message;
    console.log(JSON.stringify({ error: /^TS_[A-Z_0-9]{1,64}$/.test(code) ? code : 'TS_UNQUALIFIED' }));
    break;
  }
}
