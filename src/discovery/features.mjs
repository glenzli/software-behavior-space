// Read only component locals and literal member chains. Never evaluate arbitrary guard text.
function read(obj, path) {
  let v = obj;
  for (const field of path) {
    if (v == null) return null;
    const property = Object.getOwnPropertyDescriptor(v, field);
    if (!property || !('value' in property)) return null;
    v = property.value;
  }
  return v;
}

// Join a keyed row to a nested record without assigning semantic names to the booleans.
export function targets(document) {
  const objects = new Map();
  function visit(item, parents) {
    if (!item || typeof item !== 'object' || typeof item.id !== 'string') return;
    const facts = {};
    for (const [key, value] of Object.entries(item))
      if (typeof value === 'boolean') {
        facts['target.' + key] = value;
        facts['ancestor.some.' + key] = parents.some((p) => p[key] === true);
        facts['ancestor.noneFalse.' + key] = !parents.some((p) => p[key] === false);
      }
    objects.set(item.id, facts);
    for (const children of Object.values(item))
      if (Array.isArray(children)) for (const child of children) visit(child, [...parents, item]);
  }
  for (const children of Object.values(document))
    if (Array.isArray(children)) for (const child of children) visit(child, []);
  return objects;
}
function atom(v, name) {
  if (v == null || typeof v === 'function') return null;
  if (Array.isArray(v) || Object.prototype.toString.call(v) === '[object Set]')
    return Math.min(v.length ?? v.size, 3);
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string')
    return /label$|name$|message$|title$/i.test(name) || /^\d+-\d+-\d+$/.test(v) ? !!v : v;
  if (typeof v === 'boolean') return v;
  return true;
}
export function instruments(syntax) {
  const sources = {};
  const getters = [];
  for (const [file, { locals, reads, comparisons }] of syntax) {
    for (const { owner, name, line } of locals) {
      if (/^(?:props|editor|disabled|set[A-Z])/.test(name)) continue;
      for (const [path, row] of [
        [name, line],
        ...[...reads].filter(([key]) => key.startsWith(name + '.')),
      ]) {
        if (/(?:Id|Ids|Version|Revision|\.id|\.version|\.current|\.disabled|\.key|^selected)$/.test(path))
          continue;
        const key = owner + '.' + path,
          chain = key.split('.');
        sources[key] = { file, line: row };
        getters.push([key, (o) => atom(read(o, chain), path)]);
      }
      for (const c of comparisons) {
        if (c.left.split('.')[0] !== name) continue;
        const key = owner + '.' + c.left + c.op + c.right + (c.offset || '');
        const l = c.left.split('.'),
          r = c.right.split('.');
        sources[key] = { file, line: c.line };
        getters.push([
          key,
          (o) => {
            const a = read(o[owner], l),
              b = /^\d+$/.test(c.right) ? Number(c.right) : read(o[owner], r);
            if (typeof a !== 'number' || typeof b !== 'number') return null;
            const n = b + c.offset;
            return c.op === '>' ? a > n : c.op === '>=' ? a >= n : c.op === '<' ? a < n : a <= n;
          },
        ]);
      }
    }
  }
  return {
    sources,
    extract(observed) {
      const result = {};
      for (const [name, f] of getters) result[name] = f(observed);
      return result;
    },
  };
}
export function changes(a, b) {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((name) => a[name] !== b[name]);
}
