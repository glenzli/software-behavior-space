// The product is an explicit boundary contract, not a frequency model.
const bit = Object.freeze([false, true]);
export const domains = Object.freeze({
  busy: bit, mounted: bit, automatic: bit, enabled: bit, hasCurrent: bit, invalidated: bit,
  current: Object.freeze(['yes', 'no', 'throw']),
  translate: Object.freeze(['ok', 'throw']),
  delivery: Object.freeze(['pending', 'fulfill', 'reject']),
});
export const modes = Object.freeze(['controlled', 'opaque-current', 'opaque-invoke']);

export function volume(when) {
  return Object.entries(domains).reduce((n, [key, values]) => n * (Object.hasOwn(when, key) ? 1 : values.length), 1);
}

export function contract(mode) {
  return {
    format: 'sbs.closure-contract/1', mode, domains, steps: 1,
    observation: 'One call until settled or suspended on a private pending gate. Observe events and membership at that cut.',
    storage: 'One stable native Set, initially empty or holding this exact key. No other writers before an opaque boundary.',
    records: 'One immutable plain job in a native array, matching id. Plain non-null records, boolean fields, primitive strings.',
    host: 'Unmodified builtins, promise scheduling to the indicated cut, no getters, proxies, other writers or reentry before an opaque boundary. Exclude host faults.',
    translation: 'Synchronous lookup returns its tag or throws a distinct error, with no writes. Exactly one lookup per path.',
    invoke: mode === 'opaque-invoke' ? 'Unknown call. Stop before assuming invocation effects or progress.'
      : 'Controlled async stub calls the supplied predicate once. False vetoes, throws reject. True waits for the indicated gate.',
    current: mode !== 'controlled' ? 'No contract. Stop at the first reached unknown call.'
      : 'If present, a synchronous pure oracle returns true or false or throws with no writes.',
    delivery: 'The controlled gate remains pending at observation, fulfills, or rejects. No fairness or time guarantee.',
    authority: 'RESTRICTED_OUTER_CALLBACK', liveRuntime: 'UNKNOWN',
  };
}
