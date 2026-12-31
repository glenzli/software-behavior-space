// This function is executed inside a blank offline Chromium page. Only Paint
// performs the edits. Expected outputs and equivalence classes live in Node.
export async function experiment(api, { side = 12, axes = ['x'], limit = 512 }) {
  const { EditorStore } = api.store;
  const { blankDocument, setLayerMask, layerMask } = api.document;
  const { BrushStroke, defaultBrush } = api.brush;
  const { combineMask } = api.mask;
  const { CanvasRenderer } = api.renderer;
  const { encodeProject, decodeProject } = api.project;
  const canvas = document.createElement('canvas'),
    renderer = new CanvasRenderer(canvas);
  const read = document.createElement('canvas');
  read.width = read.height = side;
  const ctx = read.getContext('2d', { willReadFrequently: true });
  const frame = { x: 0, y: 0, width: side, height: side };
  function mask(bits, axis) {
    let out = { ...frame };
    for (let i = 0; i < 3; i++)
      if (!(bits & (1 << i))) {
        const rect = { ...frame, [axis]: (i * side) / 3, [axis === 'x' ? 'width' : 'height']: side / 3 };
        out = combineMask(frame, out, { kind: 'rect', rect }, 'subtract');
      }
    return out;
  }
  function stroke(layer, selection) {
    const paint = new BrushStroke(
      layer,
      { ...defaultBrush, pressure: false, size: side * 3, hardness: 1, color: '#ffffff', opacity: 1 },
      selection,
    );
    paint.add({ x: side / 2, y: side / 2, pressure: 1 });
    const change = paint.finish();
    if (!change) throw Error('no brush patch');
    return change;
  }
  const doc = (editor) => editor.getSnapshot().doc,
    first = (editor) => doc(editor).layers[0];
  function start(p, m, h, axis) {
    const editor = new EditorStore(),
      initial = blankDocument('sample', side, side);
    const layer = initial.layers[0];
    stroke(layer, mask(p, axis));
    editor.replace({ ...initial, layers: [setLayerMask(layer, mask(h, axis))] });
    editor.editLayer(layer.id, 'apply', (l) => setLayerMask(l, mask(m, axis)));
    return editor;
  }
  function remove(e) {
    e.editLayer(first(e).id, 'clear', (l) => setLayerMask(l, null));
  }
  function fill(e) {
    e.commitPixels('brush', stroke(first(e), frame));
  }
  function pixels(editor) {
    renderer.render(doc(editor), frame, side, side);
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(canvas, 0, 0);
    return ctx.getImageData(0, 0, side, side).data;
  }
  function view(editor, axis) {
    const rgba = pixels(editor);
    const values = [null, null, null];
    for (let y = 0; y < side; y++)
      for (let x = 0; x < side; x++) {
        const i = 4 * (y * side + x),
          stripe = Math.floor(((axis === 'x' ? x : y) * 3) / side);
        const alpha = rgba[i + 3];
        values[stripe] ??= alpha;
        if (
          values[stripe] !== alpha ||
          !(alpha === 0 || alpha === 255) ||
          rgba[i] !== alpha ||
          rgba[i + 1] !== alpha ||
          rgba[i + 2] !== alpha
        )
          throw Error(
            'unexpected RGBA at ' +
              [x, y] +
              ' ' +
              rgba.slice(i, i + 4) +
              ' band ' +
              stripe +
              ' expected ' +
              values[stripe],
          );
      }
    return values.reduce((v, c, i) => v + (c ? 1 << i : 0), 0);
  }
  async function reopen(e) {
    const file = await encodeProject(doc(e));
    const restored = new EditorStore();
    restored.replace(await decodeProject(file));
    return restored;
  }
  function featherSamples() {
    const examples = [];
    for (const layout of ['x', 'y', 'grid'])
      for (let bits = 0; bits < (layout === 'grid' ? 512 : 8); bits++) {
        const e = start(7, 7, 7, 'x');
        let area = { ...frame };
        if (layout === 'grid') {
          const edge = side / 3;
          for (let k = 0; k < 9; k++)
            if (!(bits & (1 << k))) {
              const rect = { x: (k % 3) * edge, y: Math.floor(k / 3) * edge, width: edge, height: edge };
              area = combineMask(frame, area, { kind: 'rect', rect }, 'subtract');
            }
        } else area = mask(bits, layout);
        e.editLayer(first(e).id, 'apply', (l) => setLayerMask(l, area));
        const samples = [];
        for (const radius of [0, 1, 2, 3]) {
          e.editLayer(first(e).id, 'feather', (l) => api.document.setLayerMaskFeather(l, radius));
          const data = pixels(e),
            alpha = [];
          for (let i = 3; i < data.length; i += 4) alpha.push(data[i]);
          samples.push(alpha);
        }
        examples.push({ layout, bits, samples });
      }
    return examples;
  }
  // Apply the same full-cover stroke until the first refusal. No threshold is
  // passed in by the parser. Try a subtract stroke on both sides of the frontier.
  async function saturation() {
    const e = start(7, 7, 7, 'x'),
      shape = { kind: 'stroke', points: [{ x: side / 2, y: side / 2 }], diameter: side * 3 };
    function edit(editor, mode) {
      let next;
      try {
        next = combineMask(frame, layerMask(first(editor)), shape, mode);
      } catch (error) {
        return { ok: false, error: error.message };
      }
      editor.editLayer(first(editor).id, 'mask', (l) => setLayerMask(l, next));
      return { ok: true };
    }
    function describe(editor) {
      const layer = first(editor),
        m = layer.mask;
      return {
        view: view(editor, 'x'),
        box: [m.x, m.y, m.width, m.height, m.feather ?? 0],
        edits: m.edits?.length ?? 0,
        undo: editor.getSnapshot().undoLabel ?? null,
      };
    }
    async function checkPoint(editor) {
      const state = describe(editor);
      const opened = await reopen(editor);
      const loaded = describe(opened);
      const next = edit(opened, 'subtract');
      const after = view(opened, 'x');
      return { state, loaded, next, after };
    }
    const steps = [],
      rotation = [];
    function testAngles(editor) {
      for (const [x, y] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [2, 2],
      ])
        for (const angle of [0, 15, 45, 90, 135, 180, -30, -90]) {
          const layer = first(editor);
          const current = layerMask({
            ...layer,
            placement: api.geometry.withLayerAngle({ ...layer.placement, x, y }, angle),
          });
          const inputs = Object.fromEntries(
            Object.entries(current).map(([name, value]) => [name, !!value]),
          );
          let ok = true,
            error = null;
          try {
            combineMask(frame, current, shape, 'subtract');
          } catch (ex) {
            ok = false;
            error = ex.message;
          }
          rotation.push({ angle, x, y, inputs, edits: current.edits.length, ok, error });
        }
    }
    for (let i = 0; i <= 1024; i++) {
      const before = describe(e);
      const attempt = edit(e, 'add');
      steps.push({ strokes: i, edits: before.edits, view: before.view, ...attempt });
      if (!attempt.ok) {
        const full = await checkPoint(e);
        testAngles(e);
        e.undo();
        const prior = await checkPoint(e);
        testAngles(e);
        e.undo();
        testAngles(e);
        e.redo();
        e.redo();
        const redo = describe(e);
        const original = edit(e, 'subtract');
        const replace = edit(e, 'replace');
        const replaced = describe(e);
        const afterReplace = edit(e, 'subtract');
        return {
          steps,
          rotation,
          prior,
          full,
          redo,
          original,
          replace,
          replaced,
          afterReplace,
          afterReplaceView: view(e, 'x'),
        };
      }
    }
    return { steps, unresolved: true };
  }
  const rows = [];
  try {
    for (const axis of axes)
      for (let id = 0; id < limit; id++) {
        const p = (id >> 6) & 7,
          m = (id >> 3) & 7,
          h = id & 7;
        const e = start(p, m, h, axis);
        const l = first(e);
        const info = [
          l.name,
          l.kind,
          l.visible,
          l.locked,
          l.opacity,
          l.blendMode ?? 'normal',
          l.placement.flipX,
          l.placement.flipY,
          l.mask.x,
          l.mask.y,
          l.mask.width,
          l.mask.height,
          l.mask.feather ?? 0,
        ];
        const v = () => view(e, axis);
        const now = v();
        e.undo();
        const undo = v();
        e.redo();
        const redo = v();
        remove(e);
        const clear = v();
        e.undo();
        const undoClear = v();
        fill(e);
        const brush = v();
        e.undo();
        const undoBrush = v();
        e.undo();
        fill(e);
        const undoThenBrush = v();
        const fresh = start(p, m, h, axis),
          loaded = await reopen(fresh);
        const restored = view(loaded, axis),
          canUndo = !!loaded.getSnapshot().undoLabel;
        remove(loaded);
        const restoredClear = view(loaded, axis);
        loaded.undo();
        fill(loaded);
        const restoredBrush = view(loaded, axis);
        rows.push({
          axis,
          p,
          m,
          h,
          info,
          now,
          undo,
          redo,
          clear,
          undoClear,
          brush,
          undoBrush,
          undoThenBrush,
          restored,
          canUndo,
          restoredClear,
          restoredBrush,
        });
      }
    return { rows, capacity: await saturation(), feather: featherSamples() };
  } finally {
    renderer.dispose();
  }
}
