import assert from 'node:assert/strict';

// Test-only Tauri boundary. Each trace owns a fresh in-memory destination.
// A ticket transfers bytes independently from the controller and the reference model.
export function manifest(bytes) {
  assert.equal(bytes.toString('ascii', 0, 4), 'PNT1');
  const length = bytes.readUInt32LE(4);
  assert.equal(bytes.length, 8 + length, 'fixture must not carry binary assets');
  const doc = JSON.parse(bytes.toString('utf8', 8, 8 + length));
  assert.equal(doc.layers.length, 1);
  return doc.layers[0].name;
}

function payload(packet, id) {
  const bytes = Buffer.from(packet);
  assert.equal(bytes.readUInt32LE(0), id);
  return bytes.subarray(4);
}

export class FilePort {
  file = null;
  draft = null;
  writer = null;
  update = null;
  interrupt = false;
  opens = 0;
  commits = 0;
  cancels = 0;
  draftFailures = 0;
  constructor(gate) {
    this.gate = gate;
  }

  async invoke(cmd, args) {
    switch (cmd) {
      case 'save_file': {
        const packet = Buffer.from(args);
        this.opens++;
        this.writer = [packet.subarray(2 + packet.readUInt16LE(0))];
        await this.block();
        if (this.fail) {
          this.writer = null;
          return null;
        }
        this.file = this.writer[0];
        this.commits++;
        this.writer = null;
        return 'fixture.paintdoc';
      }
      case 'start_file_stream':
        assert.equal(this.writer, null);
        this.opens++;
        this.writer = [];
        if (this.gate === 'start') await this.block();
        return { id: 1, name: 'fixture.paint' };
      case 'append_file_stream':
        this.writer.push(payload(args, 1));
        return;
      case 'finish_file_stream':
        assert.equal(args.id, 1);
        if (this.gate === 'finish') await this.block();
        if (this.fail) throw new Error('injected write failure');
        this.file = Buffer.concat(this.writer);
        this.writer = null;
        this.commits++;
        return;
      case 'cancel_file_stream':
        assert.equal(args.id, 1);
        this.writer = null;
        this.cancels++;
        return;
      case 'start_recovery_update':
        assert.equal(this.update, null);
        assert.deepEqual(args.assets, []);
        assert.deepEqual(args.sources, []);
        this.update = { args, parts: [] };
        return { ticket: 2, missing: [] };
      case 'append_recovery_chunk':
        this.update.parts.push(payload(args, 2));
        return;
      case 'commit_recovery_update': {
        assert.equal(args.ticket, 2);
        const { args: meta, parts } = this.update;
        const bytes = Buffer.concat(parts);
        assert.equal(bytes.length, meta.prefixBytes);
        if (this.interrupt) {
          this.draftFailures++;
          throw new Error('injected draft interruption');
        }
        this.draft = { bytes, selectedId: meta.selectedId };
        this.update = null;
        return;
      }
      case 'cancel_recovery_update':
        assert.equal(args.ticket, 2);
        this.update = null;
        return;
      case 'clear_recovery':
        this.draft = null;
        return;
      case 'read_recovery_snapshot':
        return this.draft && { ticket: 3, selectedId: this.draft.selectedId, assets: [] };
      case 'read_recovery_prefix':
        assert.equal(args.ticket, 3);
        return Uint8Array.from(this.draft.bytes).buffer;
      case 'close_recovery_snapshot':
        assert.equal(args.ticket, 3);
        return;
      case 'read_recovery':
        return null;
      default:
        throw new Error('unmodeled Tauri request: ' + cmd);
    }
  }
}

// Standalone, single-flight test process. Freeze automatic timers to make flush explicit.
// Restore host globals after each batch, including when an assertion fails.
let active = false;
export async function controlledIO(callback) {
  if (active) throw new Error('concurrent driver use');
  active = true;
  const globals = ['window', 'isTauri', 'setTimeout', 'clearTimeout'];
  const saved = globals.map((k) => Object.getOwnPropertyDescriptor(globalThis, k));
  let current;
  try {
    globalThis.window = { __TAURI_INTERNALS__: { invoke: (cmd, args) => current.invoke(cmd, args) } };
    globalThis.isTauri = true;
    globalThis.setTimeout = () => Symbol('frozen timer');
    globalThis.clearTimeout = () => {};
    return await callback((port) => {
      current = port;
    });
  } finally {
    globals.forEach((key, i) => {
      if (saved[i]) Object.defineProperty(globalThis, key, saved[i]);
      else delete globalThis[key];
    });
    active = false;
  }
}
