import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { setTimeout as watchdog, clearTimeout as stopWatchdog } from 'node:timers';
import { FilePort, manifest } from './port.mjs';
import { base, editName, full } from './model.mjs';

const nameOf = (doc) => doc.layers[0].name;
export function fixture(api) {
  const store = new api.EditorStore();
  const doc = store.getSnapshot().doc;
  store.replace({ ...doc, layers: [{ ...doc.layers[0], name: base }] }, true);
  return store;
}

export async function readDraft(api, port) {
  const recovered = await api.readRecovery();
  if (!port.draft) {
    assert.equal(recovered, null);
    return null;
  }
  const layer = manifest(port.draft.bytes);
  assert.equal(nameOf(recovered.doc), layer);
  assert.equal(recovered.selectedId, recovered.doc.layers[0].id);
  // Start from a separate editor, in the same unsaved mode as App.tsx on restore.
  const restored = new api.EditorStore();
  restored.replace(recovered.doc, false, recovered.selectedId);
  assert.equal(restored.getSnapshot().dirty, true);
  return nameOf(restored.getSnapshot().doc);
}

// Bind the real transferFile and save functions to a command-ready UI closure.
// The test controls only the Tauri promise boundary, not the editor's saved version.
function manualSave(api, store, recovery, port, options) {
  let task,
    message = '',
    busy = false;
  const save = api.bind({
    ...api,
    editor: store,
    recovery,
    setTransfer(status) {
      if (!status) task.done.resolve();
    },
    setBusy(value) {
      busy = value;
      if (!value) task.done.resolve();
    },
    setMessage(value) {
      message = value;
    },
  });
  return {
    async start() {
      const ready = Promise.withResolvers();
      const release = Promise.withResolvers();
      task = { release, done: Promise.withResolvers() };
      port.block = () => {
        ready.resolve();
        return release.promise;
      };
      port.fail = false;
      const before = port.opens;
      save();
      await Promise.race([ready.promise, task.done.promise]);
      assert.equal(port.opens, before + 1, 'manual save did not start: ' + message);
      assert.ok(port.writer, 'blocked before reaching test gate: ' + message);
      if (options.busyDuringSave !== undefined) assert.equal(busy, options.busyDuringSave);
      options.onBusy?.(busy);
      if (options.checkBusy) {
        save();
        assert.equal(port.opens, before + 1, 'a second manual save was admitted');
      }
    },
    async end(fail) {
      const prior = port.file;
      const commits = port.commits;
      const cancels = port.cancels;
      port.fail = fail;
      task.release.resolve();
      await task.done.promise;
      task = null;
      if (fail) {
        assert.equal(port.file, prior);
        assert.equal(port.commits, commits);
        assert.ok(port.cancels > cancels);
        assert.match(message, /injected write failure/);
        return 'write-failed';
      }
      assert.equal(port.commits, commits + 1, 'save failed: ' + message);
      const layer = manifest(port.file);
      const doc = await api.decodeProject(new Blob([port.file]));
      assert.equal(nameOf(doc), layer);
      return layer;
    },
    async reset() {
      if (!task) return;
      port.fail = true;
      task.release.resolve();
      await task.done.promise;
      task = null;
    },
  };
}

export function driver(api, selectPort) {
  return async function replay(graph, path, options = {}) {
    const port = new FilePort(options.gate ?? 'finish');
    selectPort(port);
    const store = fixture(api);
    const recovery = new api.ProjectRecovery(store);
    const manual = manualSave(api, store, recovery, port, options);
    const m = options.mutation;
    let edits = 0,
      failed = false,
      interrupted = false;
    let node = graph.root;
    const log = [];
    const observe = () => {
      const s = store.getSnapshot();
      return {
        layer: nameOf(s.doc),
        dirty: s.dirty,
        undo: !!s.undoLabel,
        redo: !!s.redoLabel,
        pending: port.writer !== null,
        draft: port.draft ? manifest(port.draft.bytes) : null,
      };
    };
    // All perturbations affect a disposable editor or port. None modifies Paint on disk.
    if (m === 'ack-current') {
      const mark = store.markSaved.bind(store);
      store.markSaved = () => mark(store.getSnapshot());
    }
    const timeout = Promise.withResolvers();
    const timer = watchdog(() => timeout.reject(new Error('save gate timed out: ' + path.join(' '))), 3000);
    const bounded = (promise) => Promise.race([promise, timeout.promise]);
    recovery.start(false);
    try {
      assert.deepEqual(observe(), full.state(node.state));
      for (const [i, a] of path.entries()) {
        const edge = node.edges.get(a);
        if (!edge) throw new Error('illegal action: ' + path.slice(0, i + 1).join(' '));
        let output = null;
        const s = store.getSnapshot();
        switch (a) {
          case 'edit': {
            const name = editName(++edits);
            store.editLayer(s.doc.layers[0].id, 'rename ' + name, (l) => ({ ...l, name }));
            break;
          }
          case 'undo':
            store.undo();
            break;
          case 'redo':
            if (!(m === 'drop-redo' && port.commits)) store.redo();
            break;
          case 'start':
            await bounded(manual.start());
            break;
          case 'ok':
            if (m === 'write-current') {
              assert.equal(port.gate, 'finish');
              port.writer = [Buffer.from(await (await api.encodeProject(s.doc)).arrayBuffer())];
            }
            output = await bounded(manual.end(false));
            if (m === 'clear-draft') port.draft = null;
            if (m === 'third-save' && port.commits === 3) store.replace(store.getSnapshot().doc, false);
            if (m === 'retry-mark' && failed) store.replace(store.getSnapshot().doc, false);
            break;
          case 'fail':
            output = await bounded(manual.end(true));
            if (m === 'fail-mark') store.markSaved(s);
            failed = true;
            break;
          case 'flush':
          case 'interrupt': {
            const abort = a === 'interrupt';
            const old = port.draft;
            const count = port.draftFailures;
            port.interrupt = abort;
            const success = await bounded(recovery.flush());
            assert.equal(success, !abort);
            assert.equal(port.draftFailures, count + Number(abort));
            assert.equal(port.update, null);
            if (abort) assert.equal(port.draft, old);
            if (m === 'lose-draft' && abort) port.draft = null;
            if (m === 'retry-draft' && interrupted && !abort) port.draft = old;
            interrupted ||= abort;
            output = await readDraft(api, port);
            break;
          }
          default:
            throw new Error('no adapter: ' + a);
        }
        node = edge.to;
        const actual = { state: observe(), output };
        const expected = { state: full.state(node.state), output: edge.output };
        if (options.log) log.push({ action: a, expected, actual });
        if (!isDeepStrictEqual(actual, expected)) {
          return { mismatch: { path: path.slice(0, i + 1), expected, actual }, log };
        }
      }
      return { mismatch: null, log };
    } finally {
      recovery.stop();
      try {
        await bounded(manual.reset());
      } finally {
        stopWatchdog(timer);
      }
    }
  };
}
