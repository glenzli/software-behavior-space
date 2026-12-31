// A threshold needs a saturating counter internally, even when its output
// is just a Boolean. Only expose the predicate on the relevant transition.
export function product(model, observation, guards) {
  const caps = {};
  for (const { action, threshold } of Object.values(guards).flat())
    caps[action] = Math.max(caps[action] ?? 0, threshold);
  const initial = Object.fromEntries(Object.keys(caps).map((a) => [a, 0]));
  const rules = Object.fromEntries(
    Object.entries(model.rules).map(([a, rule]) => [
      a,
      ({ base, memory }) => {
        const { state, output } = rule(base);
        const guard = (guards[a] ?? []).map(({ action, threshold }) => memory[action] >= threshold);
        const next = Object.hasOwn(caps, a) ? { ...memory, [a]: Math.min(caps[a], memory[a] + 1) } : memory;
        return { state: { base: state, memory: next }, output: { original: output, guard } };
      },
    ]),
  );
  return {
    model: {
      initial: { base: model.initial, memory: initial },
      enabled: (s) => model.enabled(s.base),
      rules,
    },
    observation: {
      state: (s) => observation.state(s.base),
      output: (e) => [
        observation.output({ ...e, output: e.output.original, to: { ...e.to, state: e.to.state.base } }),
        e.output.guard,
      ],
    },
    caps,
  };
}
