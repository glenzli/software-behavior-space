// Deterministic finite contracts. Each enabled pair needs a nonempty,
// single-valued intersection of all applicable postconditions.
export function inspect(spec) {
  const states = new Set(spec.states),
    actions = new Set(spec.actions);
  if (
    !states.has(spec.initial) ||
    states.size !== spec.states.length ||
    actions.size !== spec.actions.length
  )
    throw Error('invalid finite domain');
  const queue = [{ state: spec.initial, path: [] }],
    seen = new Set([spec.initial]);
  const edges = new Map(),
    issues = [],
    fired = new Set();
  for (const { state, path } of queue) {
    const outgoing = new Map();
    edges.set(state, outgoing);
    let enabled = 0;
    for (const action of actions) {
      if (!spec.enabled(state, action)) continue;
      enabled++;
      const rules = spec.rules.filter((r) => r.when(state, action));
      for (const r of rules) fired.add(r.id);
      const next = spec.states.filter((to) => rules.every((r) => r.accept(state, action, to)));
      const record = { from: state, action, path: [...path, action], rules: rules.map((r) => r.id) };
      if (!rules.length || next.length !== 1) {
        issues.push({
          ...record,
          kind: !rules.length ? 'gap' : !next.length ? 'conflict' : 'ambiguous',
          options: next,
        });
        continue;
      }
      const to = next[0];
      if (!spec.invariant(state, action, to)) {
        issues.push({ ...record, kind: 'invariant', to });
        continue;
      }
      outgoing.set(action, { ...record, to });
      if (!seen.has(to)) {
        seen.add(to);
        queue.push({ state: to, path: record.path });
      }
    }
    if (!enabled && !spec.terminal?.(state)) issues.push({ kind: 'deadlock', path });
  }
  for (const goal of spec.required ?? [])
    if (!seen.has(goal)) issues.push({ kind: 'unreachable', state: goal });
  for (const r of spec.rules) if (!fired.has(r.id)) issues.push({ kind: 'vacuous', rule: r.id });
  const transitions = [...edges.values()].flatMap((out) => [...out.values()]);
  return { spec, edges, transitions, states: queue, issues, ok: !issues.length };
}

function compare(expected, actual) {
  const absent = [],
    wrong = [];
  for (const [key, value] of Object.entries(expected)) {
    if (!actual || !Object.hasOwn(actual, key) || actual[key] === null) absent.push(key);
    else if (actual[key] !== value) wrong.push(key);
  }
  return { absent, wrong };
}

// Terminal verdicts are scoped to this trace. An open obligation or missing
// evidence can never certify success. The caller separately checks coverage.
export function checkTrace(design, actions, samples) {
  if (!design.ok) return { verdict: 'invalid-design', steps: [], issue: design.issues[0] };
  let state = design.spec.initial,
    first = null,
    unknown = null;
  const steps = [];
  for (let i = 0; i <= actions.length; i++) {
    const action = i ? actions[i - 1] : null;
    const edge = i ? design.edges.get(state).get(action) : null;
    if (i && !edge) return { verdict: 'illegal', first: i, steps };
    if (edge) state = edge.to;
    const expected = design.spec.view(state),
      actual = samples?.[i] ?? null;
    const { absent, wrong } = compare(expected, actual);
    if (wrong.length) first ??= i;
    if (absent.length) unknown ??= i;
    steps.push({
      action,
      state,
      from: edge?.from,
      rules: edge?.rules ?? [],
      expected,
      actual,
      absent,
      wrong,
    });
  }
  const open = design.spec.owed(state);
  const verdict =
    first !== null
      ? 'fail'
      : open || unknown !== null || samples?.length !== steps.length
        ? 'unknown'
        : 'pass';
  return { verdict, first, unknown, open, steps };
}

// A distinguishing word only counts when both contracts allow the actions
// and require incompatible observations at a shared observation point.
export function distinguish(a, b) {
  if (!a.ok || !b.ok) throw Error('inconsistent design');
  const queue = [[a.spec.initial, b.spec.initial, []]],
    seen = new Set();
  for (const [left, right, word] of queue) {
    const key = JSON.stringify([left, right]);
    if (seen.has(key)) continue;
    seen.add(key);
    const x = a.spec.view(left),
      y = b.spec.view(right);
    if (compare(x, y).wrong.length) return { word, left: x, right: y };
    for (const [op, e] of a.edges.get(left)) {
      const f = b.edges.get(right).get(op);
      if (f) queue.push([e.to, f.to, [...word, op]]);
    }
  }
  return null;
}
