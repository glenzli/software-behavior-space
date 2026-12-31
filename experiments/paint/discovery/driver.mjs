import { host } from './host.mjs';
import { bindings, catalog } from './controls.mjs';
import { instruments, changes, targets } from '../../../src/discovery/features.mjs';
import { hash } from '../load.mjs';
const digest = (x) => hash(JSON.stringify(x));

export function driver(repo) {
  const h = host(repo),
    sites = catalog(h.syntax),
    features = instruments(h.syntax);
  function scene(reset = false) {
    const frame = h.render(reset);
    return { controls: bindings(frame, sites), observed: frame.observed };
  }
  function step(at, id, mod) {
    const action = at.controls.get(id);
    if (!action || action.disabled) throw Error('unavailable ' + id);
    const result = action.fire(mod);
    if (result?.then) throw Error('async out of scope ' + id);
    return scene();
  }
  function replay(path) {
    let at = scene(true);
    for (const id of path) at = step(at, id);
    return at;
  }
  const functions = {};
  for (const [file, entry] of h.syntax)
    for (const fn of entry.functions) {
      const relevant = entry.guards.filter((g) => g.line >= fn.line && g.line <= fn.end);
      if (fn.text.length < 4500)
        functions[fn.name] = { file, line: fn.line, hash: hash(fn.text), guards: relevant };
    }
  return { replay, step, sites, features, functions, project: h.project };
}
export function observe(at, features) {
  const app = at.observed.App,
    snap = app.editor.getSnapshot();
  const controls = [...at.controls.values()];
  const objects = targets(snap.doc);
  return {
    records: Object.fromEntries(objects),
    keys: Object.fromEntries(controls.filter((c) => objects.has(c.target)).map((c) => [c.id, c.target])),
    atoms: features.extract(at.observed),
    enabled: controls.filter((c) => !c.disabled).map((c) => c.id),
    disabled: controls.filter((c) => c.disabled).map((c) => c.id),
    layers: digest(snap.doc.layers),
    selected: snap.selectedId,
    mask: !!app.layer?.mask,
    active: !!app.activeMaskEdit,
    finish: controls.some((c) => c.title === '完成蒙版编辑' && !c.disabled),
  };
}
export function delta(a, b) {
  return {
    fields: changes(a.atoms, b.atoms),
    layers: a.layers !== b.layers,
    selected: a.selected !== b.selected,
    controls: JSON.stringify([a.enabled, a.disabled]) !== JSON.stringify([b.enabled, b.disabled]),
    targetAfter: b.selected,
    mask: b.mask,
    active: b.active,
    finish: b.finish,
  };
}
