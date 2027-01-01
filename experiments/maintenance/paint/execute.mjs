import assert from 'node:assert/strict';
import vm from 'node:vm';
import { digest } from './source.mjs';

export const scripts = {
  reuse: ['start', 'flush:a', 'release:encode', 'release:commit?', 'flush:b'],
  timed: ['start', 'tick:1599', 'tick:1', 'pump'],
  snapshot: ['start', 'flush:a', 'edit', 'release:encode', 'pump', 'flush:b', 'pump'],
  gesture: ['start', 'flush:a', 'gesture:on', 'release:encode', 'release:commit?', 'gesture:off', 'edit', 'flush:b', 'pump'],
  plan: ['start', 'flush:a', 'pump', 'plan', 'flush:b', 'pump'],
  replaceWriting: ['start', 'flush:a', 'release:encode', 'replace', 'release:commit', 'release:clear'],
  replaceEncoding: ['start', 'flush:a', 'replace', 'release:encode'],
  stopEncoding: ['start', 'flush:a', 'stop', 'release:encode'],
  stopWriting: ['start', 'flush:a', 'release:encode', 'stop', 'release:commit'],
  parallel: ['start', 'flush:a', 'flush:b', 'pump'],
  failedCommit: ['start', 'flush:a', 'flush:b', 'release:encode', 'reject:commit', 'tick:8000', 'replace', 'pump'],
  failedChunk: ['start', 'flush:a', 'armChunkFailure', 'release:encode', 'pump'],
  nativeAsset: ['start', 'flush:a', 'pump', 'edit', 'flush:b', 'pump'],
  restored: ['restored', 'flush:a'],
};

function moduleExports(binary, imports, globals = {}) {
  const exports = {};
  binary.runInNewContext({
    exports, Error, Blob, ArrayBuffer, Uint8Array, Uint16Array, DataView, TextEncoder, TextDecoder,
    require(id) {
      if (!Object.hasOwn(imports, id)) throw Error('unmapped module ' + id);
      return imports[id];
    },
    ...globals,
  }, { timeout: 1000 });
  return exports;
}

export function modules(compiled) {
  return Object.fromEntries(Object.entries(compiled).map(([key, code]) =>
    [key, new vm.Script(code, { filename: key + '.cjs' })]));
}

function install(originals, assembly) {
  const core = { '@tauri-apps/api/core': { invoke: assembly.invoke } };
  const stream = originals.stream && moduleExports(originals.stream, core);
  const dependencies = { './raster': { encodeCanvas: assembly.encodeCanvas } };
  for (const [key, name] of [['document', './document'], ['layers', './layers'], ['paths', './path'], ['color', './wide-color']]) {
    if (originals[key]) dependencies[name] = moduleExports(originals[key], {});
  }
  if (stream) dependencies['./file-stream'] = stream;
  for (const name of ['adjustments', 'blend', 'color', 'cube', 'geometry', 'mask', 'plans', 'validation',
    'fill', 'generated-layer', 'mesh', 'puppet', 'text', 'document', 'layers', 'path', 'wide-color']) {
    dependencies['./' + name] ??= new Proxy({}, {
      get(_, property) { throw Error('unmodeled project dependency ' + name + '.' + String(property)); },
    });
  }
  const project = moduleExports(originals.project, dependencies);
  const recoveryImports = { ...core, './project': project };
  if (stream) recoveryImports['./file-stream'] = stream;
  return moduleExports(originals.recovery, recoveryImports, assembly.globals);
}

function fixtureDocument({ version, project = 'A', mode, emit }) {
  const label = 'fixture-' + project + '-v' + version;
  const tile = { revision: version, kind: 'srgb', canvas: { label } };
  const surface = {
    width: 1, height: 1, wide: mode === 'native',
    edits: new Map(mode === 'blank' ? [] : [[0, tile]]),
    retainForReading() {
      emit('retain', label);
      return { surface: this, release: () => emit('releaseRetained', label) };
    },
  };
  if (mode === 'native') {
    surface.source = { kind: 'p3', nativeAsset: { fileId: 31, offset: 7, size: 4, type: 'fixture' } };
  }
  return {
    id: project, projectId: 'fixture-project-' + project, name: label,
    frame: { x: 0, y: 0, width: 1, height: 1 },
    layers: [{ kind: 'raster', id: 'fixture-layer', name: 'fixture-layer', surface, visible: true,
      locked: false, opacity: 1, placement: { x: 0, y: 0, turn: 0, flipX: false, flipY: false } }],
  };
}

function manifestBytes(buffer, kind) {
  let offset = 0;
  const bytes = Buffer.from(buffer);
  if (kind !== 'update') {
    assert(bytes.subarray(0, 4).equals(Buffer.from('PRD1')));
    offset = 6 + bytes.readUInt16LE(4);
  }
  assert(bytes.subarray(offset, offset + 4).equals(Buffer.from('PNT1')));
  const prefix = bytes.subarray(offset, offset + 8 + bytes.readUInt32LE(offset + 4));
  const manifest = JSON.parse(prefix.subarray(8, prefix.length));
  assert.equal(manifest.layers.length, 1);
  return { label: manifest.name, version: manifest.version, prefix };
}

export async function execute(originals, actions, options = {}) {
  const events = [];
  const gates = [];
  const timers = new Map();
  const tickets = new Map();
  const assets = new Set();
  const results = {};
  const listeners = new Set();
  const payload = [];
  let stored = null;
  let logicalTime = 0;
  let timerNumber = 0;
  let ticketNumber = 0;
  let assetNumber = 0;
  let failedChunk = false;
  let armedNativeOutcome = options.publication;
  const emit = (...values) => events.push(values);
  const { mode } = options;
  const makeDoc = (version, project) => fixtureDocument({ version, project, mode, emit });
  let snapshot = { doc: makeDoc(0, 'A'), version: 0, planVersion: 0, selectedId: 'fixture-layer', dirty: true, previewing: false };
  function change(next) {
    snapshot = next;
    for (const listener of listeners) listener();
  }
  function gate(kind) {
    return new Promise((resolve, reject) => {
      gates.push({ kind, resolve, reject });
      emit('gate', kind);
    });
  }
  function release(kind, { reject = false, optional = false } = {}) {
    const index = gates.findIndex(item => item.kind === kind);
    if (optional && index < 0) return;
    assert(index !== -1, 'no pending ' + kind);
    const [item] = gates.splice(index, 1);
    emit('release', kind, reject ? 'error' : 'ok');
    if (reject) item.reject(Error('controlled ' + kind + ' failure'));
    else item.resolve();
  }
  function remember(value, assetIds) {
    stored = value.label;
    for (const id of assetIds) assets.add(id);
    emit('visible', value.label);
  }
  async function commit(kind, bytes, assetIds) {
    const value = manifestBytes(bytes, kind);
    payload.push({ manifest: value.label, prefixHex: value.prefix.toString('hex'), prefixSha256: digest(value.prefix) });
    emit('attempt', value.label, kind, value.version, bytes.length);
    const observation = armedNativeOutcome;
    armedNativeOutcome = undefined;
    if (observation) {
      assert.equal(digest(value.prefix), observation.prefixSha256, 'Rust bridge prefix drift');
      if (observation.present) remember(value, assetIds);
      emit('nativeResult', observation.id, observation.ok ? 'ok' : 'error');
      if (!observation.ok) throw Error('controlled native error: ' + observation.errorKind);
      return;
    }
    await gate('commit');
    remember(value, assetIds);
  }

  async function invoke(command, args) {
    switch (command) {
      case 'write_recovery':
        return commit('raw', Buffer.from(args), []);
      case 'start_recovery_stream': {
        const id = ++ticketNumber;
        tickets.set(id, { parts: [], assets: [] });
        emit('startTicket', id, 'stream', [], []);
        return { id, name: 'fixture' };
      }
      case 'start_recovery_update': {
        const ticket = ++ticketNumber;
        const ranges = args.sources ?? [];
        const copied = new Set(options.fallback ? [] : ranges.map(value => value.index));
        const missing = [...args.assets].flatMap(({ id }, index) => assets.has(id) || copied.has(index) ? [] : [index]);
        tickets.set(ticket, { parts: [], assets: args.assets.map(asset => asset.id) });
        emit('startTicket', ticket, 'update', missing, JSON.parse(JSON.stringify(ranges)));
        return { ticket, missing };
      }
      case 'append_file_stream':
      case 'append_recovery_chunk': {
        const data = Buffer.from(args);
        const ticket = data.readUInt32LE(0);
        const session = tickets.get(ticket);
        assert(session, 'append ticket missing');
        emit('chunk', ticket, data.length - 4);
        if (failedChunk) throw Error('controlled append failure');
        session.parts.push(data.subarray(4));
        return;
      }
      case 'finish_file_stream':
      case 'commit_recovery_update': {
        const ticket = args.ticket ?? args.id;
        const session = tickets.get(ticket);
        assert(session, 'finish ticket missing');
        tickets.delete(ticket);
        return commit(command === 'finish_file_stream' ? 'stream' : 'update', Buffer.concat(session.parts), session.assets);
      }
      case 'cancel_file_stream':
      case 'cancel_recovery_update': {
        const ticket = args.ticket ?? args.id;
        emit('cancelTicket', ticket, tickets.delete(ticket));
        return;
      }
      case 'clear_recovery':
        emit('clearRequested', stored);
        await gate('clear');
        stored = null;
        assets.clear();
        emit('cleared');
        return;
      case 'read_file_stream_range':
        assert.equal(args.id, 31);
        assert.equal(args.offset, 7);
        assert.equal(args.length, 4);
        emit('readRange', args.id, args.offset, args.length);
        return Uint8Array.from([4, 9, 2, 7]).buffer;
      default:
        emit('unsupportedInvoke', command);
        throw Error('unmodeled Tauri command ' + command);
    }
  }

  const { ProjectRecovery } = install(originals, {
    invoke,
    async encodeCanvas(canvas) {
      emit('encodeCanvas', canvas.label);
      await gate('encode');
      return new Blob([canvas.label], { type: 'image/png' });
    },
    globals: {
      performance: { now: () => logicalTime },
      setTimeout(run, delay) { timers.set(++timerNumber, { run, due: logicalTime + delay }); return timerNumber; },
      clearTimeout(id) { timers.delete(id); },
      crypto: { randomUUID: () => (++assetNumber).toString(16).padStart(32, '0') },
      opaqueAfterEncode() { emit('opaque'); throw Error('controlled external guard unavailable'); },
    },
  });
  const recovery = new ProjectRecovery({
    getSnapshot: () => snapshot,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  });
  recovery.subscribe(() => {
    const status = recovery.getStatus();
    if (status.state === 'error') emit('status', status.state, status.message);
    else emit('status', status.state);
  });
  function result(label, promise) {
    assert(!Object.hasOwn(results, label), label);
    results[label] = 'pending';
    promise.then(value => { results[label] = value ?? 'done'; }, error => { results[label] = 'error:' + error.message; });
  }
  function tick(ms) {
    logicalTime += ms;
    for (const [id, timer] of timers) {
      if (timer.due > logicalTime) continue;
      timers.delete(id);
      emit('timer', timer.due);
      timer.run();
    }
  }
  async function settle() {
    await new Promise(resolve => setImmediate(resolve));
    await new Promise(resolve => setImmediate(resolve));
  }
  async function pump() {
    for (let remaining = 8; gates.length; remaining--) {
      assert(remaining > 0, 'scope requires a further controlled action');
      release(gates[0].kind);
      await settle();
    }
  }
  function observe() {
    return {
      active: recovery.available, status: recovery.getStatus().state, writing: Boolean(recovery.writing),
      hasDraft: recovery.hasDraft, gesture: recovery.capturingGesture, replacing: recovery.replacing,
      version: snapshot.version, plan: snapshot.planVersion,
      gates: gates.map(item => item.kind), pendingTimers: [...timers.values()].map(({ due }) => due),
      stored, openTickets: [...tickets.keys()], results: { ...results },
    };
  }

  const steps = [];
  for (const action of actions) {
    const [name, arg] = action.split(':');
    const before = observe();
    const eventStart = events.length;
    if (name === 'start' || name === 'restored') {
      if (name === 'restored') stored = snapshot.doc.name;
      recovery.start(name === 'restored');
    } else if (name === 'stop') recovery.stop();
    else if (name === 'gesture') recovery.gesture(arg === 'on');
    else if (name === 'flush') result(arg, recovery.flush());
    else if (name === 'edit') change({ ...snapshot, doc: makeDoc(snapshot.version + 1, 'A'), version: snapshot.version + 1 });
    else if (name === 'plan') change({ ...snapshot, planVersion: snapshot.planVersion + 1 });
    else if (name === 'replace') result('replace', recovery.replaceDocument(() => {
      emit('replacement', 'B');
      change({ ...snapshot, doc: makeDoc(0, 'B'), dirty: false, version: 0 });
    }));
    else if (name === 'release') release(arg.replace(/\?$/, ''), { optional: arg.endsWith('?') });
    else if (name === 'reject') release(arg, { reject: true });
    else if (name === 'tick') tick(Number(arg));
    else if (name === 'pump') await pump();
    else if (name === 'armChunkFailure') failedChunk = true;
    else throw Error('unknown fixture step ' + action);
    await settle();
    steps.push({ action, before, after: observe(), events: events.slice(eventStart) });
  }
  assert.deepEqual(gates.map(item => item.kind), []);
  assert(Object.values(results).every(value => value !== 'pending'));
  return { steps, payload };
}
