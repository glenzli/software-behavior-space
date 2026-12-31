import assert from 'node:assert/strict';
import { FilePort, manifest } from '../port.mjs';

// One disposable destination. Dispatch on the commands actually issued, not
// on revision identifiers. Distinct tickets keep manual saves and drafts apart.
export class HistoricalPort extends FilePort {
  constructor() {
    super('finish');
  }
  transport = null;
  storage = null;
  writes = 0;
  legacy = null;
  parts = null;
  async invoke(cmd, args) {
    switch (cmd) {
      case 'save_file':
        this.transport = 'single';
        return super.invoke(cmd, args).then((name) => {
          if (name === null) throw new Error('injected write failure');
          return name;
        });
      case 'start_file_stream':
        this.transport = 'stream';
        break;
      case 'write_recovery':
        this.storage = 'single';
        this.legacy = Buffer.from(args);
        this.writes++;
        return;
      case 'start_recovery_stream':
        this.storage = 'stream';
        this.parts = [];
        return { id: 7, name: 'draft' };
      case 'append_file_stream': {
        const packet = Buffer.from(args);
        if (packet.readUInt32LE(0) !== 7) break;
        this.parts.push(packet.subarray(4));
        return;
      }
      case 'finish_file_stream':
        if (args.id !== 7) break;
        this.legacy = Buffer.concat(this.parts);
        this.parts = null;
        this.writes++;
        return;
      case 'read_recovery':
        if (this.storage === 'single') return Uint8Array.from(this.legacy).buffer;
        return this.legacy ? { id: 8, name: 'draft', length: this.legacy.length } : null;
      case 'read_file_stream_chunk':
        assert.equal(args.id, 8);
        return Uint8Array.from(this.legacy).buffer;
      case 'close_file_read':
        assert.equal(args.id, 8);
        return;
      case 'start_recovery_update':
        this.storage = Object.hasOwn(args, 'sources') ? 'incremental+ranges' : 'incremental';
        return super.invoke(cmd, { ...args, sources: args.sources ?? [] });
      case 'commit_recovery_update':
        await super.invoke(cmd, args);
        this.writes++;
        return;
      case 'clear_recovery':
        this.legacy = null;
        break;
    }
    return super.invoke(cmd, args);
  }
  draftBytes() {
    if (this.draft) return this.draft.bytes;
    if (!this.legacy) return null;
    assert.equal(this.legacy.toString('ascii', 0, 4), 'PRD1');
    return this.legacy.subarray(6 + this.legacy.readUInt16LE(4));
  }
}

export const projection = (doc) => ({
  layer: doc.layers[0].name,
  checked: !!doc.plans?.some((p) => p.id === 'choice' && p.selected.length > 0),
  style: !!doc.plans?.some((p) => p.id === 'style' && p.styleSource),
});

// Parse the emitted manifest independently of the product decoder.
export function checkBytes(bytes, doc, initialId) {
  const name = manifest(bytes);
  const raw = JSON.parse(bytes.toString('utf8', 8));
  const view = projection(doc);
  assert.equal(name, view.layer);
  assert.deepEqual(projection(raw), view);
  assert.equal(raw.projectId, doc.projectId);
  return { ...view, identity: !!initialId && doc.projectId === initialId, format: raw.version };
}
