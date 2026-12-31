// Site selection is domain configuration. No application callbacks live in the driver.
export const siteKey = (s) => [s.file, s.line, s.column].join(':');
function inScope(s) {
  if (s.file.endsWith('/App.tsx'))
    return (
      /activeMaskEdit|undoLabel|redoLabel|反选|取消选区|selectionMaskLabel/.test(
        s.label + s.ancestors.join(' '),
      ) || s.handlers.some((t) => t.includes('chooseTool(item.id)'))
    );
  if (
    s.file.endsWith('/Inspector.tsx') &&
    ((/setTab\(/.test(s.handlers[0]) && !s.css.includes('layer-label')) ||
      /brush|preset|笔刷|画笔颜色/i.test(s.label + s.handlers[0]))
  )
    return false;
  return true;
}
function exclusion(s) {
  if (/placeImage|editObject|editSmartObject/.test(s.handlers[0]) && !s.css.includes('layer-label'))
    return 'file or object';
  if (!['button', 'Action', 'IconButton', 'Range', 'input', 'select'].includes(s.tag))
    return 'composite or gesture';
  if (!s.events.some((k) => ['onClick', 'change', 'onBlur', 'onChange'].includes(k)))
    return 'unsupported event';
  return null;
}
export function catalog(syntax) {
  const sites = new Map();
  for (const { sites: items } of syntax.values())
    for (const s of items) if (inScope(s)) sites.set(siteKey(s), { ...s, skip: exclusion(s) });
  return sites;
}
const words = (value) =>
  Array.isArray(value)
    ? value.map(words).join('')
    : typeof value === 'string'
      ? value
      : value?.props
        ? words(value.props.children)
        : '';
function family(s, n) {
  if (s.css.includes('layer-label')) return 'layer-label';
  if (s.label.startsWith('{')) {
    const strings = [...s.label.matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1].trim()).filter(Boolean);
    if (s.label.includes('item.key')) {
      const tool = n.props.label.split(' (')[0];
      return /矩形选区|变换图层/.test(tool) ? tool : null;
    }
    if (strings.length) return [...new Set(strings)].join('/');
  }
  return n.group && /^\{\w+\.(?:name|label)\}$/.test(s.label)
    ? n.group
    : (n.props.label ?? n.props['aria-label'] ?? words(n.props.children));
}
function* recipes(n) {
  const p = n.props;
  if (typeof p.onClick === 'function') {
    if (p['aria-pressed'] === true && n.group && n.group.includes('混合')) return;
    yield ['', (mod = {}) => p.onClick({ detail: 1, preventDefault() {}, stopPropagation() {}, ...mod })];
    if (p.onDoubleClick)
      yield [
        '.double',
        () => {
          p.onClick({ detail: 1 });
          p.onDoubleClick({ detail: 2 });
        },
      ];
  } else if (n.type === 'Range' && p.commit) {
    yield [
      '',
      () => {
        p.change(p.value === p.min ? p.max : p.min);
        p.commit();
      },
    ];
  } else if (n.type === 'select') {
    const opt = [p.children]
      .flat(3)
      .find((v) => v?.props && !v.props.disabled && v.props.value !== p.value);
    if (opt) yield ['', () => p.onChange({ currentTarget: { value: opt.props.value } })];
  } else if (n.type === 'input' && p.onBlur) {
    yield ['', () => p.onBlur({ currentTarget: { value: '样本' } })];
  }
}
export function bindings(frame, sites) {
  const actions = new Map();
  for (const n of frame.nodes) {
    const { fileName, lineNumber, columnNumber } = n.source;
    const key = [fileName, lineNumber, columnNumber].join(':');
    const s = sites.get(key);
    if (!s || s.skip) continue;
    const name = family(s, n);
    if (!name) continue;
    for (const [suffix, fire] of recipes(n)) {
      const label = name + suffix;
      let id = label;
      if (actions.has(id) && !/^\{\w+\.(?:name|label)\}$/.test(s.label)) {
        if (key !== actions.get(id).key) throw Error('ambiguous site ' + label);
        let i = 2;
        while (actions.has(label + '#' + i)) i++;
        id = label + '#' + i;
      }
      if (!actions.has(id))
        actions.set(id, {
          id,
          label,
          key,
          target: n.key,
          title: n.props.label ?? n.props['aria-label'] ?? words(n.props.children),
          disabled: n.disabled,
          fire,
          handler: (n.props.onClick ?? n.props.change ?? n.props.onChange ?? n.props.onBlur)?.name ?? '',
        });
    }
  }
  return actions;
}
