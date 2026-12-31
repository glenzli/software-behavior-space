import { samples, panel } from '../discovery/queries.mjs';
import { fit } from '../../../src/discovery/rules.mjs';

// Hold the new histories fixed. Only change the available vocabulary.
export function vocabulary(previous, next) {
  const training = samples(next, panel, 'enter', true);
  if (!training.length) return null;
  const audit = samples(next, panel, 'enter', false);
  const full = fit(training, audit);
  const additions = (full.table?.features ?? []).filter((k) => !Object.hasOwn(previous.fields, k));
  function limited(extra) {
    const pick = (r) => ({
      ...r,
      features: Object.fromEntries(
        Object.entries(r.features).filter(([k]) => Object.hasOwn(previous.fields, k) || extra.includes(k)),
      ),
    });
    return fit(training.map(pick), audit.map(pick));
  }
  return { additions, restricted: limited([]), augmented: limited(additions), full };
}
