import assert from 'node:assert/strict';
import { hash } from '../load.mjs';
import { family } from './queries.mjs';

function view(layer) {
  const { name, kind, visible, locked, opacity, mask } = layer;
  const rectangle = mask ? [mask.x, mask.y, mask.width, mask.height, mask.feather ?? 0] : null;
  return {
    name,
    kind,
    visible,
    locked,
    opacity,
    mask: rectangle,
    blend: layer.blendMode ?? 'normal',
    isolation: layer.isolation ?? null,
    flip: [!!layer.placement?.flipX, !!layer.placement?.flipY],
    children: Array.from(layer.children ?? [], view),
  };
}
const projection = (doc) => Array.from(doc.layers, view);
const docOf = (at) => at.observed.App.editor.getSnapshot().doc;
const fingerprint = (doc) => hash(JSON.stringify(projection(doc)));

// Independent byte reader for empty pixel fixtures. Asset payloads require another observer.
export function readManifest(bytes) {
  assert.equal(bytes.toString('ascii', 0, 4), 'PNT1');
  assert.equal(bytes.readUInt32LE(4) + 8, bytes.length, 'unobserved assets');
  return JSON.parse(bytes.toString('utf8', 8));
}
export async function carry(d, v) {
  const found = new Map();
  for (const row of v.rows)
    if (row.train)
      for (const [id, e] of Object.entries(row.effects)) {
        if (!e.layers || (!row.pre.mask && !e.mask) || ['撤销', '重做'].includes(id)) continue;
        const group = family(id);
        if (!found.has(group)) found.set(group, [...row.path, id]);
      }
  const result = [];
  for (const [action, path] of found) {
    let at = d.replay(path.slice(0, -1));
    const before = fingerprint(docOf(at));
    at = d.step(at, path.at(-1));
    const source = docOf(at),
      expected = fingerprint(source);
    const file = await d.project.encodeProject(source);
    const bytes = Buffer.from(await file.arrayBuffer());
    const manifest = readManifest(bytes);
    const loaded = await d.project.decodeProject(file);
    const report = {
      action,
      path,
      before,
      expected,
      manifest: fingerprint(manifest),
      decoded: fingerprint(loaded),
      bytes: hash(bytes),
      format: manifest.version,
      view: projection(source),
    };
    at = d.step(at, '撤销');
    report.undo = fingerprint(docOf(at));
    at = d.step(at, '重做');
    report.redo = fingerprint(docOf(at));
    result.push(report);
  }
  return result;
}
