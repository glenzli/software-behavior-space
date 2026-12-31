import assert from 'node:assert/strict';
import { setTimeout as watchdog, clearTimeout as clear } from 'node:timers';
import { fixture } from '../driver.mjs';
import { FilePort, manifest } from '../port.mjs';

// Run the actual save and transferFile closures. The I/O port suspends publication
// while the editor remains usable. The learner only receives the public projection.
function visible(doc) {
  const p = doc.plans[0];
  assert.deepEqual(p.selected, p.selected.length ? [p.layers[0].id] : []);
  return { layer: doc.layers[0].name, checked: p.selected.length === 1 };
}

export async function observePath(api, selectPort, path) {
  const editor = fixture(api),
    port = new FilePort('finish');
  selectPort(port);
  const doc = editor.getSnapshot().doc;
  const candidate = new api.EditorStore().getSnapshot().doc.layers[0];
  editor.replace(
    {
      ...doc,
      plans: [
        { id: 'probe', name: 'choice', frame: doc.frame, layers: [candidate], selected: [], adopted: [] },
      ],
    },
    true,
  );
  const recovery = new api.ProjectRecovery(editor);
  let task, message;
  const save = api.bind({
    ...api,
    editor,
    recovery,
    setTransfer(s) {
      if (!s) task.done.resolve();
    },
    setMessage(m) {
      message = m;
    },
  });
  const deadline = Promise.withResolvers();
  const timeout = watchdog(() => deadline.reject(new Error('save timed out ' + path.join(' '))), 3000);
  const wait = (...promises) => Promise.race([...promises, deadline.promise]);
  recovery.start(false);
  const trace = [];
  try {
    for (const a of path) {
      const s = editor.getSnapshot();
      let file = null;
      switch (a) {
        case 'edit':
          editor.editLayer(s.doc.layers[0].id, 'rename', (l) => ({
            ...l,
            name: l.name === 'Base' ? 'B' : 'Base',
          }));
          break;
        case 'toggle':
          editor.editPlans((plans) =>
            plans.map((p) => ({ ...p, selected: p.selected.length ? [] : [candidate.id] })),
          );
          break;
        case 'undo':
          assert.ok(s.undoLabel);
          editor.undo();
          break;
        case 'redo':
          assert.ok(s.redoLabel);
          editor.redo();
          break;
        case 'start': {
          assert.ok(!task);
          const ready = Promise.withResolvers();
          task = { done: Promise.withResolvers(), release: Promise.withResolvers(), commits: port.commits };
          port.block = () => {
            ready.resolve();
            return task.release.promise;
          };
          save();
          await wait(ready.promise, task.done.promise);
          assert.ok(port.writer, message);
          break;
        }
        case 'ok': {
          task.release.resolve();
          await wait(task.done.promise);
          assert.equal(port.commits, task.commits + 1, message);
          task = null;
          const name = manifest(port.file);
          file = visible(JSON.parse(port.file.toString('utf8', 8)));
          assert.equal(file.layer, name);
          assert.deepEqual(visible(await api.decodeProject(new Blob([port.file]))), file);
          break;
        }
        default:
          throw new Error('unknown input ' + a);
      }
      const t = editor.getSnapshot();
      trace.push({
        view: {
          ...visible(t.doc),
          dirty: t.dirty,
          undo: !!t.undoLabel,
          redo: !!t.redoLabel,
          pending: !!port.writer,
        },
        file,
      });
    }
    return trace;
  } finally {
    recovery.stop();
    try {
      if (task) {
        port.fail = true;
        task.release.resolve();
        await wait(task.done.promise);
      }
    } finally {
      clear(timeout);
    }
  }
}
