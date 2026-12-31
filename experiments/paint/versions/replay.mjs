import assert from 'node:assert/strict';
import { setTimeout as watchdog, clearTimeout as clear } from 'node:timers';
import { fixture } from '../driver.mjs';
import { HistoricalPort, projection, checkBytes } from './port.mjs';
import { key } from './schedule.mjs';

function changePlan(api, editor, kind) {
  const doc = editor.getSnapshot().doc;
  const layer = new api.EditorStore().getSnapshot().doc.layers[0];
  editor.editPlans((plans) => {
    if (kind === 'toggle' && plans.some((p) => p.id === 'choice')) {
      return plans.map((p) =>
        p.id === 'choice' ? { ...p, selected: p.selected.length ? [] : [p.layers[0].id] } : p,
      );
    }
    const style = kind === 'style';
    if (style) assert.ok(doc.artworkRevision);
    return [
      ...plans,
      {
        id: style ? 'style' : 'choice',
        name: kind,
        frame: doc.frame,
        layers: [layer],
        adopted: [],
        selected: style ? [] : [layer.id],
        ...(style ? { styleSource: doc.artworkRevision } : {}),
      },
    ];
  });
}

function rename(editor) {
  const layer = editor.getSnapshot().doc.layers[0];
  editor.editLayer(layer.id, 'rename', (l) => ({ ...l, name: l.name === 'Base' ? 'B' : 'Base' }));
}

export async function runTrace(api, select, path) {
  const editor = fixture(api);
  const id = editor.getSnapshot().doc.projectId;
  const port = new HistoricalPort();
  select(port);
  const recovery = new api.ProjectRecovery(editor);
  let task,
    message,
    busy = false;
  const save = api.bind({
    ...api,
    editor,
    recovery,
    setTransfer(s) {
      if (!s) task.done.resolve();
    },
    setBusy(s) {
      busy = s;
      if (!s) task.done.resolve();
    },
    setMessage(s) {
      message = s;
    },
  });
  const timeout = Promise.withResolvers();
  const timer = watchdog(() => timeout.reject(new Error('save timeout ' + key(path))), 4000);
  const wait = (...promises) => Promise.race([...promises, timeout.promise]);
  const log = {};
  recovery.start(false);
  try {
    for (const [i, a] of path.entries()) {
      const before = editor.getSnapshot();
      const k = key(path.slice(0, i + 1));
      if (busy) assert.ok(a === 'ok' || a === 'fail');
      switch (a) {
        case 'edit':
          rename(editor);
          break;
        case 'undo':
          assert.ok(before.undoLabel);
          editor.undo();
          if (path[i - 1] === 'ok') log[k] = { dirty: editor.getSnapshot().dirty };
          break;
        case 'redo':
          assert.ok(before.redoLabel);
          editor.redo();
          break;
        case 'toggle':
        case 'style':
          changePlan(api, editor, a);
          break;
        case 'start': {
          assert.ok(!task);
          const gate = Promise.withResolvers();
          task = {
            release: Promise.withResolvers(),
            done: Promise.withResolvers(),
            commits: port.commits,
            file: port.file,
          };
          port.block = () => {
            gate.resolve();
            return task.release.promise;
          };
          port.fail = false;
          save();
          await wait(gate.promise, task.done.promise);
          assert.ok(port.writer, message);
          log[k] = { busy, transport: port.transport };
          break;
        }
        case 'ok':
        case 'fail': {
          port.fail = a === 'fail';
          task.release.resolve();
          await wait(task.done.promise);
          assert.equal(port.commits, task.commits + Number(a === 'ok'), message);
          if (a === 'ok') {
            const doc = await api.decodeProject(new Blob([port.file]));
            log[k] = { ...checkBytes(port.file, doc, id), dirty: editor.getSnapshot().dirty };
          } else {
            assert.equal(port.file, task.file);
            assert.match(message, /injected write failure/);
            log[k] = { dirtyPreserved: editor.getSnapshot().dirty === before.dirty };
          }
          task = null;
          break;
        }
        case 'race':
        case 'flush': {
          assert.equal(i, path.length - 1);
          assert.equal(port.writes, 0);
          assert.ok(before.dirty);
          const writing = recovery.flush();
          if (a === 'race') rename(editor);
          const completed = await wait(writing);
          const bytes = port.draftBytes();
          let read = null;
          if (bytes) {
            const restored = await api.readRecovery();
            assert.equal(restored.selectedId, restored.doc.layers[0].id);
            read = checkBytes(bytes, restored.doc, id);
          }
          if (a === 'race') {
            log[k] = { completed, recovered: read?.layer ?? null, writes: port.writes };
          } else {
            assert.ok(completed && read);
            const { format, ...data } = read;
            log[k] = { ...data, storage: port.storage };
          }
          break;
        }
        default:
          throw new Error('invalid action ' + a);
      }
    }
    return { log, file: port.file, projectId: id, view: projection(editor.getSnapshot().doc) };
  } finally {
    recovery.stop();
    try {
      if (task) {
        port.fail = true;
        task.release.resolve();
        await wait(task.done.promise);
      }
    } finally {
      clear(timer);
    }
  }
}

export async function capabilities(api, select) {
  const store = fixture(api);
  const { log } = await runTrace(api, select, ['start']);
  return {
    busy: log.start.busy,
    plans: typeof store.editPlans === 'function',
    style: !!store.getSnapshot().doc.artworkRevision,
  };
}
